"""Optional card styling, crypto networks and trade references."""
import sqlalchemy as sa
from alembic import op

revision = "0033_portfolio_cards"
down_revision = "0032_transaction_templates"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("accounts", sa.Column("card_brand", sa.String(50)))
    op.add_column("accounts", sa.Column("card_last4", sa.String(4)))
    op.add_column("crypto_holdings", sa.Column("network", sa.String(64)))
    op.create_table(
        "trade_links",
        sa.Column("trade_id", sa.Integer, sa.ForeignKey("investment_trades.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("transaction_id", sa.Integer, sa.ForeignKey("transactions.id", ondelete="CASCADE"), primary_key=True),
    )
    op.create_index("ix_trade_links_transaction_id", "trade_links", ["transaction_id"])


def downgrade():
    op.drop_table("trade_links")
    op.drop_column("crypto_holdings", "network")
    op.drop_column("accounts", "card_last4")
    op.drop_column("accounts", "card_brand")
