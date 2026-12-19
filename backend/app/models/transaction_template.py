from sqlalchemy import JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class TransactionTemplate(Base):
    __tablename__ = "transaction_templates"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    draft: Mapped[dict] = mapped_column(JSON)
