"""Add composite tenant/time/status indexes for scalable query plans.

Revision ID: 0002_composite_indexes
Revises: 0001_initial
Create Date: 2026-12-05
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0002_composite_indexes"
down_revision: str | None = "0001_initial"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index(
        "ix_revoked_tokens_expires_at",
        "revoked_tokens",
        ["expires_at"],
        unique=False,
    )
    op.create_index(
        "ix_transactions_merchant_event_ts",
        "transactions",
        ["merchant_id", "event_timestamp"],
        unique=False,
    )
    op.create_index(
        "ix_transactions_merchant_synthetic",
        "transactions",
        ["merchant_id", "is_synthetic"],
        unique=False,
    )
    op.create_index(
        "ix_risk_assessments_merchant_decision",
        "risk_assessments",
        ["merchant_id", "decision"],
        unique=False,
    )
    op.create_index(
        "ix_risk_assessments_merchant_level",
        "risk_assessments",
        ["merchant_id", "risk_level"],
        unique=False,
    )
    op.create_index(
        "ix_alerts_merchant_status_created",
        "alerts",
        ["merchant_id", "status", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_cases_merchant_status_priority",
        "cases",
        ["merchant_id", "status", "priority"],
        unique=False,
    )
    op.create_index(
        "ix_audit_logs_merchant_created",
        "audit_logs",
        ["merchant_id", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_audit_logs_merchant_created", table_name="audit_logs")
    op.drop_index("ix_cases_merchant_status_priority", table_name="cases")
    op.drop_index("ix_alerts_merchant_status_created", table_name="alerts")
    op.drop_index("ix_risk_assessments_merchant_level", table_name="risk_assessments")
    op.drop_index("ix_risk_assessments_merchant_decision", table_name="risk_assessments")
    op.drop_index("ix_transactions_merchant_synthetic", table_name="transactions")
    op.drop_index("ix_transactions_merchant_event_ts", table_name="transactions")
    op.drop_index("ix_revoked_tokens_expires_at", table_name="revoked_tokens")
