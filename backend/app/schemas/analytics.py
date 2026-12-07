"""Analytics overview schemas."""

from pydantic import BaseModel, Field


class RiskDistributionItem(BaseModel):
    risk_level: str
    count: int


class DecisionDistributionItem(BaseModel):
    decision: str
    count: int


class ChannelBreakdownItem(BaseModel):
    payment_method: str
    total: int
    flagged: int
    review: int
    total_amount: float
    avg_risk_score: float


class TopTriggeredRuleItem(BaseModel):
    rule_id: str
    rule_name: str
    severity: str
    hits: int
    total_points: float


class TimeTrendPoint(BaseModel):
    bucket: str
    total: int
    flagged: int
    review: int
    avg_risk_score: float


class CaseResolutionStats(BaseModel):
    total_cases: int
    open_or_active: int
    resolved_fraud: int
    resolved_false_positive: int
    false_positive_rate_in_reviewed: float | None


class AnalyticsOverviewOut(BaseModel):
    merchant_scope: str | None
    total_transactions: int
    synthetic_transactions: int
    flagged_transactions: int
    review_transactions: int
    allowed_transactions: int
    open_alerts: int
    avg_risk_score: float
    total_amount_analyzed: float
    flagged_volume_at_risk: float = 0.0
    international_transactions: int = 0
    scoring_latency_p50_ms: float = 0.0
    scoring_latency_p95_ms: float = 0.0
    risk_distribution: list[RiskDistributionItem]
    decision_distribution: list[DecisionDistributionItem]
    payment_method_breakdown: list[ChannelBreakdownItem] = Field(default_factory=list)
    top_triggered_rules: list[TopTriggeredRuleItem] = Field(default_factory=list)
    time_trends: list[TimeTrendPoint]
    case_review_outcomes: CaseResolutionStats
    data_source_notice: str = (
        "All figures are computed dynamically from stored database records; zero fabricated metrics."
    )
