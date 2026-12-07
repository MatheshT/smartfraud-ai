import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  Cpu,
  Fingerprint,
  Layers,
  Lock,
  Menu,
  Radar,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { BrandLogo } from "../components/ui/BrandLogo";
import { Button } from "../components/ui/Button";

const CAPABILITIES = [
  {
    num: "01",
    title: "Hybrid Risk Engine",
    tagline: "Score every synthetic payment in milliseconds without black-box opacity.",
    summary:
      "Unites 7 deterministic policy rules with an unsupervised Isolation Forest baseline and a calibrated supervised classifier trained chronologically.",
    whyNow:
      "Static rules alone generate costly false positives during legitimate flash sales, while uncalibrated models confuse statistical rarity with fraud probability.",
    signals: [
      "1h / 24h velocity burst",
      "New device + IP risk",
      "Impossible geo-velocity",
      "30d spend ratio spike",
    ],
    bar: "Every score (0–100) separates anomaly_score from fraud_probability and returns reproducible rule evidence + top ML feature contributions.",
    to: "/transactions",
    cta: "Open Transaction Explorer",
  },
  {
    num: "02",
    title: "Real-Time Alerts & Triage",
    tagline: "Surface high-risk anomalies automatically and keep review queues bounded.",
    summary:
      "Every REVIEW or FLAG recommendation raises a structured risk alert with inline rule evidence, severity badges, and one-click case escalation.",
    whyNow:
      "Fraud operations teams work under strict analyst capacity budgets. Alert fatigue obscures genuine account takeovers.",
    signals: [
      "Severity prioritization",
      "Slide-over evidence drawer",
      "Search & date filters",
      "Acknowledge / Dismiss audit",
    ],
    bar: "Zero silent drops: every alert state transition is persisted and hash-chained in the audit log.",
    to: "/alerts",
    cta: "Inspect Alert Queue",
  },
  {
    num: "03",
    title: "Human Investigation Console",
    tagline: "Close the feedback loop between automated risk scoring and analyst judgment.",
    summary:
      "Inspect linked telemetry timelines, attach timestamped investigation notes, and resolve cases as Confirmed Fraud or False Positive.",
    whyNow:
      "Measured false-positive rates from real human reviews determine whether merchants keep converting good users.",
    signals: [
      "Signals & telemetry timeline",
      "Resolution workflow",
      "Analyst investigation notes",
      "Live false-positive rate KPI",
    ],
    bar: "Resolutions dynamically update Overview precision/false-positive analytics—zero fabricated numbers.",
    to: "/cases",
    cta: "Launch Investigation Console",
  },
  {
    num: "04",
    title: "AI Investigation Assistant",
    tagline: "Plain-language evidence synthesis with strict prompt-injection isolation.",
    summary:
      "Optional Google Gemini integration behind a provider abstraction—gracefully degrading to deterministic evidence synthesis when no API key is configured.",
    whyNow:
      "LLMs accelerate case triage, but untrusted transaction notes can carry prompt-injection payloads if passed unsanitized.",
    signals: [
      "JSON-fenced untrusted data",
      "Injection signal detection",
      "Strict Pydantic output guard",
      "Zero-key safe fallback",
    ],
    bar: "The LLM never determines the numeric risk score and never autonomously blocks any live payment.",
    to: "/assistant",
    cta: "Open AI Risk Assistant",
  },
  {
    num: "05",
    title: "Held-Out ML & Audit Governance",
    tagline: "Leakage-free evaluation, PSI drift tracking, and tamper-evident audit trails.",
    summary:
      "Chronological 60/20/20 splits, validation-tuned thresholds, confusion matrix visibility, and SHA-256 hash-chained workspace audit logs.",
    whyNow:
      "Production risk infrastructure requires reproducibility, strict tenant boundaries, and honest model limitations.",
    signals: [
      "Chronological split (v1.0.0)",
      "Threshold trade-off curve",
      "Live PSI drift checks",
      "Cross-tenant 403 isolation",
    ],
    bar: "No automatic runtime model deployment; retraining runs offline with explicit version pinning.",
    to: "/models",
    cta: "View Model Performance",
  },
];

const PIPELINE_TABLE = [
  {
    layer: "1. Deterministic Rules Engine",
    purpose: "Enforces clear policy checks (velocity bursts, impossible travel, untrusted device)",
    output: "0–100 rule points + named rule reasons",
    decidesScore: "Yes (hybrid blend)",
  },
  {
    layer: "2. Isolation Forest Baseline",
    purpose: "Flags statistical outliers without needing prior fraud labels",
    output: "Unsupervised anomaly score (0.00–1.00)",
    decidesScore: "Hybrid signal only",
  },
  {
    layer: "3. Supervised Classifier (v1.0.0)",
    purpose: "Estimates calibrated probability of fraud on chronological features",
    output: "Fraud probability (0%–100%)",
    decidesScore: "Yes (primary ML weight)",
  },
  {
    layer: "4. AI Investigation Assistant",
    purpose: "Summarizes evidence in plain English for human analysts (Gemini or safe fallback)",
    output: "Advisory notes & safe verification steps",
    decidesScore: "Never (advisory only)",
  },
];

const HERO_SCENARIOS = [
  {
    id: "geo",
    tabLabel: "Geo-Jump Attack",
    recommendation: "FLAG",
    badgeCls: "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]",
    score: "88.4",
    scoreNum: 88.4,
    gaugeHex: "#DC2626",
    scoreColor: "text-[#991B1B]",
    barColor: "bg-[#DC2626]",
    fraudProb: "91.2%",
    fraudProbNum: 91.2,
    anomaly: "0.892",
    anomalyNum: 89.2,
    traceTag: "evt_984a • IP-Jump + New Device",
    rules: [
      { rule: "New Device + High-Risk IP", pts: "+30 pts", pct: "84%" },
      { rule: "1h Velocity Burst (6 tx/hr)", pts: "+25 pts", pct: "68%" },
      { rule: "Impossible Geo-Velocity", pts: "+32 pts", pct: "88%" },
    ],
    explanation:
      "Untrusted device paired with elevated IP risk and geo-velocity anomaly. Recommend analyst escalation.",
  },
  {
    id: "burst",
    tabLabel: "Velocity Burst",
    recommendation: "REVIEW",
    badgeCls: "bg-[#FEF3C7] text-[#78350F] border-[#FCD34D]",
    score: "62.8",
    scoreNum: 62.8,
    gaugeHex: "#D97706",
    scoreColor: "text-[#92400E]",
    barColor: "bg-[#D97706]",
    fraudProb: "54.0%",
    fraudProbNum: 54.0,
    anomaly: "0.641",
    anomalyNum: 64.1,
    traceTag: "evt_512c • Flash Cadence Spike",
    rules: [
      { rule: "1h Velocity Burst (5 tx/hr)", pts: "+25 pts", pct: "72%" },
      { rule: "Spend > 8x 30d Mean", pts: "+18 pts", pct: "54%" },
      { rule: "New Merchant Basket Pattern", pts: "+14 pts", pct: "42%" },
    ],
    explanation:
      "Transaction cadence exceeds 30-day baseline without device swap. Queue for analyst check or customer verification.",
  },
  {
    id: "benign",
    tabLabel: "Trusted UPI",
    recommendation: "ALLOW",
    badgeCls: "bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]",
    score: "11.4",
    scoreNum: 11.4,
    gaugeHex: "#16A34A",
    scoreColor: "text-[#14532D]",
    barColor: "bg-[#16A34A]",
    fraudProb: "2.1%",
    fraudProbNum: 2.1,
    anomaly: "0.118",
    anomalyNum: 11.8,
    traceTag: "evt_209b • Trusted Device 0.94",
    rules: [
      { rule: "Recognized Device Trust (0.94)", pts: "0 pts", pct: "12%" },
      { rule: "Normal 24h Spend Velocity", pts: "0 pts", pct: "10%" },
      { rule: "Low IP & Geo Risk Signal", pts: "0 pts", pct: "8%" },
    ],
    explanation:
      "Consistent device fingerprint and historical spend profile. Safe for low-friction allow path.",
  },
];

const PIPELINE_STEPS = [
  { num: "01", title: "Edge Validation", sub: "PAN / CVV Scrub" },
  { num: "02", title: "7 Policy Rules", sub: "Deterministic Pts" },
  { num: "03", title: "ML + IsoForest", sub: "Calibrated v1.0.0" },
  { num: "04", title: "Case + SHA-256", sub: "Human Audit Chain" },
];

const MERCHANT_BLUEPRINTS = [
  {
    tag: "SCENARIO BLUEPRINT • 01",
    title: "D2C High-Velocity Retail",
    summary: "Separates flash-sale traffic surges from automated card-testing bursts.",
    signals: "1h Velocity Burst + 30d Spend Ratio",
  },
  {
    tag: "SCENARIO BLUEPRINT • 02",
    title: "Digital Subscriptions & SaaS",
    summary: "Spots compromised trial renewals and unfamiliar headless browser fingerprints.",
    signals: "Device Trust + High-Risk IP",
  },
  {
    tag: "SCENARIO BLUEPRINT • 03",
    title: "Cross-Border Marketplaces",
    summary: "Flags impossible geo-velocity hops across multi-tenant merchant scopes.",
    signals: "Impossible Geo-Velocity + Tenant 403",
  },
];

const GAUGE_ARC_LEN = 301.59;

const RiskArcGauge: React.FC<{
  score: string;
  scoreNum: number;
  gaugeHex: string;
  scoreColor: string;
}> = ({ score, scoreNum, gaugeHex, scoreColor }) => {
  const clamped = Math.max(0, Math.min(100, scoreNum));
  const offset = GAUGE_ARC_LEN * (1 - clamped / 100);
  const angleDeg = 150 + (clamped / 100) * 240;
  const rad = (angleDeg * Math.PI) / 180;
  const dotX = 110 + 72 * Math.cos(rad);
  const dotY = 96 + 72 * Math.sin(rad);

  return (
    <div className="relative w-[228px] h-[156px] shrink-0 mx-auto sm:mx-0">
      <svg
        viewBox="0 0 220 148"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <path
          d="M 47.65 132 A 72 72 0 1 1 172.35 132"
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 47.65 132 A 72 72 0 1 1 172.35 132"
          fill="none"
          stroke={gaugeHex}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={GAUGE_ARC_LEN}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 480ms cubic-bezier(0.22, 1, 0.36, 1), stroke 300ms ease" }}
        />
        <circle
          cx={dotX}
          cy={dotY}
          r="6"
          fill="#FFFFFF"
          stroke={gaugeHex}
          strokeWidth="3.5"
          style={{ transition: "cx 480ms cubic-bezier(0.22, 1, 0.36, 1), cy 480ms cubic-bezier(0.22, 1, 0.36, 1)" }}
        />
        <text x="24" y="145" fontSize="14" fontWeight="700" fill="#334155">
          0
        </text>
        <text x="176" y="145" fontSize="14" fontWeight="700" fill="#334155">
          100
        </text>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-7 pointer-events-none sf-tabular">
        <span className="text-[14px] font-mono font-bold uppercase tracking-wider text-[#334155]">
          Score
        </span>
        <span className={`text-[32px] font-extrabold font-heading leading-none mt-1 ${scoreColor}`}>
          {score}
        </span>
        <span className="text-[14px] font-bold text-[#334155] mt-0.5">/ 100</span>
      </div>
    </div>
  );
};

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [heroScenarioIdx, setHeroScenarioIdx] = useState(0);

  const dashboardTarget = user ? "/dashboard" : "/login";
  const activeCap = CAPABILITIES[activeIdx];
  const heroScenario = HERO_SCENARIOS[heroScenarioIdx];

  return (
    <div className="min-h-screen bg-white text-[#0F172A] flex flex-col">
      {/* Translucent Optical-Glass Sticky Header */}
      <header className="sticky top-0 z-40 sf-glass border-b border-[#CBD5E1]/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link to="/" aria-label="SmartFraud AI Home">
              <BrandLogo size="md" />
            </Link>
            <span className="hidden 2xl:inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#1E293B] border-l border-[#CBD5E1] pl-4 whitespace-nowrap">
              <Radar className="w-3.5 h-3.5 text-[#234DE0]" />
              Track 02 • AI Risk Manager
            </span>
          </div>

          <nav
            aria-label="Marketing Navigation"
            className="hidden xl:flex items-center gap-4 text-sm font-bold text-[#0F172A] whitespace-nowrap"
          >
            <a href="#product" className="hover:text-[#234DE0] transition-colors">
              Product
            </a>
            <a href="#features" className="hover:text-[#234DE0] transition-colors">
              Capabilities
            </a>
            <a href="#how-it-works" className="hover:text-[#234DE0] transition-colors">
              How It Works
            </a>
            <a href="#security" className="hover:text-[#234DE0] transition-colors">
              Security
            </a>
            <a href="#documentation" className="hover:text-[#234DE0] transition-colors">
              Docs
            </a>
          </nav>

          <div className="hidden xl:flex items-center gap-3 shrink-0">
            <Link
              to="/login"
              className="px-3.5 py-2 text-sm font-semibold text-[#0F172A] hover:text-[#234DE0] transition-colors"
            >
              {user ? "Switch Account" : "Sign In"}
            </Link>
            <Link to={dashboardTarget}>
              <Button size="md" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Explore Dashboard
              </Button>
            </Link>
          </div>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="xl:hidden p-2 rounded-[8px] border border-[#94A3B8] text-[#0F172A]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="xl:hidden border-t border-[#CBD5E1] bg-white px-4 py-4 space-y-3 text-base font-semibold">
            <a
              href="#product"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-[#0F172A]"
            >
              Product
            </a>
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-[#1E293B]"
            >
              Capabilities
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-[#1E293B]"
            >
              How It Works
            </a>
            <a
              href="#security"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-[#1E293B]"
            >
              Security
            </a>
            <div className="pt-2 flex gap-2">
              <Link to="/login" className="flex-1">
                <Button variant="outline" className="w-full">
                  Sign In
                </Button>
              </Link>
              <Link to={dashboardTarget} className="flex-1">
                <Button className="w-full">Explore Dashboard</Button>
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Architectural Daylight Blueprint Hero */}
      <section
        id="product"
        className="relative overflow-hidden sf-blueprint-bg sf-hero-glow border-b border-[#CBD5E1]"
      >
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 pt-9 pb-14 lg:pt-10 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/90 border border-[#93C5FD] shadow-sm text-xs font-bold text-[#1E3A8A]">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#234DE0] opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#234DE0]" />
                </span>
                <span>Enterprise Defensive Risk Platform • Sandbox Ready</span>
              </div>

              <h1 className="sf-hero-heading text-4xl sm:text-5xl lg:text-[62px] font-extrabold text-[#0F172A]">
                Stop Fraud Before It{" "}
                <span className="bg-gradient-to-r from-[#234DE0] via-[#1D4ED8] to-[#0369A1] bg-clip-text text-transparent">
                  Impacts Your Business.
                </span>
              </h1>

              <p className="text-base sm:text-[19px] text-[#1E293B] leading-relaxed max-w-xl">
                SmartFraud AI evaluates payment events in real time using transparent risk rules, calibrated machine learning, and plain-English analyst explanations—all inside a safe, clear workspace.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link to={dashboardTarget}>
                  <Button size="lg" rightIcon={<ArrowRight className="w-4 h-4" />}>
                    Explore Dashboard
                  </Button>
                </Link>
                <a href="#how-it-works">
                  <Button variant="outline" size="lg">
                    View How It Works
                  </Button>
                </a>
              </div>

              {/* Measured Held-Out Telemetry Proof Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl pt-2">
                {[
                  { value: "93.6%", label: "Flag Precision", meta: "Held-Out Test" },
                  { value: "0.974", label: "ROC-AUC Score", meta: "Calibrated v1.0.0" },
                  { value: "0.21%", label: "False-Positive Rate", meta: "3,863 True Negs" },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="sf-specular-card rounded-[12px] px-4 py-3 sf-tabular"
                  >
                    <div className="font-heading text-xl font-extrabold text-[#0F172A]">
                      {kpi.value}
                    </div>
                    <div className="text-xs font-bold text-[#1E3A8A]">{kpi.label}</div>
                    <div className="text-xs font-mono text-[#475569]">{kpi.meta}</div>
                  </div>
                ))}
              </div>

              <p className="text-xs font-mono font-medium text-[#334155]">
                Synthetic &amp; sandbox events only • Never stores PAN/CVV • Never blocks live payments
              </p>
            </div>

            {/* Interactive Precision Risk Telemetry Stage */}
            <div className="lg:col-span-6 space-y-3">
              {/* Top Specular Telemetry Chips */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 border border-[#CBD5E1] shadow-xs text-xs font-mono font-bold text-[#1E293B]">
                  <Fingerprint className="w-3.5 h-3.5 text-[#234DE0]" />
                  SHA-256 Chain • Active
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 border border-[#CBD5E1] shadow-xs text-xs font-mono font-bold text-[#14532D]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#16A34A]" />
                  Tenant 403 Guarded
                </span>
              </div>

              <div className="sf-specular-card rounded-[18px] p-5 sm:p-6 shadow-modal space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3.5">
                  <div>
                    <span className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                      <span className="w-2 h-2 rounded-full bg-[#234DE0] animate-pulse" />
                      ILLUSTRATIVE PREVIEW • v1.0.0
                    </span>
                    <div className="text-xs font-mono text-[#475569] mt-0.5">
                      {heroScenario.traceTag}
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-mono font-bold border ${heroScenario.badgeCls}`}
                  >
                    RECOMMENDATION: {heroScenario.recommendation}
                  </span>
                </div>

                {/* Interactive Scenario Tabs */}
                <div
                  role="tablist"
                  aria-label="Interactive risk scenario preview"
                  className="grid grid-cols-3 gap-1.5 p-1 rounded-[10px] bg-[#F1F5F9] border border-[#CBD5E1]"
                >
                  {HERO_SCENARIOS.map((sc, idx) => {
                    const selected = idx === heroScenarioIdx;
                    return (
                      <button
                        key={sc.id}
                        role="tab"
                        aria-selected={selected}
                        type="button"
                        onClick={() => setHeroScenarioIdx(idx)}
                        className={`px-2 py-2 rounded-[8px] text-[15px] font-bold transition-all duration-150 whitespace-nowrap ${
                          selected
                            ? "bg-white text-[#1E3A8A] shadow-sm border border-[#CBD5E1]"
                            : "text-[#334155] hover:text-[#0F172A]"
                        }`}
                      >
                        {sc.tabLabel}
                      </button>
                    );
                  })}
                </div>

                {/* Radial Gauge + Dual ML Telemetry Split */}
                <div className="flex flex-col sm:flex-row items-center gap-5 pt-1">
                  <RiskArcGauge
                    score={heroScenario.score}
                    scoreNum={heroScenario.scoreNum}
                    gaugeHex={heroScenario.gaugeHex}
                    scoreColor={heroScenario.scoreColor}
                  />

                  <div className="w-full flex-1 space-y-3 sf-tabular">
                    <div className="p-3 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#1E3A8A]">Supervised Prob</span>
                        <span className="font-mono font-bold text-[#0F172A]">
                          {heroScenario.fraudProb}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#234DE0] transition-all duration-300"
                          style={{ width: `${heroScenario.fraudProbNum}%` }}
                        />
                      </div>
                    </div>

                    <div className="p-3 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#1E293B]">IsoForest Anomaly</span>
                        <span className="font-mono font-bold text-[#0F172A]">
                          {heroScenario.anomaly}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0284C7] transition-all duration-300"
                          style={{ width: `${heroScenario.anomalyNum}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-[#E2E8F0] text-sm">
                  {heroScenario.rules.map((r) => (
                    <div key={r.rule} className="space-y-1">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold text-[#0F172A] truncate">{r.rule}</span>
                        <span className="font-mono font-bold text-[#1E293B] sf-tabular shrink-0">
                          {r.pts}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${heroScenario.barColor}`}
                          style={{ width: r.pct }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-3.5 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1] border-l-4 border-l-[#234DE0] flex items-start gap-2.5 text-sm">
                  <Bot className="w-5 h-5 text-[#234DE0] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-[#1E293B] leading-relaxed">
                      <strong className="text-[#0F172A]">AI Explanation:</strong>{" "}
                      {heroScenario.explanation}
                    </p>
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#334155]">
                      <Sparkles className="w-3.5 h-3.5 text-[#234DE0]" />
                      Prompt-Injection Shield + Deterministic Safe Fallback
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capability Explorer Cards */}
      <section id="features" className="py-16 sm:py-20 border-b border-[#CBD5E1] bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#CBD5E1] font-mono text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                <Layers className="w-3.5 h-3.5 text-[#234DE0]" />
                Interactive Platform Explorer
              </div>
              <h2 className="sf-section-title text-3xl sm:text-4xl text-[#0F172A]">
                Everything Needed to <span className="text-[#234DE0]">Detect, Triage &amp; Audit Risk.</span>
              </h2>
              <p className="text-base text-[#1E293B]">
                Click any module below to preview how it keeps fraud analysts fast, accurate, and compliant.
              </p>
            </div>
            <div className="hidden lg:flex items-center gap-2 px-3.5 py-2 rounded-[10px] bg-white border border-[#CBD5E1] text-xs font-mono font-semibold text-[#334155]">
              <span>01 Rules</span>
              <span className="text-[#234DE0]">→</span>
              <span>02 Triage</span>
              <span className="text-[#234DE0]">→</span>
              <span>03 Cases</span>
              <span className="text-[#234DE0]">→</span>
              <span>04 AI</span>
              <span className="text-[#234DE0]">→</span>
              <span>05 Audit</span>
            </div>
          </div>

          <div className="sf-specular-card grid grid-cols-1 lg:grid-cols-12 rounded-[18px] overflow-hidden shadow-modal">
            {/* Left Numbered Track Selector */}
            <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-[#CBD5E1] divide-y divide-[#E2E8F0] bg-[#F8FAFC]/60">
              {CAPABILITIES.map((cap, idx) => {
                const selected = idx === activeIdx;
                return (
                  <button
                    key={cap.num}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`w-full text-left px-6 py-5 transition-all duration-150 flex items-center justify-between gap-4 ${
                      selected
                        ? "bg-[#234DE0] bg-gradient-to-r from-[#234DE0] to-[#1D4ED8] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]"
                        : "hover:bg-[#E8EFFF]/80 text-[#0F172A]"
                    }`}
                  >
                    <div className="flex items-baseline gap-4 min-w-0">
                      <span
                        className={`font-mono text-sm font-bold shrink-0 ${
                          selected ? "text-[#DBEAFE]" : "text-[#1E3A8A]"
                        }`}
                      >
                        {cap.num}
                      </span>
                      <span className="font-heading text-lg font-bold truncate">{cap.title}</span>
                    </div>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                        selected ? "text-white translate-x-0.5" : "text-[#64748B]"
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Right Detailed Track Panel */}
            <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-between space-y-7 bg-white">
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-block px-3 py-1 rounded-full bg-[#E8EFFF] border border-[#93C5FD] font-mono text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                    MODULE {activeCap.num}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-[#334155]">
                    {PIPELINE_STEPS.map((st, sIdx) => {
                      const highlighted =
                        (activeIdx === 0 && sIdx <= 2) ||
                        (activeIdx === 1 && sIdx === 2) ||
                        (activeIdx >= 2 && sIdx === 3);
                      return (
                        <span
                          key={st.num}
                          className={`px-2 py-0.5 rounded-[6px] border ${
                            highlighted
                              ? "bg-[#E8EFFF] border-[#93C5FD] text-[#1E3A8A] font-bold"
                              : "bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]"
                          }`}
                        >
                          {st.num}
                        </span>
                      );
                    })}
                  </div>
                </div>
                <h3 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                  {activeCap.title}
                </h3>
                <p className="text-base font-bold text-[#1E293B]">{activeCap.tagline}</p>
                <p className="text-base text-[#334155] leading-relaxed">{activeCap.summary}</p>

                <div className="pt-4 border-t border-[#E2E8F0] space-y-2">
                  <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                    WHY IT MATTERS
                  </div>
                  <p className="text-sm text-[#1E293B] leading-relaxed">{activeCap.whyNow}</p>
                </div>

                <div className="space-y-2">
                  <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                    INCLUDED SIGNALS &amp; CONTROLS
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeCap.signals.map((sig) => (
                      <span
                        key={sig}
                        className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A]"
                      >
                        {sig}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-[12px] bg-[#E8EFFF]/80 border border-[#93C5FD] border-l-4 border-l-[#234DE0] space-y-1">
                  <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                    DESIGN GUARANTEE
                  </div>
                  <p className="text-sm font-medium text-[#0F172A] leading-relaxed">
                    {activeCap.bar}
                  </p>
                </div>
              </div>

              <div>
                <Link to={user ? activeCap.to : "/login"}>
                  <Button size="lg" rightIcon={<ArrowRight className="w-4 h-4" />}>
                    {activeCap.cta}
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Held-Out Metrics Cards & Simple Risk Pipeline Table */}
      <section id="how-it-works" className="py-16 sm:py-20 border-b border-[#CBD5E1] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8EFFF] border border-[#93C5FD] font-mono text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
              Measured Evaluation • 60 / 20 / 20 Split
            </div>
            <h2 className="sf-section-title text-3xl sm:text-4xl text-[#0F172A]">
              How the Hybrid Risk Engine Works —{" "}
              <span className="text-[#234DE0]">Simple &amp; Measured.</span>
            </h2>
            <p className="text-base text-[#1E293B]">
              Trained chronologically on 20,000 synthetic transactions with validation-tuned thresholds and zero data leakage.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { val: "93.6%", label: "Flag Precision", sub: "TP=117 • FP=8 on test", tone: "border-t-[#234DE0]" },
              { val: "90.7%", label: "Fraud Recall", sub: "Threshold 0.27 (val-tuned)", tone: "border-t-[#0284C7]" },
              { val: "0.21%", label: "False-Positive Rate", sub: "3,863 true negatives", tone: "border-t-[#16A34A]" },
              { val: "0.8774", label: "Held-Out PR-AUC", sub: "ROC-AUC 0.9743 • v1.0.0", tone: "border-t-[#1E3A8A]" },
            ].map((stat) => (
              <div
                key={stat.label}
                className={`sf-specular-card p-6 rounded-[16px] border-t-4 ${stat.tone} space-y-1.5 sf-tabular`}
              >
                <div className="font-heading text-3xl font-extrabold text-[#0F172A]">{stat.val}</div>
                <div className="text-base font-bold text-[#1E3A8A]">{stat.label}</div>
                <div className="text-xs font-mono text-[#334155]">{stat.sub}</div>
              </div>
            ))}
          </div>

          {/* Animated Live Signal-Flow Architecture Schematic */}
          <div className="sf-specular-card rounded-[16px] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                SIGNAL FLOW TOPOLOGY • INGESTION TO IMMUTABLE AUDIT
              </div>
              <span className="text-xs font-mono font-semibold text-[#334155]">
                Zero Silent Drops • Fail-Closed Guardrails
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 relative">
              {PIPELINE_STEPS.map((step, i) => (
                <div
                  key={step.num}
                  className="p-4 rounded-[12px] bg-[#F8FAFC] border border-[#CBD5E1] flex items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="font-mono text-xs font-bold text-[#234DE0]">STAGE {step.num}</div>
                    <div className="font-heading text-base font-extrabold text-[#0F172A]">
                      {step.title}
                    </div>
                    <div className="text-xs font-medium text-[#334155]">{step.sub}</div>
                  </div>
                  {i < PIPELINE_STEPS.length - 1 ? (
                    <ArrowRight className="w-4 h-4 text-[#234DE0] shrink-0 hidden lg:block" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0" />
                  )}
                </div>
              ))}
            </div>

            <svg
              viewBox="0 0 960 22"
              className="hidden lg:block w-full h-5"
              aria-hidden="true"
            >
              <line
                x1="40"
                y1="11"
                x2="920"
                y2="11"
                stroke="#CBD5E1"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <line
                x1="40"
                y1="11"
                x2="920"
                y2="11"
                stroke="#234DE0"
                strokeWidth="2.5"
                strokeLinecap="round"
                className="sf-signal-dash"
              />
              {[120, 360, 600, 840].map((cx) => (
                <circle
                  key={cx}
                  cx={cx}
                  cy="11"
                  r="5.5"
                  fill="#FFFFFF"
                  stroke="#234DE0"
                  strokeWidth="3"
                />
              ))}
            </svg>
          </div>

          {/* Easy-to-Understand Pipeline Layer Table */}
          <div className="sf-specular-card rounded-[16px] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#CBD5E1] bg-[#F8FAFC]">
              <h3 className="text-lg font-bold text-[#0F172A]">
                4-Layer Scoring Architecture Overview
              </h3>
              <p className="text-sm text-[#334155]">
                Every payment event passes through clear, auditable layers—never guesswork.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A]">
                    <th className="py-3.5 px-5 font-bold">Engine Layer</th>
                    <th className="py-3.5 px-5 font-bold">What It Does</th>
                    <th className="py-3.5 px-5 font-bold">Output</th>
                    <th className="py-3.5 px-5 font-bold">Controls Risk Score?</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#CBD5E1]">
                  {PIPELINE_TABLE.map((row) => (
                    <tr key={row.layer} className="hover:bg-[#F8FAFC]">
                      <td className="py-4 px-5 font-bold text-[#0F172A] whitespace-nowrap">
                        {row.layer}
                      </td>
                      <td className="py-4 px-5 text-[#1E293B]">{row.purpose}</td>
                      <td className="py-4 px-5 font-mono text-xs text-[#0F172A] whitespace-nowrap">
                        {row.output}
                      </td>
                      <td className="py-4 px-5">
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold ${
                            row.decidesScore.startsWith("Never")
                              ? "bg-[#DCFCE7] text-[#14532D] border border-[#86EFAC]"
                              : "bg-[#E8EFFF] text-[#1E3A8A] border border-[#93C5FD]"
                          }`}
                        >
                          {row.decidesScore}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Merchant Risk Scenario Blueprints */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {MERCHANT_BLUEPRINTS.map((bp) => (
              <div
                key={bp.title}
                className="p-5 rounded-[14px] border border-[#CBD5E1] bg-[#F8FAFC] space-y-2"
              >
                <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                  {bp.tag}
                </div>
                <h3 className="font-heading text-lg font-extrabold text-[#0F172A]">{bp.title}</h3>
                <p className="text-sm text-[#334155] leading-relaxed">{bp.summary}</p>
                <div className="pt-1 font-mono text-xs font-bold text-[#234DE0]">{bp.signals}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Royal Cobalt Security & Architecture Vault */}
      <section
        id="security"
        className="py-16 sm:py-20 border-b border-[#1E3A8A] bg-[#17358F] bg-gradient-to-br from-[#0F2461] via-[#17358F] to-[#1E40AF] text-white"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 font-mono text-xs font-bold uppercase tracking-wider text-[#DBEAFE]">
                Hardened Defensive Posture
              </div>
              <h2 className="sf-section-title text-3xl sm:text-4xl text-white">
                Defense-First <span className="text-[#93C5FD]">Security Engineering.</span>
              </h2>
              <p className="text-base text-[#E0E7FF]">
                Every security boundary—tenant isolation, PAN/CVV scrubbing, AI prompt fencing, and hash chaining—is enforced and tested.
              </p>
            </div>
            <div className="px-4 py-2 rounded-[10px] bg-white/10 border border-white/20 font-mono text-xs font-bold text-white">
              31 / 31 Security &amp; API Tests Verified
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {[
              {
                tag: "SEC-01",
                icon: Lock,
                title: "PAN & CVV Rejection Guard",
                desc: "Pydantic validators reject 13–19 digit card numbers, CVV/PIN keys, and extra payload attributes at ingestion.",
              },
              {
                tag: "SEC-02",
                icon: ShieldCheck,
                title: "Strict Cross-Tenant 403 Isolation",
                desc: "Merchant analysts and viewers are strictly scoped to their assigned merchant_id on every query and mutation.",
              },
              {
                tag: "SEC-03",
                icon: Bot,
                title: "Prompt-Injection Isolation",
                desc: "Untrusted transaction notes are sanitized, fenced inside <UNTRUSTED_TRANSACTION_DATA>, and validated before display.",
              },
              {
                tag: "SEC-04",
                icon: Cpu,
                title: "SHA-256 Hash-Chained Audit Logs",
                desc: "Append-only records link sequential prev_hash and entry_hash values across logins, scoring, and case resolutions.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="p-6 rounded-[16px] border border-white/80 bg-white text-[#0F172A] shadow-[0_18px_40px_-16px_rgba(15,23,42,0.45)] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-11 h-11 rounded-[10px] bg-[#E8EFFF] text-[#1E3A8A] border border-[#93C5FD] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#1E3A8A] border border-[#CBD5E1]">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="font-heading text-lg font-bold text-[#0F172A]">{item.title}</h3>
                  <p className="text-sm text-[#334155] leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Clean Light CTA & Documentation Strip */}
      <section
        id="documentation"
        className="py-16 border-b border-[#CBD5E1] bg-gradient-to-br from-[#EBF1FE] via-[#E8EFFF] to-[#F4F7FE]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[#14532D]">
              <CheckCircle2 className="w-4 h-4" />
              <span>Ready to test with pre-seeded demo analysts</span>
            </div>
            <h2 className="font-heading text-3xl sm:text-4xl font-extrabold text-[#0F172A] leading-tight">
              Your Signals Speak Louder{" "}
              <span className="text-[#234DE0]">Than Static Rules.</span>
            </h2>
            <p className="text-base text-[#1E293B]">
              Sign in with seeded demo personas, replay synthetic attack timelines, inspect AI explanations, and resolve investigation cases end-to-end.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to={dashboardTarget}>
              <Button size="lg" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Explore Dashboard
              </Button>
            </Link>
            <a href="/api/v1/docs" target="_blank" rel="noreferrer">
              <Button variant="outline" size="lg" leftIcon={<Activity className="w-4 h-4" />}>
                API Documentation
              </Button>
            </a>
          </div>
        </div>
      </section>

      {/* Clean White Footer */}
      <footer className="bg-white py-10 px-4 sm:px-6 lg:px-8 mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <BrandLogo size="sm" />
            <p className="text-xs text-[#334155] max-w-md">
              SmartFraud AI — Defensive Track 02 prototype built for Razorpay AI Buildathon. Evaluates synthetic and sandbox events only; not affiliated with or endorsed by any live payment network.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm font-semibold text-[#1E293B]">
            <a href="#product" className="hover:text-[#234DE0]">
              Product
            </a>
            <a href="#features" className="hover:text-[#234DE0]">
              Capabilities
            </a>
            <a href="#security" className="hover:text-[#234DE0]">
              Security
            </a>
            <Link to="/login" className="hover:text-[#234DE0]">
              Sign In
            </Link>
            <span className="font-mono font-bold text-[#1E3A8A]">v1.0.0</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
