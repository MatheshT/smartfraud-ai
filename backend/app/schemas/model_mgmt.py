"""Model management and drift schemas."""

from typing import Any

from pydantic import BaseModel


class FeatureDriftItem(BaseModel):
    feature: str
    psi: float
    status: str  # stable | moderate_shift | significant_shift
    train_mean: float
    live_mean: float | None
    sample_count: int


class ModelMetricsOut(BaseModel):
    active_model_version: str
    available_versions: list[str]
    evaluation_report: dict[str, Any]
    drift_monitoring: list[FeatureDriftItem]
    live_sample_size: int
    retraining_instructions: str = (
        "Run `python -m ml.train --version vX.Y.Z` offline, validate PR-AUC/FPR thresholds on "
        "validation split, and update ACTIVE_MODEL_VERSION explicitly. Automatic deployment is disabled."
    )
