"""Store only the payment scheme, never the BIN."""
import sqlalchemy as sa
from alembic import op

revision = "0034_card_scheme"
down_revision = "0033_portfolio_cards"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("accounts", sa.Column("card_scheme", sa.String(16), nullable=True))


def downgrade() -> None:
    op.drop_column("accounts", "card_scheme")
