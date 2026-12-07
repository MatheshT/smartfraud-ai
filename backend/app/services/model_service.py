"""Model registry metadata, held-out evaluation loading, and live PSI drift monitoring."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import resolve_merchant_scope
from app.core.config import get_settings
from app.db.models import Transaction, User
from app.schemas.model_mgmt import FeatureDriftItem, ModelMetricsOut
from ml.evaluate import compute_psi


def get_model_metrics_and_drift(
    db: Session,
    *,
    actor: User,
    merchant_id: str | None = None,
) -> ModelMetricsOut:
    """Return active model evaluation report and PSI drift against stored transactions."""
    settings = get_settings()
    artifacts_root = Path(settings.ml_artifacts_dir)
    active_ver = settings.active_model_version
    ver_dir = artifacts_root / active_ver

    report_path = ver_dir / "evaluation_report.json"
    baseline_path = ver_dir / "feature_baseline_stats.json"
    if not report_path.exists() or not baseline_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Evaluation artifacts missing for model version '{active_ver}'.",
        )

    evaluation_report: dict[str, Any] = json.loads(report_path.read_text(encoding="utf-8"))
    baseline_stats: dict[str, Any] = json.loads(baseline_path.read_text(encoding="utf-8"))

    available_versions = sorted(
        [p.name for p in artifacts_root.iterdir() if p.is_dir() and (p / "model_bundle.joblib").exists()]
    )

    scoped_merchant = resolve_merchant_scope(actor, merchant_id)
    tx_stmt = select(Transaction)
    if scoped_merchant is not None:
        tx_stmt = tx_stmt.where(Transaction.merchant_id == scoped_merchant)
    tx_rows = db.execute(tx_stmt.order_by(Transaction.created_at.desc()).limit(1000)).scalars().all()
    sample_count = len(tx_rows)

    def extract_feature_values(feat: str) -> np.ndarray:
        if sample_count == 0:
            return np.array([], dtype=float)
        if feat == "amount_vs_avg_ratio":
            return np.array(
                [tx.amount / max(tx.avg_amount_30d, 100.0) for tx in tx_rows], dtype=float
            )
        return np.array([float(getattr(tx, feat)) for tx in tx_rows], dtype=float)

    drift_items: list[FeatureDriftItem] = []
    for feat, stats_obj in baseline_stats.items():
        vals = extract_feature_values(feat)
        if len(vals) >= 5:
            psi_val = compute_psi(
                stats_obj["expected_probs"],
                vals,
                stats_obj["bin_edges"],
            )
            live_mean = round(float(np.mean(vals)), 4)
        else:
            psi_val = 0.0
            live_mean = round(float(np.mean(vals)), 4) if len(vals) > 0 else None

        if psi_val >= 0.25:
            drift_status = "significant_shift"
        elif psi_val >= 0.10:
            drift_status = "moderate_shift"
        else:
            drift_status = "stable"

        drift_items.append(
            FeatureDriftItem(
                feature=feat,
                psi=psi_val,
                status=drift_status,
                train_mean=float(stats_obj["train_mean"]),
                live_mean=live_mean,
                sample_count=sample_count,
            )
        )

    return ModelMetricsOut(
        active_model_version=active_ver,
        available_versions=available_versions,
        evaluation_report=evaluation_report,
        drift_monitoring=drift_items,
        live_sample_size=sample_count,
    )
