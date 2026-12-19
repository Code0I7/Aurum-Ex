from fastapi import APIRouter, Depends
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_session
from app.models.transaction_template import TransactionTemplate
from app.schemas.transaction_template import TransactionTemplateData

router = APIRouter(prefix="/transaction-templates", tags=["transaction templates"])


@router.get("", response_model=list[TransactionTemplateData])
async def list_templates(session: AsyncSession = Depends(get_session)):
    return (await session.scalars(select(TransactionTemplate).order_by(
        TransactionTemplate.name, TransactionTemplate.id
    ))).all()


@router.post("", status_code=204)
async def save_templates(payload: list[TransactionTemplateData], session: AsyncSession = Depends(get_session)):
    # Stable client IDs make migration from browser storage safe to retry.
    if payload:
        statement = insert(TransactionTemplate).values([item.model_dump() for item in payload])
        await session.execute(statement.on_conflict_do_nothing(index_elements=["id"]))
        await session.commit()


@router.delete("/{template_id}", status_code=204)
async def delete_template(template_id: str, session: AsyncSession = Depends(get_session)):
    await session.execute(delete(TransactionTemplate).where(TransactionTemplate.id == template_id))
    await session.commit()
