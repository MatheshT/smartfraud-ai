"""Model evaluation metrics, validation threshold tuning, and PSI drift computation."""

from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.metrics import (
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)


def compute_classification_metrics(
    y_true: np.ndarray, y_prob: np.ndarray, threshold: float
) -> dict[str, Any]:
    """Compute precision, recall, F1, FPR, PR-AUC, ROC-AUC, and confusion matrix."""
    y_pred = (y_prob >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    fpr = float(fp / (fp + tn)) if (fp + tn) > 0 else 0.0

    return {
        "threshold": round(float(threshold), 4),
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "false_positive_rate": round(fpr, 4),
        "pr_auc": round(float(average_precision_score(y_true, y_prob)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, y_prob)), 4),
        "confusion_matrix": {
            "tn": int(tn),
            "fp": int(fp),
            "fn": int(fn),
            "tp": int(tp),
        },
    }


def compute_threshold_tradeoffs(
    y_true: np.ndarray, y_prob: np.ndarray, thresholds: list[float] | None = None
) -> list[dict[str, Any]]:
    """Evaluate precision/recall/F1/FPR across threshold grid."""
    grid = thresholds or [round(0.10 + 0.05 * i, 2) for i in range(17)]
    results = []
    for thr in grid:
        m = compute_classification_metrics(y_true, y_prob, thr)
        results.append(
            {
                "threshold": m["threshold"],
                "precision": m["precision"],
                "recall": m["recall"],
                "f1": m["f1"],
                "false_positive_rate": m["false_positive_rate"],
            }
        )
    return results


def select_validation_thresholds(
    y_val: np.ndarray, val_prob: np.ndarray
) -> tuple[float, float, dict[str, Any]]:
    """Select flag & review probability thresholds strictly from validation data.

    - `flag_threshold`: maximizes F1 on validation set subject to FPR <= 0.025 (if achievable).
    - `review_threshold`: lower threshold capturing broader suspicious recall while keeping FPR <= 0.08.
    """
    candidates = [round(0.05 + 0.02 * i, 2) for i in range(45)]  # 0.05 .. 0.93
    best_flag_thr = 0.70
    best_flag_f1 = -1.0

    for thr in candidates:
        m = compute_classification_metrics(y_val, val_prob, thr)
        if m["false_positive_rate"] <= 0.025 and m["f1"] > best_flag_f1:
            best_flag_f1 = m["f1"]
            best_flag_thr = thr

    if best_flag_f1 < 0:
        for thr in candidates:
            m = compute_classification_metrics(y_val, val_prob, thr)
            if m["f1"] > best_flag_f1:
                best_flag_f1 = m["f1"]
                best_flag_thr = thr

    best_review_thr = max(0.08, round(best_flag_thr * 0.55, 2))
    best_review_recall = -1.0
    for thr in candidates:
        if thr >= best_flag_thr:
            continue
        m = compute_classification_metrics(y_val, val_prob, thr)
        if m["false_positive_rate"] <= 0.06 and m["recall"] > best_review_recall:
            best_review_recall = m["recall"]
            best_review_thr = thr

    return best_review_thr, best_flag_thr, {
        "flag_selection_criterion": "Max validation F1 subject to validation FPR <= 2.5%",
        "review_selection_criterion": "Max validation recall below flag_threshold subject to FPR <= 6.0%",
        "selected_review_threshold": best_review_thr,
        "selected_flag_threshold": best_flag_thr,
    }


def compute_psi(expected_probs: list[float], actual_values: np.ndarray, bin_edges: list[float]) -> float:
    """Compute Population Stability Index (PSI) for numeric drift monitoring."""
    if len(actual_values) == 0:
        return 0.0
    counts, _ = np.histogram(actual_values, bins=np.array(bin_edges, dtype=float))
    total = max(int(counts.sum()), 1)
    actual_probs = counts / total

    psi = 0.0
    eps = 1e-4
    for exp_p, act_p in zip(expected_probs, actual_probs, strict=False):
        e = max(float(exp_p), eps)
        a = max(float(act_p), eps)
        psi += (a - e) * float(np.log(a / e))
    return round(float(psi), 4)
