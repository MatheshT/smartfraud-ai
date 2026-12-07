"""Strict transaction ingestion schemas with cardholder/PII data rejection guard."""

import re
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

PAN_PATTERN = re.compile(r"(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)")
FORBIDDEN_TEXT_PATTERN = re.compile(r"\b(cvv|cvc|pin|card_number|pan|secret_key)\b", re.IGNORECASE)


class TransactionAnalyzeRequest(BaseModel):
    """Validated synthetic or authorized sandbox transaction payload."""

    model_config = ConfigDict(extra="forbid")

    external_tx_id: str = Field(min_length=3, max_length=120)
    merchant_id: str = Field(min_length=3, max_length=64)
    amount: float = Field(gt=0.0, le=50_000_000.0)
    currency: Literal["INR", "USD", "SGD"] = "INR"
    event_timestamp: datetime
    payment_method_category: Literal["upi", "card_tokenized", "netbanking", "wallet"]
    merchant_category: Literal[
        "ecommerce_retail", "digital_goods", "travel_booking", "gaming", "saas_b2b"
    ]
    is_international: bool = False
    device_id_hash: str = Field(min_length=4, max_length=128)
    device_trust_score: float = Field(ge=0.0, le=1.0)
    device_is_new: bool = False
    ip_risk_score: float = Field(ge=0.0, le=1.0)
    geo_distance_km: float = Field(default=0.0, ge=0.0, le=25000.0)
    geo_velocity_kmh: float = Field(default=0.0, ge=0.0, le=20000.0)
    tx_count_1h: int = Field(default=1, ge=0, le=10000)
    tx_count_24h: int = Field(default=1, ge=0, le=50000)
    amount_sum_24h: float = Field(default=0.0, ge=0.0, le=100_000_000.0)
    avg_amount_30d: float = Field(default=1000.0, ge=0.0, le=50_000_000.0)
    account_age_days: int = Field(default=30, ge=0, le=36500)
    failed_attempts_1h: int = Field(default=0, ge=0, le=1000)
    sanitized_note: str | None = Field(default=None, max_length=240)
    is_synthetic: bool = True
    scenario_tag: str | None = Field(default=None, max_length=64)

    @field_validator("external_tx_id", "device_id_hash", "sanitized_note")
    @classmethod
    def reject_card_or_secret_patterns(cls, val: str | None) -> str | None:
        if val is None:
            return val
        cleaned = val.strip()
        if PAN_PATTERN.search(cleaned):
            raise ValueError(
                "Prohibited card number / long digit sequence detected. Never submit PAN data."
            )
        if FORBIDDEN_TEXT_PATTERN.search(cleaned):
            raise ValueError("Prohibited sensitive credential keyword detected in field.")
        return cleaned


class BatchAnalyzeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    transactions: list[TransactionAnalyzeRequest] = Field(min_length=1, max_length=100)


class RuleMatchOut(BaseModel):
    rule_id: str
    rule_name: str
    severity: str
    points: float
    reason: str


class FeatureContributionOut(BaseModel):
    feature: str
    label: str
    value: float
    baseline_median: float
    contribution: float
    direction: str


class RiskAssessmentOut(BaseModel):
    id: str
    risk_score: float
    risk_level: str
    decision: str
    advisory_notice: str = (
        "Advisory decision-support recommendation only; SmartFraud AI never blocks live payments."
    )
    anomaly_score: float
    fraud_probability: float
    rule_score: float
    model_version: str
    rule_matches: list[RuleMatchOut]
    feature_contributions: list[FeatureContributionOut]
    scoring_latency_ms: float
    created_at: datetime


class TransactionSummaryOut(BaseModel):
    id: str
    external_tx_id: str
    merchant_id: str
    amount: float
    currency: str
    event_timestamp: datetime
    payment_method_category: str
    merchant_category: str
    is_international: bool
    is_synthetic: bool
    scenario_tag: str | None
    created_at: datetime
    risk_score: float | None = None
    risk_level: str | None = None
    decision: str | None = None
    anomaly_score: float | None = None
    fraud_probability: float | None = None
    model_version: str | None = None
    primary_reason: str | None = None


class TransactionDetailOut(BaseModel):
    id: str
    external_tx_id: str
    merchant_id: str
    amount: float
    currency: str
    event_timestamp: datetime
    payment_method_category: str
    merchant_category: str
    is_international: bool
    device_id_hash: str
    device_trust_score: float
    device_is_new: bool
    ip_risk_score: float
    geo_distance_km: float
    geo_velocity_kmh: float
    tx_count_1h: int
    tx_count_24h: int
    amount_sum_24h: float
    avg_amount_30d: float
    account_age_days: int
    failed_attempts_1h: int
    sanitized_note: str | None
    is_synthetic: bool
    scenario_tag: str | None
    created_at: datetime
    assessment: RiskAssessmentOut
    alert_id: str | None = None


class PaginatedTransactionsOut(BaseModel):
    items: list[TransactionSummaryOut]
    total: int
    page: int
    page_size: int


class BatchAnalyzeResponse(BaseModel):
    processed_count: int
    results: list[dict[str, Any]]
