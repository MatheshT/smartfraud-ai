import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Briefcase, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { TransactionDetail } from "../types/api";
import { DecisionBadge, RiskLevelBadge, SyntheticBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { DataTableContainer } from "../components/ui/Table";
import { useToast } from "../components/ui/Toast";
import { ErrorBanner, LoadingState, SuccessBanner } from "../components/StateViews";
import { AiExplanationPanel } from "../components/AiExplanationPanel";

export const TransactionDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [tx, setTx] = useState<TransactionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creatingCase, setCreatingCase] = useState(false);
  const [caseMsg, setCaseMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await api.getTransactionDetail(id);
      setTx(detail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load transaction detail.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleOpenCase = async () => {
    if (!tx) return;
    setCreatingCase(true);
    setError(null);
    try {
      const created = await api.createCase({
        transaction_id: tx.id,
        alert_id: tx.alert_id,
        title: `Investigate ${tx.external_tx_id} (${tx.assessment.risk_level.toUpperCase()} ${tx.assessment.risk_score}/100)`,
        priority: tx.assessment.risk_level === "critical" ? "critical" : "high",
        initial_note: `Opened from Transaction Detail. Model ${tx.assessment.model_version}, anomaly=${tx.assessment.anomaly_score}, fraud_prob=${tx.assessment.fraud_probability}.`,
      });
      const msg = `Created case ${created.id}. Redirecting to Cases...`;
      setCaseMsg(msg);
      pushToast("success", msg);
      setTimeout(() => navigate("/cases"), 700);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to open case.");
    } finally {
      setCreatingCase(false);
    }
  };

  if (loading) return <LoadingState label="Loading transaction risk evidence..." />;
  if (error && !tx) return <ErrorBanner message={error} onRetry={load} />;
  if (!tx) return null;

  const { assessment } = tx;
  const maxContrib = Math.max(
    0.05,
    ...assessment.feature_contributions.map((c) => Math.abs(c.contribution))
  );

  const telemetryRows = [
    {
      signal: "Amount vs. 30-Day Avg",
      observed: `${tx.currency} ${tx.amount.toLocaleString()}`,
      reference: `${tx.currency} ${tx.avg_amount_30d.toLocaleString()} avg`,
      elevated: tx.amount > Math.max(1, tx.avg_amount_30d) * 3,
    },
    {
      signal: "Device Trust Score",
      observed: `${tx.device_trust_score.toFixed(2)} (${tx.device_is_new ? "New Device" : "Known"})`,
      reference: ">= 0.50 (Known device)",
      elevated: tx.device_trust_score < 0.4 || tx.device_is_new,
    },
    {
      signal: "IP Risk Score",
      observed: tx.ip_risk_score.toFixed(2),
      reference: "< 0.45 (Low risk)",
      elevated: tx.ip_risk_score >= 0.65,
    },
    {
      signal: "Geo Travel Velocity",
      observed: `${tx.geo_velocity_kmh} km/h`,
      reference: "< 250 km/h",
      elevated: tx.geo_velocity_kmh >= 500,
    },
    {
      signal: "Transaction Velocity (1h / 24h)",
      observed: `${tx.tx_count_1h} / ${tx.tx_count_24h} tx (${tx.failed_attempts_1h} failed)`,
      reference: "<= 3 tx / hr",
      elevated: tx.tx_count_1h >= 4 || tx.failed_attempts_1h >= 2,
    },
    {
      signal: "Account Age & Method",
      observed: `${tx.account_age_days} days • ${tx.payment_method_category}`,
      reference: ">= 30 days history",
      elevated: tx.account_age_days < 14,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/transactions"
            className="p-2.5 rounded-[8px] border border-[#94A3B8] bg-white text-[#0F172A] hover:bg-[#F1F5F9] transition-colors shadow-sm"
            aria-label="Back to transactions"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold font-mono text-[#0F172A]">
                {tx.external_tx_id}
              </h1>
              <SyntheticBadge isSynthetic={tx.is_synthetic} />
            </div>
            <p className="text-sm text-[#334155] mt-0.5">
              Merchant: <span className="font-mono text-[#0F172A] font-bold">{tx.merchant_id}</span> •{" "}
              {new Date(tx.event_timestamp).toLocaleString()}
            </p>
          </div>
        </div>

        {user?.role !== "viewer" && (
          <Button
            size="lg"
            loading={creatingCase}
            onClick={handleOpenCase}
            leftIcon={<Briefcase className="w-4 h-4" />}
          >
            Open Investigation Case
          </Button>
        )}
      </div>

      {error && <ErrorBanner message={error} />}
      {caseMsg && <SuccessBanner message={caseMsg} />}

      {/* 4 Crisp White Score Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 sf-tabular">
        <Card
          accent={
            assessment.decision === "flag"
              ? "danger"
              : assessment.decision === "review"
                ? "warning"
                : "success"
          }
        >
          <div className="text-sm font-bold text-[#334155]">Combined Risk Score</div>
          <div className="flex items-baseline gap-1.5 mt-2">
            <span className="text-3xl font-extrabold font-heading text-[#0F172A]">
              {assessment.risk_score}
            </span>
            <span className="text-sm font-bold text-[#334155]">/ 100</span>
          </div>
          <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden mt-2">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.min(100, assessment.risk_score)}%`,
                backgroundColor:
                  assessment.decision === "flag"
                    ? "#DC2626"
                    : assessment.decision === "review"
                      ? "#D97706"
                      : "#16A34A",
              }}
            />
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <RiskLevelBadge level={assessment.risk_level} />
            <DecisionBadge decision={assessment.decision} />
          </div>
        </Card>

        <Card accent="brand">
          <div className="text-sm font-bold text-[#334155]">Supervised Fraud Probability</div>
          <div className="text-3xl font-extrabold font-heading text-[#1E3A8A] mt-2">
            {(assessment.fraud_probability * 100).toFixed(1)}%
          </div>
          <p className="text-xs text-[#334155] mt-1.5">
            Calibrated probability from labeled patterns ({assessment.model_version})
          </p>
        </Card>

        <Card accent="warning">
          <div className="text-sm font-bold text-[#334155]">Unsupervised Anomaly Score</div>
          <div className="text-3xl font-extrabold font-heading text-[#0F172A] mt-2">
            {assessment.anomaly_score.toFixed(3)}
          </div>
          <p className="text-xs text-[#334155] mt-1.5">
            IsolationForest statistical rarity (0–1), NOT fraud probability
          </p>
        </Card>

        <Card>
          <div className="text-sm font-bold text-[#334155]">Deterministic Rule Score</div>
          <div className="text-3xl font-extrabold font-heading text-[#0F172A] mt-2">
            {assessment.rule_score}{" "}
            <span className="text-sm font-bold text-[#334155]">/ 100</span>
          </div>
          <p className="text-xs text-[#334155] mt-1.5">
            {assessment.rule_matches.length} rule(s) matched • {assessment.scoring_latency_ms} ms
          </p>
        </Card>
      </div>

      {/* Forensic Metadata Context Strip */}
      <Card className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs sf-tabular">
        <div>
          <div className="text-[#334155] font-semibold">Device Fingerprint</div>
          <div className="font-mono font-bold text-[#0F172A] truncate mt-0.5" title={tx.device_id_hash}>
            {tx.device_id_hash}
          </div>
        </div>
        <div>
          <div className="text-[#334155] font-semibold">Channel / Category</div>
          <div className="font-mono font-bold text-[#0F172A] uppercase mt-0.5">
            {tx.payment_method_category} • {tx.merchant_category}
          </div>
        </div>
        <div>
          <div className="text-[#334155] font-semibold">Cross-Border</div>
          <div className="font-bold text-[#0F172A] mt-0.5">
            {tx.is_international ? "Yes (International)" : "No (Domestic)"}
          </div>
        </div>
        <div>
          <div className="text-[#334155] font-semibold">24h Volume Sum</div>
          <div className="font-mono font-bold text-[#0F172A] mt-0.5">
            {tx.currency} {tx.amount_sum_24h.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-[#334155] font-semibold">Sanitized Payload Note</div>
          <div className="text-[#1E293B] leading-snug break-words mt-0.5" title={tx.sanitized_note || "None"}>
            {tx.sanitized_note || "None provided"}
          </div>
        </div>
      </Card>

      {/* Advisory Notice */}
      <div className="flex items-center gap-2.5 px-4 py-3 rounded-[10px] bg-[#E8EFFF] border border-[#93C5FD] text-sm font-medium text-[#0F172A]">
        <ShieldCheck className="w-5 h-5 text-[#1E3A8A] shrink-0" />
        <span>{assessment.advisory_notice}</span>
      </div>

      {/* Easy-to-Read Telemetry Signals Table */}
      <DataTableContainer>
        <div className="px-5 py-4 border-b border-[#CBD5E1] bg-[#F8FAFC]">
          <h2 className="sf-card-title text-[#0F172A]">Telemetry Signal Breakdown Table</h2>
          <p className="text-sm text-[#334155]">
            Side-by-side comparison between this transaction and normal baseline thresholds
          </p>
        </div>
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A]">
              <th className="py-3 px-5 font-bold">Signal Feature</th>
              <th className="py-3 px-5 font-bold">Observed Value</th>
              <th className="py-3 px-5 font-bold">Normal Baseline</th>
              <th className="py-3 px-5 font-bold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#CBD5E1]">
            {telemetryRows.map((row) => (
              <tr key={row.signal} className="hover:bg-[#F8FAFC]">
                <td className="py-3.5 px-5 font-bold text-[#0F172A]">{row.signal}</td>
                <td className="py-3.5 px-5 font-mono font-semibold text-[#0F172A]">{row.observed}</td>
                <td className="py-3.5 px-5 font-mono text-[#334155]">{row.reference}</td>
                <td className="py-3.5 px-5">
                  <span
                    className={`inline-flex items-center px-3 py-0.5 rounded-full text-xs font-bold border ${
                      row.elevated
                        ? "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]"
                        : "bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]"
                    }`}
                  >
                    {row.elevated ? "Elevated Risk" : "Normal"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableContainer>

      {/* Rule Matches + Feature Contributions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-4">
          <div>
            <h2 className="sf-card-title text-[#0F172A]">Deterministic Rule Evidence</h2>
            <p className="text-sm text-[#334155]">Explicit policy conditions triggered by this event</p>
          </div>

          {assessment.rule_matches.length === 0 ? (
            <p className="text-sm text-[#334155] py-4">No deterministic risk rules triggered.</p>
          ) : (
            <div className="space-y-2.5">
              {assessment.rule_matches.map((rm) => (
                <div
                  key={rm.rule_id}
                  className="p-4 rounded-[10px] border border-[#CBD5E1] bg-[#F8FAFC]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#0F172A]">{rm.rule_name}</span>
                    <div className="flex items-center gap-2">
                      <RiskLevelBadge level={rm.severity} />
                      <span className="text-xs font-mono font-bold text-[#991B1B]">
                        +{rm.points} pts
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-[#1E293B] mt-1">{rm.reason}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="sf-card-title text-[#0F172A]">ML Local Feature Contributions</h2>
          <p className="text-sm text-[#334155] mb-5">
            Probability delta relative to training-set median baseline
          </p>
          <div className="space-y-4">
            {assessment.feature_contributions.map((fc) => {
              const pct = Math.min(100, (Math.abs(fc.contribution) / maxContrib) * 100);
              const isPos = fc.contribution > 0;
              return (
                <div key={fc.feature} className="space-y-1.5 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#0F172A]">
                      {fc.label}{" "}
                      <span className="text-xs font-mono text-[#334155]">({fc.value})</span>
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        isPos
                          ? "text-[#991B1B]"
                          : fc.contribution < 0
                            ? "text-[#14532D]"
                            : "text-[#334155]"
                      }`}
                    >
                      {isPos ? "+" : ""}
                      {(fc.contribution * 100).toFixed(2)}%
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        isPos ? "bg-[#DC2626]" : "bg-[#16A34A]"
                      }`}
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* AI Explanation Assistant */}
      <AiExplanationPanel transactionId={tx.id} canGenerate={user?.role !== "viewer"} />
    </div>
  );
};
