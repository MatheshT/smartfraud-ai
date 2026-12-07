# SmartFraud AI — Software Requirements Specification

## 1. Product Overview
**Product Name:** SmartFraud AI — Enterprise Intelligent Payment Risk Management Platform  
**Track:** Razorpay Buildathon Track 02 – AI Risk Manager  
**Scope & Positioning:** SmartFraud AI is a **defensive decision-support platform** for payment risk teams and merchant risk analysts. It evaluates simulated or authorized sandbox payment events, computes reproducible fraud risk scores, provides explainable evidence, supports human alert investigation and case resolution, and offers portfolio-level risk analytics.

> **Important Compliance & Safety Boundary:** SmartFraud AI is **not** a live payment processor or payment gateway. It never processes real payments, never accesses real customer cardholder data (PAN/CVV), and never autonomously blocks live financial transactions. All decisions (`allow`, `review`, `flag`) are advisory recommendations for risk teams, and every synthetic event is explicitly labeled as synthetic.

---

## 2. Target Users & Personas
| Role | Scope | Capabilities | Restrictions |
| :--- | :--- | :--- | :--- |
| **Admin** (`admin`) | Platform-wide | Manage merchants, rules, users, view all merchants' analytics/transactions/alerts/cases, access full audit logs, inspect model registry & drift | Cannot mutate/delete append-only audit logs; cannot deploy models automatically via UI |
| **Analyst** (`analyst`) | Merchant-tenant scoped (`merchant_id`) | Ingest/replay synthetic transactions for own merchant, inspect risk scores & AI summaries, triage alerts, create/update/resolve cases, view own merchant analytics & audit trail | Strictly isolated to assigned `merchant_id`; cannot access other merchants' data or manage global system settings |
| **Viewer** (`viewer`) | Merchant-tenant scoped (`merchant_id`) | Read-only access to own merchant dashboard, transactions, alerts, cases, model metrics | Cannot submit transactions, mutate cases, generate AI explanations, or trigger demo actions |

---

## 3. Functional Requirements

### FR-A: Authentication & RBAC
- **FR-A1:** Email + password login with Argon2/bcrypt password hashing and timing-safe verification.
- **FR-A2:** Short-lived signed JWT bearer tokens with unique token ID (`jti`), role, and `merchant_id` claims.
- **FR-A3:** Explicit logout that revokes active `jti` tokens in the token revocation store.
- **FR-A4:** Role-based and tenant-scoped FastAPI dependencies enforcing access boundaries on every endpoint.

### FR-B: Transaction Ingestion & Privacy Guard
- **FR-B1:** Validate single (`POST /api/v1/transactions/analyze`) and batch (`POST /api/v1/transactions/batch`) synthetic/sandbox transaction events.
- **FR-B2:** Support fields: `external_tx_id`, `merchant_id`, `amount`, `currency`, `timestamp`, `payment_method_category`, `merchant_category`, `is_international`, `device_id_hash`, `device_trust_score`, `device_is_new`, `ip_risk_score`, `geo_distance_km`, `geo_velocity_kmh`, `tx_count_1h`, `tx_count_24h`, `amount_sum_24h`, `avg_amount_30d`, `account_age_days`, `failed_attempts_1h`, `is_synthetic`, `scenario_tag`.
- **FR-B3:** Reject prohibited sensitive fields (PAN patterns, `card_number`, `cvv`, `pin`, `secret`) via strict Pydantic validation.

### FR-C: Hybrid Risk Engine & Explainability
- **FR-C1:** Evaluate configurable deterministic rules (e.g., high velocity burst, extreme amount deviation, new device + high IP risk, impossible geo-velocity, high failed attempts).
- **FR-C2:** Run ML inference using frozen scikit-learn artifacts:
  - Unsupervised baseline (`IsolationForest`) producing `anomaly_score` (`[0, 1]`).
  - Supervised classifier (`RandomForestClassifier` / `HistGradientBoostingClassifier`) producing `fraud_probability` (`[0, 1]`).
- **FR-C3:** Clearly separate and expose `anomaly_score`, `fraud_probability`, `rule_score`, and combined `risk_score` (`0–100`).
- **FR-C4:** Map `risk_score` to `risk_level` (`low`, `medium`, `high`, `critical`) and advisory `decision` (`allow`, `review`, `flag`).
- **FR-C5:** Record `model_version`, `rule_matches`, and top `feature_contributions` per scored transaction.

### FR-D: Fraud Analytics
- **FR-D1:** Compute live metrics strictly from stored transactions/alerts/cases (never hardcoded/invented metrics).
- **FR-D2:** Provide volume, risk-level distribution, decision distribution, time-series trends, false-positive vs. confirmed-fraud review rates from resolved cases, and held-out model evaluation metrics.

### FR-E: AI Investigation Assistant
- **FR-E1:** Provider abstraction supporting optional Google Gemini API (`GEMINI_API_KEY`) and deterministic safe fallback when unconfigured or unreachable.
- **FR-E2:** Never allow LLM to set risk scores or make automated decisions.
- **FR-E3:** Defend against prompt injection by sanitizing/truncating untrusted inputs, stripping PII, isolating data inside structured JSON blocks, and validating LLM output against strict JSON schemas.

### FR-F: Alert & Case Management
- **FR-F1:** Automatically raise risk alerts for `review` and `flag` decisions.
- **FR-F2:** Allow analysts/admins to create investigation cases linked to alerts/transactions, assign owners, set priority (`low`, `medium`, `high`, `critical`), update status (`open`, `in_review`, `escalated`, `resolved_fraud`, `resolved_false_positive`), and append timestamped analyst notes.

### FR-G: Append-Only Audit Trail
- **FR-G1:** Record logins, logouts, transaction analyses, case creation/updates, AI explanation requests, demo resets, and rule/merchant actions.
- **FR-G2:** Maintain SHA-256 hash chaining (`prev_hash`, `entry_hash`) per audit entry and expose read-only filtering APIs.

### FR-H: Model Management
- **FR-H1:** Versioned ML artifacts with dataset provenance, feature list, hyperparameter config, validation threshold selection, and held-out test metrics.
- **FR-H2:** Compute population stability / drift indicators comparing live scored synthetic traffic vs. training baseline distributions.
- **FR-H3:** Document manual offline retraining and promotion governance (zero autonomous deployment).

### FR-I: Merchant Management & Tenant Isolation
- **FR-I1:** Manage merchant profiles (`merchant_id`, name, category, risk tier, status).
- **FR-I2:** Enforce strict merchant tenant isolation across transactions, alerts, cases, analytics, AI requests, and audit logs.

### FR-J: Synthetic Demo Mode & Replay
- **FR-J1:** Generate realistic synthetic normal and suspicious scenarios (card testing burst, account takeover, impossible travel, structuring/velocity spike, legitimate high-value purchase).
- **FR-J2:** Replay synthetic event streams, display risk decisions live, and reset demo-only records safely while preserving audit records of the reset action.

---

## 4. Non-Functional Requirements
- **Security:** Argon2/bcrypt hashing, CORS allowlists, security headers, rate limiting, SQL parameterization via SQLAlchemy ORM, no leaked stack traces (`500` returns correlation ID only).
- **Performance:** Single transaction scoring target `< 100 ms` locally (excluding optional external Gemini API latency).
- **Reproducibility:** Fixed seeds (`seed=42`) in dataset generation and ML training; deterministic risk scoring given identical features and model version.
- **Accessibility & UX:** WCAG-conscious contrast, dark/light theme toggle, keyboard navigation, ARIA labels, loading/empty/error/success states.
