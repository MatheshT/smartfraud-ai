# SmartFraud AI — System Architecture

## 1. High-Level Component Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend (React + TypeScript + Vite + Tailwind)"]
        UI["Dashboard, Explorer, Alerts, Cases, Models, Audit, Demo"]
        AuthCtx["Auth Context & Theme Provider"]
    end

    subgraph Gateway["FastAPI Application Layer (/api/v1)"]
        SecMW["Security Headers + Rate Limiter + Request ID Middleware"]
        AuthDep["JWT Auth + RBAC + Tenant Isolation Dependencies"]
        API["Versioned REST Routers (auth, transactions, alerts, cases, analytics, models, audit, ai, demo)"]
    end

    subgraph Core["Risk & Investigation Services"]
        PII["PII / Card Guard Validator"]
        Rules["Deterministic Rules Engine"]
        MLInf["ML Inference Service (IsolationForest + Supervised Classifier)"]
        RiskComb["Hybrid Risk Aggregator (0-100 Score & Advisory Decision)"]
        CaseSvc["Alert & Case Workflow Service"]
        AuditSvc["Append-Only Hash-Chained Audit Service"]
        DemoSvc["Synthetic Scenario Generator & Replay"]
    end

    subgraph AI["AI Explanation Boundary"]
        Sanitizer["Prompt-Injection Sanitizer & Minimal Payload Builder"]
        Provider{"AI Provider Abstraction"}
        Gemini["Optional Gemini API Client"]
        Fallback["Deterministic Safe Fallback Explainer"]
        Validator["Output Schema Validator & Labeling"]
    end

    subgraph Data["Persistence & Offline ML"]
        DB[("PostgreSQL (Prod) / SQLite (Local Quick-Start)")]
        Redis[("Redis (Optional Rate-Limit / Cache)")]
        Artifacts["Versioned ML Artifacts (joblib + JSON metrics)"]
        Trainer["Offline Chronological ML Pipeline (train.py / evaluate.py)"]
    end

    UI --> AuthCtx --> SecMW --> AuthDep --> API
    API --> PII --> Rules --> RiskComb
    PII --> MLInf --> RiskComb
    RiskComb --> DB
    RiskComb --> CaseSvc --> DB
    API --> AuditSvc --> DB
    API --> DemoSvc --> RiskComb
    API --> Sanitizer --> Provider
    Provider -->|GEMINI_API_KEY set| Gemini --> Validator
    Provider -->|No key or error| Fallback --> Validator
    Validator --> API
    Trainer --> Artifacts --> MLInf
    SecMW -. optional .-> Redis
```

---

## 2. Transaction Risk Scoring Data Flow

```mermaid
sequenceDiagram
    autonumber
    actor Analyst as Merchant Analyst / Demo Runner
    participant API as FastAPI /transactions/analyze
    participant Guard as Auth + Tenant + PII Guard
    participant Rules as Deterministic Rules Engine
    participant ML as Frozen ML Bundle (v1.0.0)
    participant Agg as Hybrid Risk Engine
    participant DB as SQLAlchemy DB
    participant Audit as Audit Trail

    Analyst->>API: POST synthetic transaction event + Bearer JWT
    API->>Guard: Verify JWT, role (admin/analyst), tenant match, no PAN/CVV
    Guard-->>API: Validated Synthetic Payload
    API->>Rules: Evaluate deterministic rules
    Rules-->>API: rule_score (0-100) + rule_matches[]
    API->>ML: Transform features (train-fitted pipeline)
    ML-->>API: anomaly_score (IsoForest), fraud_probability (Classifier), feature_contributions[]
    API->>Agg: Combine rule_score, fraud_probability, anomaly_score
    Agg-->>API: risk_score (0-100), risk_level, advisory decision (allow/review/flag)
    API->>DB: Store Transaction + RiskAssessment (+ Alert if review/flag)
    API->>Audit: Append hash-chained audit record
    API-->>Analyst: 201 Created (Reproducible Risk Assessment JSON)
```

---

## 3. Tenant Isolation & Security Boundaries
1. **Authentication Boundary:** Stateless signed JWTs carry `sub` (user ID), `role`, `merchant_id`, and `jti`. Logout writes `jti` to `revoked_tokens` so revoked tokens fail verification immediately.
2. **Tenant Boundary:** Non-admin users (`analyst`, `viewer`) have a non-null `merchant_id`. Every query on transactions, alerts, cases, analytics, audit logs, and merchant details injects `merchant_id == current_user.merchant_id` and rejects cross-merchant requests with `403 Forbidden`.
3. **AI Untrusted Data Boundary:** Transaction fields and analyst notes are sanitized, stripped of control tokens, placed strictly inside JSON payloads, never allowed to override risk scores, and validated against a strict output schema before display.
4. **Model Governance Boundary:** Offline training writes immutable versioned directories under `backend/ml/artifacts/<version>/`. API startup loads an explicitly configured `ACTIVE_MODEL_VERSION`; no runtime endpoint automatically promotes or overwrites models.
