# SmartFraud AI — Machine Learning Methodology & Evaluation Report

## 1. Dataset Provenance, License & Limitations
- **Dataset Name:** `SmartFraud-Synthetic-PaymentRisk-30D`
- **Source & Generation:** Generated reproducibly via `backend/ml/dataset_generator.py` (`seed=42`, `num_events=20000`, `num_accounts=1200`) across a 30-day chronological timeline (`2026-11-01T00:00:34Z` to `2026-11-30T23:59:00Z`).
- **License:** MIT (open-source synthetic dataset generated within this repository).
- **Disclosure:** **100% synthetic data.** No real customer, merchant, cardholder, or bank chargeback records are used.
- **Label Definition (`is_fraud`):** Binary synthetic indicator (`1` = simulated adversarial fraud typology, `0` = benign activity). Overall prevalence is **3.065% (613 / 20,000 events)** across:
  - Normal baseline traffic (`18,448`)
  - Benign overlapping anomalies: `legit_high_value_travel` (`488`), `legit_new_device_spike` (`481`)
  - Adversarial fraud typologies: `fraud_velocity_burst` (`159`), `fraud_ato_new_device` (`168`), `fraud_geo_impossible` (`133`), `fraud_young_cashout` (`123`)
- **Limitations:**
  1. Synthetic feature correlations may differ from real production merchant traffic.
  2. Real fraud evolves adversarially over time (concept drift), requiring ongoing PSI monitoring and human review.
  3. Because base prevalence is ~3%, low classification thresholds rapidly increase false positives.

---

## 2. Leakage Prevention & Chronological Split
1. **Causal Rolling History:** Every per-account velocity/spend feature (`tx_count_1h`, `tx_count_24h`, `amount_sum_24h`, `avg_amount_30d`) is computed strictly from events occurring *prior* to the current timestamp.
2. **Chronological 60 / 20 / 20 Split:**
   - **Training Set (first 60%):** `12,000` events (`363` fraud, `3.02%` rate)
   - **Validation Set (next 20%):** `4,000` events (`121` fraud, `3.02%` rate)
   - **Held-Out Test Set (final 20%):** `4,000` events (`129` fraud, `3.23%` rate)
3. **Strict Fit Isolation:** Imputers, scalers, one-hot encoders, Isolation Forest anomaly normalization bounds, and 3-fold sigmoid probability calibration are fitted **exclusively on the training split**.

---

## 3. Model Comparison & Validation Threshold Tuning (`v1.0.0`)

| Model (Evaluated on Validation Split @ 0.50) | Precision | Recall | F1 | FPR | PR-AUC | ROC-AUC |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **IsolationForest (Unsupervised @ 0.65 anomaly score)** | 0.5415 | 0.9174 | 0.6810 | 0.0242 | 0.8329 | 0.9869 |
| **LogisticRegression Baseline (Selected by Val PR-AUC)** | 0.5385 | 0.9256 | 0.6809 | 0.0247 | **0.8521** | 0.9737 |
| **RandomForestClassifier** | 0.9386 | 0.8843 | 0.9106 | 0.0018 | 0.8229 | 0.9882 |
| **HistGradientBoostingClassifier** | 0.8770 | 0.8843 | 0.8807 | 0.0039 | 0.8475 | 0.9598 |

### Validation-Selected Operating Thresholds
After calibrating the selected supervised classifier (`logistic_regression_baseline` + 3-fold `CalibratedClassifierCV(method="sigmoid")` on training data):
- **`review_threshold = 0.05`** (selected to maximize validation recall below `flag_threshold` subject to validation FPR <= 6.0%)
- **`flag_threshold = 0.27`** (selected to maximize validation F1 subject to validation FPR <= 2.5%)

---

## 4. Final Held-Out Test Set Results (`n = 4,000`, `129` positives)

| Operating Point | Threshold | Precision | Recall | F1 | FPR | PR-AUC | ROC-AUC | Confusion Matrix (TN / FP / FN / TP) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Supervised @ Flag** | `0.27` | **0.9360** | **0.9070** | **0.9213** | **0.0021** | **0.8774** | **0.9743** | `3863 / 8 / 12 / 117` |
| **Supervised @ Review** | `0.05` | 0.6914 | 0.9380 | 0.7961 | 0.0139 | 0.8774 | 0.9743 | `3817 / 54 / 8 / 121` |
| **IsolationForest (Unsupervised)** | `0.65` | 0.5195 | 0.9302 | 0.6667 | 0.0287 | 0.8633 | 0.9827 | `3760 / 111 / 9 / 120` |

> **Score Separation Guarantee:** `anomaly_score` (from `IsolationForest`) measures statistical rarity relative to training behavior and is never labeled as fraud probability; `fraud_probability` comes exclusively from the calibrated supervised model; and `risk_score` (`0–100`) blends both alongside deterministic risk rules.

---

## 5. Explainability & Governance
- **Rule Evidence:** Every triggered deterministic rule reports rule ID, severity, points, and numeric trigger reason.
- **Local Feature Contributions:** At inference time, each scored event computes deterministic single-feature perturbation sensitivity (`fraud_probability(x) - fraud_probability(x_feature_set_to_train_median)`) across 14 interpretable features.
- **Retraining Policy:** Models are retrained offline via `python -m ml.train --version <vX.Y.Z>` and promoted only through explicit configuration review (`ACTIVE_MODEL_VERSION`). Automated runtime model deployment is disabled.
