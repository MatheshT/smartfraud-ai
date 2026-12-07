# SmartFraud AI — Enterprise Intelligent Payment Risk Management Platform

**Razorpay Buildathon Track 02 – AI Risk Manager**

> **Safety & Compliance Notice:** SmartFraud AI is a **defensive decision-support platform** built exclusively for simulated and authorized sandbox payment events. It is **not** a payment processor, never stores card numbers (PAN/CVV) or secrets, never makes real payment requests, and never autonomously blocks live customer payments.

---

## 1. Problem Statement & Target Users
Digital commerce and fintech risk teams face escalating abuse across velocity card/UPI testing, account takeover (ATO), impossible-travel geo-anomalies, and newly registered cash-out accounts. Static rules alone produce high false positives on legitimate flash sales or travel purchases, while opaque black-box ML models frustrate compliance and human investigators.

**Target Users:**
- **Platform Risk Admins (`admin`):** Manage merchant tenants, tune deterministic rules, oversee model governance and PSI drift, and inspect platform-wide audit trails.
- **Merchant Fraud Analysts (`analyst`):** Strictly scoped to their assigned merchant tenant; inspect risk assessments, investigate alerts, generate AI plain-language summaries, and resolve investigation cases (`resolved_fraud` vs. `resolved_false_positive`).
- **Merchant Viewers (`viewer`):** Read-only visibility into their merchant's transactions, alerts, cases, and analytics.

---

## 2. System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend (React + TypeScript + Vite + Tailwind)"]
        UI["Overview, Explorer, Detail, Alerts, Cases, Demo, Models, Audit"]
    end

    subgraph API["FastAPI Backend (/api/v1)"]
        MW["Security Headers + Rate Limiter + Request ID"]
        Auth["JWT Bearer + Token Revocation + RBAC + Tenant Isolation"]
        Guard["Strict Pydantic Validation & PAN/CVV Rejection Guard"]
    end

    subgraph Engine["Hybrid Risk & Investigation Services"]
        Rules["Deterministic Rules Engine"]
        ML["Frozen ML Bundle (IsolationForest + Calibrated Supervised Classifier)"]
        Agg["Hybrid Risk Score (0-100) + Advisory Decision (allow/review/flag)"]
        Cases["Alert & Case Workflow"]
        Audit["SHA-256 Hash-Chained Audit Trail"]
        Demo["Synthetic Demo Generator & Replay"]
    end

    subgraph AI["AI Investigation Assistant"]
        San["Prompt-Injection Sanitizer & Minimal Payload Builder"]
        Prov{"Provider Abstraction"}
        Gem["Optional Gemini API"]
        Fallback["Deterministic Safe Fallback"]
    end

    subgraph Storage["Persistence & Offline ML"]
        DB[("PostgreSQL (Docker/Prod) / SQLite (Quick-Start)")]
        Redis[("Redis (Optional Rate-Limiting)")]
        Offline["Offline Chronological Pipeline (ml/train.py)"]
    end

    UI --> MW --> Auth --> Guard
    Guard --> Rules --> Agg
    Guard --> ML --> Agg
    Agg --> DB
    Agg --> Cases --> DB
    Auth --> Audit --> DB
    Demo --> Agg
    Guard --> San --> Prov
    Prov -->|GEMINI_API_KEY configured| Gem
    Prov -->|Unconfigured / Timeout / Invalid| Fallback
    Offline --> ML
    MW -. optional .-> Redis
```

---

## 3. Core Features Implemented
- **Authentication & RBAC:** `bcrypt` password hashing, signed HS256 JWT tokens, JTI revocation on logout (`revoked_tokens`), `admin`/`analyst`/`viewer` roles, and strict merchant tenant isolation.
- **Transaction Ingestion & Privacy Guard:** Single (`/transactions/analyze`) and batch (`/transactions/batch`) ingestion rejecting prohibited card numbers (PAN patterns), `cvv`/`pin`/`secret` keys, and unknown fields (`422`).
- **Hybrid Explainable Risk Engine:** Clearly separates:
  - **Combined Risk Score (`0–100`)** & **Advisory Decision** (`allow` | `review` | `flag`)
  - **Supervised Fraud Probability (`0–1`)** from calibrated supervised classification
  - **Unsupervised Anomaly Score (`0–1`)** from `IsolationForest` (statistical rarity, **not** probability of fraud)
  - **Deterministic Rule Matches** (`rule_id`, severity, points, reason)
  - **Local ML Feature Contributions** (single-feature perturbation sensitivity vs. training median)
- **Fraud Analytics:** Real-time counts, risk/decision distributions, daily trends, and reviewed false-positive rate computed strictly from database records.
- **AI Investigation Assistant:** Optional Google Gemini integration (`AI_PROVIDER=gemini` + `GEMINI_API_KEY`) behind a clean `AIExplainerProvider` abstraction with automatic deterministic fallback, prompt-injection sanitization, `<UNTRUSTED_TRANSACTION_DATA>` JSON isolation, output schema validation, and explicit advisory labeling.
- **Alert & Case Management:** Auto-raised alerts on `review`/`flag`, full case creation/assignment/priority/status lifecycle, timestamped analyst notes, and resolution tracking.
- **Append-Only Audit Trail:** SHA-256 hash-chained `audit_logs` (`prev_hash`, `entry_hash`) verifying sequential integrity across logins, scoring, cases, AI calls, and demo actions.
- **Model Governance & Drift:** Versioned immutable bundles (`backend/ml/artifacts/v1.0.0/`), held-out test metrics, live PSI drift detection, and manual offline retraining only.
- **Synthetic Demo Mode:** Replay a curated 6-scenario timeline, generate configurable synthetic batches, and reset synthetic data safely while preserving audit records.

---

## 4. Machine Learning Methodology & Verified Results

Full methodology is documented in [docs/ML_METHODOLOGY.md](docs/ML_METHODOLOGY.md).

- **Dataset:** `SmartFraud-Synthetic-PaymentRisk-30D` (`backend/ml/dataset_generator.py`, MIT license, **100% synthetic**). `20,000` chronological events across `1,200` accounts (`613` positives, `3.065%` prevalence) with strictly causal historical rolling features.
- **Leakage Prevention:** Chronological `60% / 20% / 20%` split (`12,000` train / `4,000` validation / `4,000` held-out test). All imputers, scalers, encoders, anomaly bounds, and 3-fold sigmoid calibration are fitted exclusively on training data.
- **Model Selection & Thresholds (`v1.0.0`):**
  - Validation PR-AUC selected `logistic_regression_baseline` (`0.8521`) over `hist_gradient_boosting` (`0.8475`) and `random_forest` (`0.8229`).
  - Validation-selected thresholds: `review_threshold = 0.05`, `flag_threshold = 0.27`.
- **Held-Out Test Results (`n = 4,000`, `129` positives):**
  - **Supervised @ Flag (`0.27`):** Precision `0.9360`, Recall `0.9070`, F1 `0.9213`, FPR `0.0021`, PR-AUC `0.8774`, ROC-AUC `0.9743` (`TN=3863, FP=8, FN=12, TP=117`).
  - **Supervised @ Review (`0.05`):** Precision `0.6914`, Recall `0.9380`, F1 `0.7961`, FPR `0.0139` (`TN=3817, FP=54, FN=8, TP=121`).
  - **Unsupervised `IsolationForest` (`0.65` anomaly):** Precision `0.5195`, Recall `0.9302`, F1 `0.6667`, FPR `0.0287`, PR-AUC `0.8633`, ROC-AUC `0.9827` (`TN=3760, FP=111, FN=9, TP=120`).

---

## 5. Quick-Start Setup Instructions

### Prerequisites
- Python `3.11+`
- Node.js `20+` (`v22.18` verified) & `npm`
- Optional: Docker & Docker Compose for PostgreSQL + Redis containerized stack

### Local Quick-Start (SQLite + Vite)
1. **Configure Environment:**
   ```bash
   cp .env.example .env
   # Review .env and set a strong JWT_SECRET_KEY (>= 32 chars). Keep GEMINI_API_KEY blank for fallback mode.
   ```
2. **Backend Setup & Migrations:**
   ```bash
   cd backend
   python -m venv .venv
   # Windows: .venv\Scripts\activate  |  Linux/macOS: source .venv/bin/activate
   pip install -r requirements.txt -r requirements-dev.txt
   python -m ml.train --version v1.0.0 --seed 42 --events 20000
   alembic upgrade head
   uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
3. **Frontend Setup:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
4. **Access the Application:**
   - UI Dashboard: `http://localhost:5173`
   - OpenAPI Docs: `http://127.0.0.1:8000/api/v1/docs`

### Local Demo Credentials (Seeded automatically on startup)
| Persona | Email | Password | Role | Tenant Scope |
| :--- | :--- | :--- | :--- | :--- |
| Platform Risk Admin | `admin@smartfraud.ai` | `SmartFraud!Demo2026` | `admin` | All Merchants |
| NovaCart Analyst | `analyst.mer1@smartfraud.ai` | `SmartFraud!Demo2026` | `analyst` | `mer_nova_retail` |
| Orbit Analyst | `analyst.mer2@smartfraud.ai` | `SmartFraud!Demo2026` | `analyst` | `mer_orbit_digital` |
| NovaCart Viewer | `viewer.mer1@smartfraud.ai` | `SmartFraud!Demo2026` | `viewer` | `mer_nova_retail` (Read-Only) |

### Containerized Setup (PostgreSQL + Redis + Nginx)
```bash
docker compose up --build -d
```
*(Note: `docker-compose.yml`, backend/frontend `Dockerfile`s, and `nginx.conf` are authored for production-like deployment; Docker Engine was not installed on the local build host, so container startup was not executed locally.)*

---

## 6. Environment Variables Reference
See [.env.example](.env.example) for all options:
- `DATABASE_URL`: SQLAlchemy DSN (`sqlite:///./smartfraud_local.db` or `postgresql+psycopg2://...`).
- `JWT_SECRET_KEY`: Minimum 32-character HS256 signing secret.
- `CORS_ORIGINS`: Comma-separated allowed origins (wildcard `*` blocked).
- `RATE_LIMIT_LOGIN_PER_MINUTE` / `RATE_LIMIT_API_PER_MINUTE` / `REDIS_URL`.
- `ACTIVE_MODEL_VERSION`: Loaded ML artifact directory (`v1.0.0`).
- `AI_PROVIDER` (`fallback` | `gemini`), `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_TIMEOUT_SECONDS`.

---

## 7. API Endpoints Summary (`/api/v1`)
- `GET /health` — Readiness & runtime metadata
- `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` — Auth & JTI revocation
- `POST /transactions/analyze`, `POST /transactions/batch`, `GET /transactions`, `GET /transactions/{id}`
- `GET /alerts`, `PATCH /alerts/{id}`
- `POST /cases`, `GET /cases`, `GET /cases/{id}`, `PATCH /cases/{id}`
- `GET /analytics/overview`
- `GET /models/metrics`
- `GET /merchants`, `POST /merchants`, `GET /merchants/{id}`, `PATCH /merchants/{id}`, `GET /merchants/rules`, `PATCH /merchants/rules/{rule_id}`
- `GET /audit-logs`
- `POST /ai/explain`
- `POST /demo/generate`, `POST /demo/replay`, `POST /demo/reset`

---

## 8. Security & Threat Model
Detailed in [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md). Key controls:
- Strict RBAC + merchant tenant filtering at query and handler boundaries (`403` on cross-tenant access).
- Rejection of PAN digit sequences, CVV/PIN keywords, and extra payload keys.
- Security response headers (`X-Content-Type-Options`, `X-Frame-Options: DENY`, CSP, `Cache-Control: no-store` on `/auth`).
- Prompt-injection stripping, `<UNTRUSTED_TRANSACTION_DATA>` fencing, and strict Pydantic output validation.

---

## 9. Verification & Measured Performance

### Backend Automated Suite (`pytest -v`)
- **23 / 23 passed** (`test_auth_rbac.py`, `test_ml_pipeline.py`, `test_risk_engine.py`, `test_transactions_api.py`, `test_tenant_isolation.py`, `test_cases_alerts_audit.py`, `test_ai_explainer.py`, `test_demo_simulator.py`, `test_security_headers_validation.py`, `test_e2e_primary_flow.py`).

### Frontend Automated Suite & Build
- **TypeScript Check (`npm run lint` / `tsc --noEmit`):** 0 errors.
- **Component Tests (`npm test` / Vitest):** 3 test files passed, 4 tests passed (`LoginPage.test.tsx`, `OverviewPage.test.tsx`, `AiAndBadges.test.tsx`).
- **Production Bundle (`npm run build` / `tsc -b && vite build`):** Built cleanly (`dist/index.html`, CSS `23.54 kB`, JS `692.39 kB`).
- **Headless Browser E2E (`frontend/e2e/verify-browser.mjs` with `chrome.exe`):** Verified login, 6-scenario synthetic replay, transaction inspection, AI explanation (`deterministic_fallback`), investigation case creation/resolution, ML & Drift page (`v1.0.0`), SHA-256 audit chain (`VERIFIED`), and safe synthetic reset.

### Controlled Local Load Test (`backend/tests/load_test.py`)
Measured against local single-worker `uvicorn` + SQLite (`--requests 60 --concurrency 4` on `POST /api/v1/transactions/analyze`):
- **Success rate:** `60 / 60` (`201 Created`, `0` errors)
- **Wall time:** `8.063 s`
- **Measured throughput:** `7.44 req/s`
- **Observed latency (ms):** `min=142.98`, `mean=533.23`, `p50=465.64`, `p95=1045.07`, `p99=1258.15`, `max=1278.37`
*(Latency reflects synchronous `IsolationForest` + perturbation explainability + SQLite single-writer lock serialization across 4 concurrent requests.)*

---

## 10. Five-Minute Demonstration Script & Known Limitations
- **Demo Walkthrough:** [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)
- **Known Limitations:**
  1. Trained and validated on synthetic behavioral distributions (`SmartFraud-Synthetic-PaymentRisk-30D`), not production chargeback feeds.
  2. Application-level hash chaining in `audit_logs` detects tampering by application users, but a privileged DB superuser can alter database rows unless mirrored to external WORM storage.
  3. Local quick-start uses SQLite (single-writer lock under concurrency) and in-memory rate limiting; multi-worker deployments should enable PostgreSQL and `REDIS_URL`.
  4. Dockerfiles and `docker-compose.yml` are provided for containerized deployments but were not executed on this Windows host due to absence of local Docker Engine.
