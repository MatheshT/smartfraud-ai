"""Phase 3 tests: synthetic dataset causality, leakage prevention, and ML training."""

from pathlib import Path

import numpy as np
import pandas as pd

from ml.dataset_generator import generate_synthetic_dataset
from ml.evaluate import compute_psi
from ml.features import build_preprocessor, engineer_features_df
from ml.train import train_and_export


def test_synthetic_dataset_is_chronological_and_labeled() -> None:
    df, meta = generate_synthetic_dataset(num_events=1500, num_accounts=120, seed=42)
    assert meta["is_synthetic"] is True
    assert len(df) == 1500
    assert df["is_synthetic"].all()

    timestamps = pd.to_datetime(df["event_timestamp"], utc=True)
    assert timestamps.is_monotonic_increasing

    # Class imbalance check (~2-5%)
    fraud_rate = float(df["is_fraud"].mean())
    assert 0.01 <= fraud_rate <= 0.08


def test_feature_engineering_and_preprocessor_determinism() -> None:
    df, _ = generate_synthetic_dataset(num_events=500, num_accounts=50, seed=7)
    train_df = df.iloc[:300]
    val_df = df.iloc[300:]

    X_train = engineer_features_df(train_df)
    X_val = engineer_features_df(val_df)

    prep = build_preprocessor()
    X_train_t = prep.fit_transform(X_train)
    X_val_t = prep.transform(X_val)

    assert X_train_t.shape[0] == 300
    assert X_val_t.shape[0] == 200
    assert X_train_t.shape[1] == X_val_t.shape[1]
    assert not np.isnan(X_train_t).any()
    assert not np.isnan(X_val_t).any()


def test_training_pipeline_produces_reproducible_artifacts(tmp_path: Path) -> None:
    report_a = train_and_export(
        version="v_test_1", artifacts_root=tmp_path, seed=42, num_events=3000
    )
    report_b = train_and_export(
        version="v_test_2", artifacts_root=tmp_path, seed=42, num_events=3000
    )

    assert (tmp_path / "v_test_1" / "model_bundle.joblib").exists()
    assert (tmp_path / "v_test_1" / "evaluation_report.json").exists()
    assert (tmp_path / "v_test_1" / "feature_baseline_stats.json").exists()

    # Exact reproducibility for fixed seed
    assert (
        report_a["held_out_test_metrics"]["supervised_at_flag_threshold"]
        == report_b["held_out_test_metrics"]["supervised_at_flag_threshold"]
    )

    rev_thr = report_a["threshold_selection"]["selected_review_threshold"]
    flag_thr = report_a["threshold_selection"]["selected_flag_threshold"]
    assert 0.0 < rev_thr < flag_thr < 1.0

    test_metrics = report_a["held_out_test_metrics"]["supervised_at_flag_threshold"]
    assert 0.5 < test_metrics["pr_auc"] <= 1.0
    assert 0.5 < test_metrics["roc_auc"] <= 1.0


def test_psi_drift_computation() -> None:
    expected = [0.25, 0.25, 0.25, 0.25]
    edges = [0.0, 10.0, 20.0, 30.0, 40.0]
    stable_vals = np.array([5.0, 15.0, 25.0, 35.0] * 25)
    shifted_vals = np.array([35.0] * 95 + [5.0] * 5)

    assert compute_psi(expected, stable_vals, edges) < 0.05
    assert compute_psi(expected, shifted_vals, edges) > 0.5
