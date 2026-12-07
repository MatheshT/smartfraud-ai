"""Alert list and update schemas."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class AlertOut(BaseModel):
    id: str
    transaction_id: str
    external_tx_id: str | None = None
    merchant_id: str
    amount: float | None = None
    currency: str | None = None
    risk_score: float
    risk_level: str
    decision: str
    status: str
    summary: str
    is_synthetic: bool
    created_at: datetime
    updated_at: datetime


class AlertUpdateRequest(BaseModel):
    status: Literal["open", "acknowledged", "case_created", "dismissed"] = Field(...)


class PaginatedAlertsOut(BaseModel):
    items: list[AlertOut]
    total: int
    page: int
    page_size: int
