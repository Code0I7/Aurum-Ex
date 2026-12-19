"""Archive tags while retaining transaction links."""
from alembic import op
import sqlalchemy as sa

revision = "0029_archive_tags"
down_revision = "0028_risk_personal_use"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tags", sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    op.drop_column("tags", "is_archived")
