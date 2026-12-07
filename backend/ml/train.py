"""Reproducible offline ML training script for SmartFraud AI.

Methodology guarantees:
1. Chronological split (60% train / 20% validation / 20% held-out test) with zero leakage.
2. Preprocessor (imputers, scalers, one-hot encoders) fitted strictly on training data.
3. Unsupervised baseline (IsolationForest) calibrated purely on training decision scores.
4. Simple supervised baseline (LogisticRegression) compared against RandomForestClassifier
   and HistGradientBoostingClassifier using Validation PR-AUC.
5. Decision thresholds tuned strictly on Validation data; Held-out Test evaluated once at end.
6. Fixed random seed (`42`) and immutable versioned artifacts.
"""

from __future__ import annotations

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import (
    HistGradientBoostingClassifier,
    IsolationForest,
    RandomForestClassifier,
)
from sklearn.linear_model import LogisticRegression

from ml.dataset_generator import generate_synthetic_dataset
from ml.evaluate import (
    compute_classification_metrics,
    compute_threshold_tradeoffs,
    select_validation_thresholds,
)
from ml.features import (
    FEATURE_HUMAN_LABELS,
    NUMERIC_FEATURES,
    build_preprocessor,
    engineer_features_df,
)


def compute_training_drift_baselines(X_train_eng: pd.DataFrame) -> dict[str, Any]:
    """Capture training distribution histograms and medians for PSI drift & local sensitivity."""
    monitored = [
        "amount",
        "ip_risk_score",
        "device_trust_score",
        "tx_count_1h",
        "geo_velocity_kmh",
        "failed_attempts_1h",
        "amount_vs_avg_ratio",
    ]
    drift_stats: dict[str, Any] = {}
    for col in monitored:
        vals = X_train_eng[col].to_numpy(dtype=float)
        quantiles = np.linspace(0.0, 1.0, 11)
        edges = np.quantile(vals, quantiles)
        # Ensure strictly monotonic bin edges for histogram stability
        edges[0] = float(np.min(vals)) - 1e-6
        edges[-1] = float(np.max(vals)) + 1e-6
        unique_edges = np.unique(edges)
        if len(unique_edges) < 3:
            unique_edges = np.linspace(float(np.min(vals)) - 1e-3, float(np.max(vals)) + 1e-3, 6)
        counts, final_edges = np.histogram(vals, bins=unique_edges)
        probs = (counts / max(int(counts.sum()), 1)).tolist()
        drift_stats[col] = {
            "bin_edges": [round(float(e), 6) for e in final_edges.tolist()],
            "expected_probs": [round(float(p), 6) for p in probs],
            "train_mean": round(float(np.mean(vals)), 4),
            "train_std": round(float(np.std(vals)), 4),
            "train_median": round(float(np.median(vals)), 4),
        }

    baseline_row = {}
    for col in X_train_eng.columns:
        if pd.api.types.is_numeric_dtype(X_train_eng[col]):
            baseline_row[col] = float(X_train_eng[col].median())
        else:
            baseline_row[col] = str(X_train_eng[col].mode().iloc[0])

    return {"monitored_features": drift_stats, "median_baseline_row": baseline_row}


def train_and_export(
    *,
    version: str = "v1.0.0",
    artifacts_root: Path | None = None,
    seed: int = 42,
    num_events: int = 20000,
) -> dict[str, Any]:
    """Run full chronological ML pipeline and save versioned artifacts + report."""
    root = artifacts_root or (Path(__file__).resolve().parent / "artifacts")
    version_dir = root / version
    version_dir.mkdir(parents=True, exist_ok=True)

    df, dataset_meta = generate_synthetic_dataset(num_events=num_events, seed=seed)
    n_total = len(df)
    train_end = int(n_total * 0.60)
    val_end = int(n_total * 0.80)

    train_df = df.iloc[:train_end].reset_index(drop=True)
    val_df = df.iloc[train_end:val_end].reset_index(drop=True)
    test_df = df.iloc[val_end:].reset_index(drop=True)

    X_train_eng = engineer_features_df(train_df)
    X_val_eng = engineer_features_df(val_df)
    X_test_eng = engineer_features_df(test_df)

    y_train = train_df["is_fraud"].to_numpy(dtype=int)
    y_val = val_df["is_fraud"].to_numpy(dtype=int)
    y_test = test_df["is_fraud"].to_numpy(dtype=int)

    # Fit preprocessor strictly on X_train_eng
    preprocessor = build_preprocessor()
    X_train_proc = preprocessor.fit_transform(X_train_eng)
    X_val_proc = preprocessor.transform(X_val_eng)
    X_test_proc = preprocessor.transform(X_test_eng)

    train_fraud_rate = float(np.clip(y_train.mean(), 0.01, 0.10))

    # 1. Unsupervised Baseline: Isolation Forest
    iso_forest = IsolationForest(
        n_estimators=150,
        contamination=train_fraud_rate,
        random_state=seed,
        n_jobs=1,
    )
    iso_forest.fit(X_train_proc)
    # Higher raw score_samples = more normal; invert for anomaly magnitude
    train_raw_anom = -iso_forest.score_samples(X_train_proc)
    anom_min = float(np.percentile(train_raw_anom, 1))
    anom_max = float(np.percentile(train_raw_anom, 99.5))

    def normalize_anomaly(raw_scores: np.ndarray) -> np.ndarray:
        denom = max(anom_max - anom_min, 1e-6)
        return np.clip((raw_scores - anom_min) / denom, 0.0, 1.0)

    val_anom_scores = normalize_anomaly(-iso_forest.score_samples(X_val_proc))
    test_anom_scores = normalize_anomaly(-iso_forest.score_samples(X_test_proc))

    # 2. Supervised Models
    candidates = {
        "logistic_regression_baseline": LogisticRegression(
            class_weight="balanced",
            max_iter=1000,
            C=1.0,
            random_state=seed,
        ),
        "random_forest": RandomForestClassifier(
            n_estimators=240,
            max_depth=14,
            min_samples_leaf=3,
            class_weight="balanced_subsample",
            random_state=seed,
            n_jobs=1,
        ),
        "hist_gradient_boosting": HistGradientBoostingClassifier(
            max_iter=200,
            max_depth=6,
            learning_rate=0.06,
            class_weight="balanced",
            random_state=seed,
        ),
    }

    val_comparison: dict[str, dict[str, Any]] = {}
    best_name = ""
    best_model: Any = None
    best_val_pr_auc = -1.0

    for name, model in candidates.items():
        model.fit(X_train_proc, y_train)
        val_prob = model.predict_proba(X_val_proc)[:, 1]
        metrics_at_half = compute_classification_metrics(y_val, val_prob, threshold=0.50)
        val_comparison[name] = metrics_at_half
        if metrics_at_half["pr_auc"] > best_val_pr_auc:
            best_val_pr_auc = metrics_at_half["pr_auc"]
            best_name = name
            best_model = model

    # Calibrate winning supervised model using 3-fold CV strictly within X_train_proc
    from sklearn.calibration import CalibratedClassifierCV

    calibrated_model = CalibratedClassifierCV(
        estimator=candidates[best_name].__class__(**candidates[best_name].get_params()),
        method="sigmoid",
        cv=3,
    )
    calibrated_model.fit(X_train_proc, y_train)
    uncalibrated_for_importance = best_model
    best_model = calibrated_model

    # 3. Threshold tuning strictly on validation set for winning supervised model
    best_val_prob = best_model.predict_proba(X_val_proc)[:, 1]
    review_thr, flag_thr, thr_notes = select_validation_thresholds(y_val, best_val_prob)
    val_at_flag = compute_classification_metrics(y_val, best_val_prob, flag_thr)
    val_at_review = compute_classification_metrics(y_val, best_val_prob, review_thr)
    val_iso_metrics = compute_classification_metrics(y_val, val_anom_scores, threshold=0.65)

    # 4. Final single-pass evaluation on held-out test set
    test_prob = best_model.predict_proba(X_test_proc)[:, 1]
    test_at_flag = compute_classification_metrics(y_test, test_prob, flag_thr)
    test_at_review = compute_classification_metrics(y_test, test_prob, review_thr)
    test_iso_metrics = compute_classification_metrics(y_test, test_anom_scores, threshold=0.65)
    test_tradeoffs = compute_threshold_tradeoffs(y_test, test_prob)

    # Global feature importances from base fitted estimator (tree importances or linear coef magnitudes)
    feature_names = list(preprocessor.get_feature_names_out())
    global_importances: list[dict[str, Any]] = []
    raw_imp = None
    if hasattr(uncalibrated_for_importance, "feature_importances_"):
        raw_imp = np.asarray(uncalibrated_for_importance.feature_importances_, dtype=float)
    elif hasattr(uncalibrated_for_importance, "coef_"):
        coef = np.abs(np.asarray(uncalibrated_for_importance.coef_[0], dtype=float))
        total_coef = float(coef.sum()) or 1.0
        raw_imp = coef / total_coef

    if raw_imp is not None:
        agg: dict[str, float] = {}
        for fname, val in zip(feature_names, raw_imp, strict=False):
            clean = fname.split("__", 1)[-1]
            base = clean
            for cat in ("payment_method_category", "merchant_category", "currency"):
                if clean.startswith(cat + "_"):
                    base = cat
                    break
            agg[base] = agg.get(base, 0.0) + float(val)
        sorted_imp = sorted(agg.items(), key=lambda x: x[1], reverse=True)
        global_importances = [
            {
                "feature": k,
                "label": FEATURE_HUMAN_LABELS.get(k, k),
                "importance": round(v, 4),
            }
            for k, v in sorted_imp[:12]
        ]

    drift_and_baseline = compute_training_drift_baselines(X_train_eng)

    # Save versioned model bundle
    bundle = {
        "version": version,
        "selected_supervised_model_name": best_name,
        "preprocessor": preprocessor,
        "isolation_forest": iso_forest,
        "anomaly_min": anom_min,
        "anomaly_max": anom_max,
        "supervised_model": best_model,
        "review_threshold": review_thr,
        "flag_threshold": flag_thr,
        "median_baseline_row": drift_and_baseline["median_baseline_row"],
        "feature_names_out": feature_names,
        "numeric_features": NUMERIC_FEATURES,
    }
    joblib.dump(bundle, version_dir / "model_bundle.joblib")

    report: dict[str, Any] = {
        "model_version": version,
        "trained_at": datetime.now(UTC).isoformat(),
        "seed": seed,
        "dataset_provenance": dataset_meta,
        "splits": {
            "method": "chronological_60_20_20",
            "train_rows": int(len(train_df)),
            "train_fraud_count": int(y_train.sum()),
            "train_fraud_rate": round(float(y_train.mean()), 4),
            "validation_rows": int(len(val_df)),
            "validation_fraud_count": int(y_val.sum()),
            "validation_fraud_rate": round(float(y_val.mean()), 4),
            "test_rows": int(len(test_df)),
            "test_fraud_count": int(y_test.sum()),
            "test_fraud_rate": round(float(y_test.mean()), 4),
        },
        "models": {
            "unsupervised_baseline": "IsolationForest",
            "selected_supervised_model": best_name,
            "validation_model_comparison_at_0_5": val_comparison,
        },
        "threshold_selection": thr_notes,
        "validation_metrics": {
            "supervised_at_flag_threshold": val_at_flag,
            "supervised_at_review_threshold": val_at_review,
            "unsupervised_isolation_forest_at_0_65": val_iso_metrics,
        },
        "held_out_test_metrics": {
            "supervised_at_flag_threshold": test_at_flag,
            "supervised_at_review_threshold": test_at_review,
            "unsupervised_isolation_forest_at_0_65": test_iso_metrics,
            "threshold_tradeoffs": test_tradeoffs,
        },
        "global_feature_importances": global_importances,
        "governance": {
            "auto_deploy_enabled": False,
            "retraining_policy": "Offline manual retraining + validation review + explicit version bump",
            "limitations": [
                "Trained and evaluated on synthetic transactions; validate on authorized historical sandbox logs before production use.",
                "Anomaly score (IsolationForest) measures statistical rarity, NOT calibrated probability of fraud.",
                "Class imbalance (~2.8%) implies low precision at aggressive low thresholds; human analyst review is essential.",
            ],
        },
    }

    (version_dir / "evaluation_report.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )
    (version_dir / "feature_baseline_stats.json").write_text(
        json.dumps(drift_and_baseline["monitored_features"], indent=2), encoding="utf-8"
    )
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Train SmartFraud AI baseline & supervised models.")
    parser.add_argument("--version", default="v1.0.0")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--events", type=int, default=20000)
    args = parser.parse_args()

    report = train_and_export(version=args.version, seed=args.seed, num_events=args.events)
    print(
        json.dumps(
            {
                "model_version": report["model_version"],
                "selected_supervised_model": report["models"]["selected_supervised_model"],
                "validation_thresholds": report["threshold_selection"],
                "held_out_test_flag_metrics": report["held_out_test_metrics"][
                    "supervised_at_flag_threshold"
                ],
                "held_out_test_review_metrics": report["held_out_test_metrics"][
                    "supervised_at_review_threshold"
                ],
                "held_out_test_isolation_forest": report["held_out_test_metrics"][
                    "unsupervised_isolation_forest_at_0_65"
                ],
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
