"""Store undated transaction drafts separately from scheduled payments."""
import sqlalchemy as sa
from alembic import op

revision = "0032_transaction_templates"
down_revision = "0031_purchase_refund"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "transaction_templates",
        sa.Column("id", sa.String(100), primary_key=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("draft", sa.JSON(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("transaction_templates")
