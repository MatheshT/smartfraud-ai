"""Frozen ML inference wrapper separating anomaly score, fraud probability, and local explanations."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from app.core.config import get_settings
from ml.features import FEATURE_HUMAN_LABELS, engineer_features_df, raw_event_to_dataframe

EXPLAINED_FEATURES = [
    "amount",
    "amount_vs_avg_ratio",
    "tx_count_1h",
    "tx_count_24h",
    "failed_attempts_1h",
    "device_is_new",
    "device_trust_score",
    "ip_risk_score",
    "new_device_x_ip_risk",
    "geo_velocity_kmh",
    "geo_distance_km",
    "account_age_days",
    "is_international",
    "is_night_utc",
]


class MLModelRuntime:
    """Loads an immutable versioned model bundle and runs deterministic inference."""

    def __init__(self, bundle_path: Path) -> None:
        if not bundle_path.exists():
            raise FileNotFoundError(f"ML model bundle not found at {bundle_path}")
        self.bundle: dict[str, Any] = joblib.load(bundle_path)
        self.version: str = str(self.bundle["version"])
        self.preprocessor = self.bundle["preprocessor"]
        self.iso_forest = self.bundle["isolation_forest"]
        self.anomaly_min: float = float(self.bundle["anomaly_min"])
        self.anomaly_max: float = float(self.bundle["anomaly_max"])
        self.supervised_model = self.bundle["supervised_model"]
        self.review_threshold: float = float(self.bundle["review_threshold"])
        self.flag_threshold: float = float(self.bundle["flag_threshold"])
        self.median_baseline: dict[str, Any] = dict(self.bundle["median_baseline_row"])

    def _normalize_anomaly(self, raw_scores: np.ndarray) -> np.ndarray:
        denom = max(self.anomaly_max - self.anomaly_min, 1e-6)
        return np.clip((raw_scores - self.anomaly_min) / denom, 0.0, 1.0)

    def score_event(self, event: dict[str, Any]) -> dict[str, Any]:
        """Score a single event returning anomaly_score, fraud_probability, and feature contributions."""
        raw_df = raw_event_to_dataframe(event)
        eng_df = engineer_features_df(raw_df)
        X_proc = self.preprocessor.transform(eng_df)

        raw_anom = -self.iso_forest.score_samples(X_proc)
        anomaly_score = float(self._normalize_anomaly(raw_anom)[0])
        fraud_prob = float(self.supervised_model.predict_proba(X_proc)[0, 1])

        # Compute deterministic single-feature perturbation contributions relative to training median
        perturbed_rows: list[pd.Series] = []
        base_row = eng_df.iloc[0]
        for feat in EXPLAINED_FEATURES:
            mod = base_row.copy()
            if feat in self.median_baseline:
                mod[feat] = self.median_baseline[feat]
            perturbed_rows.append(mod)

        pert_df = pd.DataFrame(perturbed_rows)
        pert_proc = self.preprocessor.transform(pert_df)
        pert_probs = self.supervised_model.predict_proba(pert_proc)[:, 1]

        contributions: list[dict[str, Any]] = []
        for feat, p_without in zip(EXPLAINED_FEATURES, pert_probs, strict=False):
            delta = float(fraud_prob - p_without)
            direction = (
                "increases_risk"
                if delta > 0.005
                else ("reduces_risk" if delta < -0.005 else "neutral")
            )
            contributions.append(
                {
                    "feature": feat,
                    "label": FEATURE_HUMAN_LABELS.get(feat, feat),
                    "value": round(float(base_row[feat]), 4),
                    "baseline_median": round(float(self.median_baseline.get(feat, 0.0)), 4),
                    "contribution": round(delta, 4),
                    "direction": direction,
                }
            )

        contributions.sort(key=lambda item: abs(item["contribution"]), reverse=True)

        return {
            "model_version": self.version,
            "anomaly_score": round(anomaly_score, 4),
            "fraud_probability": round(fraud_prob, 4),
            "review_threshold": self.review_threshold,
            "flag_threshold": self.flag_threshold,
            "feature_contributions": contributions[:8],
        }


@lru_cache(maxsize=4)
def get_ml_runtime(version: str | None = None) -> MLModelRuntime:
    """Load and cache active ML runtime bundle."""
    settings = get_settings()
    ver = version or settings.active_model_version
    bundle_path = Path(settings.ml_artifacts_dir) / ver / "model_bundle.joblib"
    return MLModelRuntime(bundle_path)
