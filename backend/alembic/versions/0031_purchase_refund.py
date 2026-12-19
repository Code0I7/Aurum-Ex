"""Keep refunds on the purchase being corrected."""
from alembic import op
import sqlalchemy as sa

revision = "0031_purchase_refund"
down_revision = "0030_card_renewal"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("transactions", sa.Column("refunded_amount", sa.Numeric(18, 2), nullable=False, server_default="0"))


def downgrade() -> None:
    op.drop_column("transactions", "refunded_amount")
