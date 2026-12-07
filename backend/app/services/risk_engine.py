"""Hybrid risk engine combining deterministic rules and calibrated ML predictions."""

from __future__ import annotations

import time
from typing import Any

from sqlalchemy.orm import Session

from app.services.ml_inference import get_ml_runtime
from app.services.rules_engine import evaluate_rules


def _calibrate_prob_to_subscore(
    prob: float, review_threshold: float, flag_threshold: float
) -> float:
    """Map calibrated fraud probability to 0-100 sub-score anchored to validation thresholds.

    - [0, review_threshold] -> [0, 45]
    - [review_threshold, flag_threshold] -> [45, 78]
    - [flag_threshold, 1.0] -> [78, 100]
    """
    p = max(0.0, min(1.0, prob))
    rev = max(0.05, min(0.85, review_threshold))
    flg = max(rev + 0.05, min(0.95, flag_threshold))

    if p <= rev:
        return (p / rev) * 45.0
    if p <= flg:
        return 45.0 + ((p - rev) / (flg - rev)) * 33.0
    return 78.0 + ((p - flg) / max(1.0 - flg, 1e-4)) * 22.0


def evaluate_transaction_risk(
    event: dict[str, Any],
    db: Session | None = None,
    model_version: str | None = None,
) -> dict[str, Any]:
    """Produce reproducible hybrid risk score (0-100), risk level, advisory decision, and evidence."""
    t_start = time.perf_counter()

    rule_score, rule_matches = evaluate_rules(event, db=db)
    ml_runtime = get_ml_runtime(model_version)
    ml_out = ml_runtime.score_event(event)

    anomaly_score = float(ml_out["anomaly_score"])
    fraud_prob = float(ml_out["fraud_probability"])
    ml_subscore = _calibrate_prob_to_subscore(
        fraud_prob,
        review_threshold=float(ml_out["review_threshold"]),
        flag_threshold=float(ml_out["flag_threshold"]),
    )

    combined = (0.58 * ml_subscore) + (0.14 * anomaly_score * 100.0) + (0.28 * rule_score)

    # Deterministic policy floor when strong ML + strong deterministic rules agree
    if fraud_prob >= float(ml_out["flag_threshold"]) and rule_score >= 25.0:
        combined = max(combined, 74.0)
    elif rule_score >= 60.0:
        combined = max(combined, 72.0)

    risk_score = round(max(0.0, min(100.0, combined)), 2)

    if risk_score >= 85.0:
        risk_level = "critical"
    elif risk_score >= 70.0:
        risk_level = "high"
    elif risk_score >= 35.0:
        risk_level = "medium"
    else:
        risk_level = "low"

    if risk_score >= 70.0:
        decision = "flag"
    elif risk_score >= 35.0:
        decision = "review"
    else:
        decision = "allow"

    latency_ms = round((time.perf_counter() - t_start) * 1000.0, 2)

    return {
        "risk_score": risk_score,
        "risk_level": risk_level,
        "decision": decision,
        "anomaly_score": anomaly_score,
        "fraud_probability": fraud_prob,
        "rule_score": rule_score,
        "model_version": ml_out["model_version"],
        "rule_matches": [m.to_dict() for m in rule_matches],
        "feature_contributions": ml_out["feature_contributions"],
        "scoring_latency_ms": latency_ms,
    }
