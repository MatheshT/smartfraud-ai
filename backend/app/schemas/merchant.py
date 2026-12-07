"""Merchant and risk rule management schemas."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class MerchantCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=4, max_length=64, pattern=r"^mer_[a-z0-9_]+$")
    name: str = Field(min_length=2, max_length=120)
    category: Literal[
        "ecommerce_retail", "digital_goods", "travel_booking", "gaming", "saas_b2b"
    ]
    risk_tier: Literal["low", "medium", "high"] = "medium"
    status: Literal["active", "monitoring", "suspended"] = "active"
    country: str = Field(default="IN", min_length=2, max_length=8)


class MerchantUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    risk_tier: Literal["low", "medium", "high"] | None = None
    status: Literal["active", "monitoring", "suspended"] | None = None


class MerchantOut(BaseModel):
    id: str
    name: str
    category: str
    risk_tier: str
    status: str
    country: str
    created_at: datetime
    transaction_count: int = 0
    flagged_count: int = 0


class RiskRuleOut(BaseModel):
    id: str
    name: str
    description: str
    severity: str
    points: float
    enabled: bool
    config_json: dict[str, Any]
    updated_at: datetime

    model_config = {"from_attributes": True}


class RiskRuleUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    enabled: bool | None = None
    points: float | None = Field(default=None, ge=1.0, le=100.0)
