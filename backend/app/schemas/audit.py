"""Audit log response schemas."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel


class AuditLogOut(BaseModel):
    id: str
    seq_no: int
    actor_user_id: str | None
    actor_email: str | None
    actor_role: str | None
    merchant_id: str | None
    action: str
    resource_type: str
    resource_id: str | None
    outcome: str
    details_json: dict[str, Any]
    prev_hash: str
    entry_hash: str
    created_at: datetime

    model_config = {"from_attributes": True}


class PaginatedAuditLogsOut(BaseModel):
    items: list[AuditLogOut]
    total: int
    page: int
    page_size: int
    chain_valid: bool
    chain_verified_entries: int
    tamper_resistance_notice: str = (
        "Application-level SHA-256 hash chain detects row edits, but database superusers can "
        "alter rows unless logs are mirrored to external WORM storage."
    )
