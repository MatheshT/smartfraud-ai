"""Investigation case management schemas."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class CaseCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    transaction_id: str = Field(min_length=4, max_length=64)
    alert_id: str | None = Field(default=None, max_length=64)
    title: str = Field(min_length=4, max_length=160)
    priority: Literal["low", "medium", "high", "critical"] = "medium"
    assigned_to_user_id: str | None = Field(default=None, max_length=64)
    initial_note: str | None = Field(default=None, max_length=1000)


class CaseUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal[
        "open",
        "in_review",
        "escalated",
        "resolved_fraud",
        "resolved_false_positive",
    ] | None = None
    priority: Literal["low", "medium", "high", "critical"] | None = None
    assigned_to_user_id: str | None = Field(default=None, max_length=64)
    resolution_summary: str | None = Field(default=None, max_length=1500)
    note: str | None = Field(default=None, max_length=1000)


class CaseNoteOut(BaseModel):
    id: str
    case_id: str
    author_user_id: str
    author_email: str
    note: str
    created_at: datetime

    model_config = {"from_attributes": True}


class CaseAssigneeOut(BaseModel):
    id: str
    email: str
    full_name: str
    role: str
    merchant_id: str | None


class CaseRelatedTxOut(BaseModel):
    transaction_id: str
    external_tx_id: str
    merchant_id: str
    amount: float
    currency: str
    risk_score: float
    risk_level: str
    decision: str
    event_timestamp: datetime
    is_synthetic: bool


class CaseForensicsOut(BaseModel):
    case_id: str
    device_id_hash: str
    device_tx_count: int
    device_flagged_count: int
    merchant_open_cases: int
    related_device_transactions: list[CaseRelatedTxOut] = []


class CaseOut(BaseModel):
    id: str
    alert_id: str | None
    transaction_id: str
    merchant_id: str
    title: str
    status: str
    priority: str
    assigned_to_user_id: str | None
    assigned_to_email: str | None = None
    assigned_to_name: str | None = None
    created_by_user_id: str
    resolution_summary: str | None
    is_synthetic: bool
    created_at: datetime
    updated_at: datetime
    resolved_at: datetime | None
    notes: list[CaseNoteOut] = []


class PaginatedCasesOut(BaseModel):
    items: list[CaseOut]
    total: int
    page: int
    page_size: int
