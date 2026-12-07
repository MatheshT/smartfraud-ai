"""Synthetic demo generator, scenario replay, and reset schemas."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.transaction import TransactionDetailOut


class DemoGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    merchant_id: str | None = Field(default=None, max_length=64)
    count: int = Field(default=8, ge=1, le=30)
    scenario_mix: Literal[
        "balanced",
        "normal",
        "fraud_velocity_burst",
        "fraud_ato_new_device",
        "fraud_geo_impossible",
        "fraud_young_cashout",
    ] = "balanced"


class DemoReplayRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    merchant_id: str | None = Field(default=None, max_length=64)


class DemoBatchOut(BaseModel):
    generated_count: int
    merchant_id: str
    is_synthetic_notice: str = (
        "All records produced by Demo Mode are explicitly marked is_synthetic=true and do not represent live payments."
    )
    events: list[TransactionDetailOut]


class DemoResetRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    merchant_id: str | None = Field(default=None, max_length=64)


class DemoResetOut(BaseModel):
    status: str = "reset_complete"
    merchant_scope: str | None
    deleted_transactions: int
    deleted_alerts: int
    deleted_cases: int
    audit_logs_preserved: bool = True
