"""AI explanation request and validated response schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AIExplainRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    transaction_id: str = Field(min_length=4, max_length=64)
    analyst_question: str | None = Field(default=None, max_length=240)


class AIExplanationBody(BaseModel):
    summary: str = Field(min_length=10, max_length=900)
    key_risk_factors: list[str] = Field(min_length=1, max_length=6)
    uncertainty_notes: list[str] = Field(min_length=1, max_length=4)
    recommended_analyst_actions: list[str] = Field(min_length=1, max_length=5)


class AIExplainResponse(BaseModel):
    transaction_id: str
    merchant_id: str
    ai_generated: bool = True
    provider: str
    model_name: str
    fallback_used: bool
    prompt_injection_signals_detected: bool
    disclaimer: str = (
        "AI-generated advisory summary for human analysts. "
        "It does not compute risk scores or autonomously block payments."
    )
    explanation: AIExplanationBody
    generated_at: datetime
