from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_session
from app.models.tag import Tag
from app.schemas.tag import TagArchive, TagCreate, TagRead

router = APIRouter(prefix="/tags", tags=["tags"])


@router.get("", response_model=list[TagRead])
async def list_tags(session: AsyncSession = Depends(get_session)) -> list[Tag]:
    result = await session.execute(select(Tag).order_by(Tag.name))
    return list(result.scalars().all())


@router.post("", response_model=TagRead, status_code=201)
async def create_tag(payload: TagCreate, session: AsyncSession = Depends(get_session)) -> Tag:
    # Case-insensitive dedup — the frontend's tag picker creates tags
    # on the fly as the user types, so "Georgia" and "georgia" typed on two
    # different transactions should end up as the same tag, not two.
    name = payload.name.strip()
    existing = await session.execute(select(Tag).where(func.lower(Tag.name) == name.lower()))
    tag = existing.scalar_one_or_none()
    if tag is not None:
        return tag
    tag = Tag(name=name)
    session.add(tag)
    await session.commit()
    await session.refresh(tag)
    return tag


@router.patch("/{tag_id}", response_model=TagRead)
async def rename_tag(tag_id: int, payload: TagCreate, session: AsyncSession = Depends(get_session)) -> Tag:
    tag = await session.get(Tag, tag_id)
    if tag is None:
        raise HTTPException(status_code=404, detail="Tag not found")
    duplicate = await session.scalar(
        select(Tag.id).where(Tag.id != tag_id, func.lower(Tag.name) == payload.name.lower()).limit(1)
    )
    if duplicate is not None:
        raise HTTPException(status_code=409, detail="Tag name already exists")
    tag.name = payload.name
    try:
        await session.commit()
    except IntegrityError as error:
        await session.rollback()
        raise HTTPException(status_code=409, detail="Tag name already exists") from error
    await session.refresh(tag)
    return tag


@router.put("/{tag_id}/archive", response_model=TagRead)
async def archive_tag(tag_id: int, payload: TagArchive, session: AsyncSession = Depends(get_session)) -> Tag:
    tag = await session.get(Tag, tag_id)
    if tag is None:
        raise HTTPException(status_code=404, detail="Tag not found")
    tag.is_archived = payload.is_archived
    await session.commit()
    await session.refresh(tag)
    return tag


@router.delete("/{tag_id}", status_code=204)
async def delete_tag(tag_id: int, session: AsyncSession = Depends(get_session)) -> None:
    tag = await session.get(Tag, tag_id)
    if tag is None:
        raise HTTPException(status_code=404, detail="Tag not found")
    await session.delete(tag)
    await session.commit()
