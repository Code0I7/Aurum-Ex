"""Record the next virtual card renewal."""
from alembic import op
import sqlalchemy as sa

revision = "0030_card_renewal"
down_revision = "0029_archive_tags"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("accounts", sa.Column("default_tx_fee", sa.Numeric(18, 2), nullable=True))
    op.add_column("accounts", sa.Column("next_charge_date", sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column("accounts", "next_charge_date")
    op.drop_column("accounts", "default_tx_fee")
