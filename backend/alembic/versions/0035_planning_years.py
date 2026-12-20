"""Store shared planning year visibility."""
import sqlalchemy as sa
from alembic import op

revision = "0035_planning_years"
down_revision = "0034_card_scheme"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("app_settings", sa.Column("planning_years", sa.JSON(), nullable=False, server_default="{}"))


def downgrade() -> None:
    op.drop_column("app_settings", "planning_years")
