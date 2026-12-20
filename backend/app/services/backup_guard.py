"""Rehearse restores on an isolated PostgreSQL database."""
import asyncio
import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.db.base import Base
from app.schemas.backup import BackupPayload
from app.services.backup_service import build_backup, restore_backup


def checksum(payload: BackupPayload) -> str:
    data = payload.model_dump(mode="json", exclude={"checksum"})
    # Preserve the digest of exports made before payment schemes were added.
    for account in data["accounts"]:
        if account.get("card_scheme") is None:
            account.pop("card_scheme", None)
    for rows in data.values():
        if isinstance(rows, list):
            for row in rows:
                if isinstance(row, dict) and "tag_ids" in row:
                    row["tag_ids"].sort()
            rows.sort(key=lambda row: json.dumps(row, sort_keys=True))
    return hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()


async def verify(session: AsyncSession, payload: BackupPayload) -> None:
    name = "aurum_verify_" + uuid4().hex
    url = session.get_bind().url
    admin = create_async_engine(url, isolation_level="AUTOCOMMIT")
    scratch = create_async_engine(url.set(database=name))
    try:
        async with admin.connect() as conn:
            await conn.execute(text(f'CREATE DATABASE "{name}"'))
            try:
                async with scratch.begin() as db:
                    await db.run_sync(Base.metadata.create_all)
                async with AsyncSession(scratch, expire_on_commit=False) as trial:
                    await restore_backup(trial, payload)
                    restored = await build_backup(trial)
                    for key in BackupPayload.model_fields:
                        rows = getattr(payload, key)
                        if not isinstance(rows, list):
                            continue
                        extra = int(key == "crypto_portfolios" and any(
                            h.portfolio_id is None for h in payload.crypto_holdings
                        ))
                        if len(rows) + extra != len(getattr(restored, key)):
                            raise HTTPException(400, f"Backup row count mismatch in {key}")
                    if payload.checksum is not None and payload.checksum != checksum(payload):
                        raise HTTPException(400, "Backup checksum mismatch")
                    if payload.checksum:
                        restored.exported_at = payload.exported_at
                        restored.app_version = payload.app_version
                        if checksum(restored) != payload.checksum:
                            raise HTTPException(400, "Restored content differs from the backup")
            finally:
                await scratch.dispose()
                await conn.execute(text(f'DROP DATABASE "{name}" WITH (FORCE)'))
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(503, "Backup verification unavailable. Check PostgreSQL CREATEDB and free space.") from exc
    finally:
        await admin.dispose()


async def snapshot(session: AsyncSession) -> BackupPayload:
    payload = await build_backup(session)
    payload.checksum = checksum(payload)
    await verify(session, BackupPayload.model_validate_json(payload.model_dump_json()))
    return payload


def save_safety(payload: BackupPayload) -> None:
    root = Path(os.getenv("AURUM_SAFETY_DIR", Path.home() / ".aurum" / "safety"))
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    name = datetime.now(timezone.utc).strftime("safety-%Y%m%dT%H%M%S%fZ-") + uuid4().hex
    tmp = root / (name + ".tmp")
    try:
        data = payload.model_dump_json().encode()
        with os.fdopen(os.open(tmp, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "wb") as file:
            file.write(data)
            file.flush()
            os.fsync(file.fileno())
        if tmp.read_bytes() != data:
            raise OSError("Incomplete backup")
        tmp.replace(tmp.with_suffix(".json"))
        if os.name == "posix":
            fd = os.open(root, os.O_RDONLY)
            try:
                os.fsync(fd)
            finally:
                os.close(fd)
        for old in sorted(root.glob("safety-*.json"))[:-5]:
            old.unlink()
    finally:
        tmp.unlink(missing_ok=True)


async def guarded_restore(session: AsyncSession, payload: BackupPayload) -> None:
    await verify(session, payload)
    # Block writes across workers from the safety snapshot through commit.
    tables = ", ".join(sorted(Base.metadata.tables.keys() - {"users", "sessions", "crypto_sync_state"}))
    await session.execute(text(f"LOCK TABLE {tables} IN SHARE ROW EXCLUSIVE MODE"))
    current = await snapshot(session)
    try:
        await asyncio.to_thread(save_safety, current)
    except OSError as exc:
        raise HTTPException(507, "Safety backup failed. Check free space and directory permissions.") from exc
    await restore_backup(session, payload)
