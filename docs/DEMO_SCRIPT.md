# SmartFraud AI — 5-Minute Live Demonstration Script

> **Setup Prerequisite:** Start backend (`uvicorn app.main:app --port 8000`) and frontend (`npm run dev` on port `5173`). Open `http://localhost:5173`. Ensure you state clearly upfront that all transactions are **synthetic decision-support events** and no live payments are processed or blocked.

---

### Minute 0:00 – 0:45 | Problem Framing & Safe Architecture
- Show the **Login Page** (`http://localhost:5173/login`) and top **Defensive Decision-Support Sandbox** compliance banner.
- Highlight the four RBAC & tenant personas (`Platform Admin`, `NovaCart Analyst`, `Orbit Analyst`, `NovaCart Viewer`).
- Click **NovaCart Analyst** (`analyst.mer1@smartfraud.ai`) and click **Sign In**.

### Minute 0:45 – 1:45 | Synthetic Replay & Real-Time Hybrid Risk Scoring
- Navigate to **Demo Simulator** (`/demo`) or click **Replay Demo Stream** directly on the **Overview** (`/`) dashboard.
- Watch 6 curated synthetic scenarios execute through the real hybrid risk engine (Deterministic Rules + `IsolationForest` Anomaly Score + Calibrated Supervised Classifier):
  - Routine normal checkout (`allow`)
  - Legitimate high-value travel booking (`allow`/`review`)
  - Velocity probing burst, Account Takeover, Impossible Geo-Velocity, and New-Account Digital Cash-Out (`flag`).
- Point out the `SYNTHETIC` badge on every event.

### Minute 1:45 – 3:00 | Deep Explainability & AI Investigation Assistant
- Open **Transactions Explorer** (`/transactions`), filter by `Decision = flag`, and click **Inspect →** on the Account Takeover transaction.
- On **Transaction Detail**, highlight the deliberate separation between:
  1. **Combined Risk Score (`0–100`) & Advisory Decision** (`FLAG`)
  2. **Supervised Fraud Probability (`%`)** vs. **Unsupervised Anomaly Score (`0–1`, statistical rarity)**
  3. **Deterministic Rule Evidence** (exact triggered rules and points)
  4. **ML Local Feature Contributions** (which telemetry features shifted probability up vs. down)
- In the **AI Investigation Assistant** panel, ask: *"What should I verify with NovaCart before escalating?"* and click **Generate AI Explanation**.
- Point out the provider badge (`deterministic_fallback` when no Gemini key is set, or `gemini`), prompt-injection isolation boundary, and advisory disclaimer.

### Minute 3:00 – 4:00 | Alert Triage, Case Resolution & Live Analytics Feedback
- Click **Open Investigation Case** (or triage via **Risk Alerts** -> `/alerts`).
- In **Cases** (`/cases`), select the case, change status to `Resolved: False Positive` (or `Resolved: Confirmed Fraud`), enter a resolution summary and analyst note, and click **Save Case Update**.
- Return to **Overview** (`/`) and point out that the **Reviewed False-Positive Rate**, **Open Alerts**, and **Charts** update dynamically from persisted DB records—nothing is hardcoded.

### Minute 4:00 – 5:00 | ML Governance, Tenant Isolation & Hash-Chained Audit Trail
- Open **ML & Drift** (`/models`) to show held-out chronological test metrics (`PR-AUC 0.8774`, `ROC-AUC 0.9743`, `FPR 0.21%` at flag threshold `0.27`), threshold tradeoff curve, and live PSI drift monitoring. Emphasize **no automatic model deployment**.
- Open **Audit Trail** (`/audit`) to show the SHA-256 hash-chained log (`VERIFIED`) recording every login, scoring, AI call, and case update.
- (Bonus security proof): Log out, sign in as **Orbit Analyst** (`analyst.mer2@smartfraud.ai`), and show **NovaCart's transactions, alerts, and cases are completely invisible** due to strict merchant tenant isolation.
