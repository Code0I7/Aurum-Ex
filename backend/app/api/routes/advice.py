from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_session
from app.schemas.advice import AdviceResponse
from app.services.advice_service import get_advice

router = APIRouter(prefix="/advice", tags=["advice"])


@router.get("", response_model=AdviceResponse)
async def read_advice(
    year: int | None = Query(None, ge=1970, le=2200),
    month: int | None = Query(None, ge=1, le=12),
    session: AsyncSession = Depends(get_session),
) -> AdviceResponse:
    today = date.today()
    if (year or today.year, month or today.month) > (today.year, today.month):
        raise HTTPException(422, "Advice is only available for current and past months")
    return await get_advice(session, year, month)
