import React, { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Cpu, Download, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { MerchantItem, ModelMetricsResponse } from "../types/api";
import { StatusBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardHeader } from "../components/ui/Card";
import { Select } from "../components/ui/Input";
import { DataTableContainer } from "../components/ui/Table";
import { ErrorBanner, LoadingState } from "../components/StateViews";

export const ModelsPage: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<ModelMetricsResponse | null>(null);
  const [merchants, setMerchants] = useState<MerchantItem[]>([]);
  const [selectedMerchant, setSelectedMerchant] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [metricsRes, merchantRes] = await Promise.all([
        api.getModelMetrics(selectedMerchant || undefined),
        user?.role === "admin" ? api.getMerchants().catch(() => []) : Promise.resolve([]),
      ]);
      setData(metricsRes);
      setMerchants(merchantRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load model metrics.");
    } finally {
      setLoading(false);
    }
  }, [selectedMerchant, user?.role]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExportModelCard = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `smartfraud-model-card-${data.active_model_version}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (loading) return <LoadingState label="Loading model evaluation & PSI drift metrics..." />;
  if (error) return <ErrorBanner message={error} onRetry={() => void load()} />;
  if (!data) return null;

  const rep = data.evaluation_report;
  const flagMetrics = rep.held_out_test_metrics.supervised_at_flag_threshold;
  const reviewMetrics = rep.held_out_test_metrics.supervised_at_review_threshold;
  const isoMetrics = rep.held_out_test_metrics.unsupervised_isolation_forest_at_0_65;
  const cm = flagMetrics.confusion_matrix;
  const valComp = Object.entries(rep.models.validation_model_comparison_at_0_5 || {});
  const importances = (rep.global_feature_importances || []).slice(0, 8).map((item) => ({
    ...item,
    importancePct: Number((item.importance * 100).toFixed(2)),
  }));
  const driftShifted = data.drift_monitoring.filter((d) => d.status !== "stable").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3">
        <div className="min-w-0">
          <h1 className="sf-page-title text-[#0F172A]">Model Performance &amp; Governance</h1>
          <p className="text-base text-[#334155] mt-1">
            Held-out chronological evaluation ({rep.splits.test_rows} events) and live Population Stability Index (PSI) drift tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {user?.role === "admin" && merchants.length > 0 && (
            <Select
              aria-label="Scope live drift by merchant"
              value={selectedMerchant}
              onChange={(e) => setSelectedMerchant(e.target.value)}
            >
              <option value="">All Platform Drift</option>
              {merchants.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.id})
                </option>
              ))}
            </Select>
          )}
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#E8EFFF] text-[#1E3A8A] border border-[#93C5FD] text-xs font-mono font-bold">
            <Cpu className="w-4 h-4" />
            Active: {data.active_model_version} ({rep.models.selected_supervised_model})
          </span>
          <Button
            variant="secondary"
            size="md"
            onClick={handleExportModelCard}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Export Model Card
          </Button>
        </div>
      </div>

      {/* Measured Evaluation KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-4 sf-tabular">
        <Card hoverable accent="brand">
          <div className="text-xs font-bold text-[#334155]">PR-AUC (Held-Out Test)</div>
          <div className="text-2xl font-extrabold font-heading text-[#0F172A] mt-1.5">
            {flagMetrics.pr_auc.toFixed(4)}
          </div>
          <div className="text-xs font-mono font-medium text-[#334155] mt-1">
            ROC-AUC: {flagMetrics.roc_auc.toFixed(4)}
          </div>
        </Card>

        <Card hoverable accent="brand">
          <div className="text-xs font-bold text-[#334155]">Precision</div>
          <div className="text-2xl font-extrabold font-heading text-[#1E3A8A] mt-1.5">
            {(flagMetrics.precision * 100).toFixed(2)}%
          </div>
          <div className="text-xs font-mono font-medium text-[#334155] mt-1">
            Flag Thr: {flagMetrics.threshold}
          </div>
        </Card>

        <Card hoverable accent="success">
          <div className="text-xs font-bold text-[#334155]">Recall</div>
          <div className="text-2xl font-extrabold font-heading text-[#0F172A] mt-1.5">
            {(flagMetrics.recall * 100).toFixed(2)}%
          </div>
          <div className="text-xs font-mono font-medium text-[#334155] mt-1">
            Review Thr: {rep.threshold_selection.selected_review_threshold}
          </div>
        </Card>

        <Card hoverable accent="success">
          <div className="text-xs font-bold text-[#334155]">F1 Score</div>
          <div className="text-2xl font-extrabold font-heading text-[#0F172A] mt-1.5">
            {flagMetrics.f1.toFixed(4)}
          </div>
          <div className="text-xs font-mono font-bold text-[#14532D] mt-1">
            FPR: {(flagMetrics.false_positive_rate * 100).toFixed(2)}%
          </div>
        </Card>

        <Card hoverable accent={driftShifted > 0 ? "warning" : "success"}>
          <div className="text-xs font-bold text-[#334155]">IsoForest PR-AUC</div>
          <div className="text-2xl font-extrabold font-heading text-[#0F172A] mt-1.5">
            {isoMetrics.pr_auc.toFixed(4)}
          </div>
          <div className="text-xs font-mono font-medium text-[#334155] mt-1">
            Unsupervised @ {isoMetrics.threshold}
          </div>
        </Card>
      </div>

      {/* Model Governance Policy Guardrails Strip */}
      <div className="bg-white border border-[#CBD5E1] rounded-[14px] shadow-card p-4 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs sf-tabular">
        <div className="p-3 rounded-[10px] bg-[#DCFCE7] border border-[#86EFAC] flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#14532D] shrink-0" />
          <div>
            <div className="font-bold text-[#14532D]">Auto-Deploy Guardrail</div>
            <div className="text-[#14532D] font-mono">
              {rep.governance.auto_deploy_enabled ? "ENABLED" : "DISABLED (Manual Only)"}
            </div>
          </div>
        </div>
        <div className="p-3 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1]">
          <div className="font-bold text-[#334155]">Chronological Split</div>
          <div className="font-mono font-bold text-[#0F172A] mt-0.5">
            {rep.splits.train_rows.toLocaleString()} / {rep.splits.validation_rows.toLocaleString()} /{" "}
            {rep.splits.test_rows.toLocaleString()}
          </div>
        </div>
        <div className="p-3 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1]">
          <div className="font-bold text-[#334155]">Review Operating Point</div>
          <div className="font-mono font-bold text-[#0F172A] mt-0.5">
            P:{(reviewMetrics.precision * 100).toFixed(1)}% / R:{(reviewMetrics.recall * 100).toFixed(1)}% (@ {reviewMetrics.threshold})
          </div>
        </div>
        <div className="p-3 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1]">
          <div className="font-bold text-[#334155]">Live Drift Health</div>
          <div
            className={`font-mono font-bold mt-0.5 ${
              driftShifted > 0 ? "text-[#92400E]" : "text-[#14532D]"
            }`}
          >
            {driftShifted === 0 ? "ALL FEATURES STABLE" : `${driftShifted} FEATURE SHIFT(S)`} (n={data.live_sample_size})
          </div>
        </div>
      </div>

      {/* Threshold Analysis + Confusion Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Threshold Trade-Off Analysis (Held-Out Test)"
            subtitle="Precision, Recall, and False-Positive Rate across probability thresholds"
            className="mb-4"
          />
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={rep.held_out_test_metrics.threshold_tradeoffs}
                margin={{ top: 8, right: 20, bottom: 4, left: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#CBD5E1" />
                <XAxis
                  dataKey="threshold"
                  tick={{ fontSize: 13, fill: "#1E293B", fontFamily: "var(--sf-font-mono)" }}
                />
                <YAxis
                  domain={[0, 1]}
                  tick={{ fontSize: 13, fill: "#1E293B", fontFamily: "var(--sf-font-mono)" }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#94A3B8",
                    borderRadius: "10px",
                    color: "#0F172A",
                    fontFamily: "var(--sf-font-sans)",
                    fontSize: "14px",
                    fontWeight: 600,
                  }}
                />
                <Legend
                  wrapperStyle={{
                    fontSize: "14px",
                    fontFamily: "var(--sf-font-sans)",
                    color: "#0F172A",
                    fontWeight: 600,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="precision"
                  stroke="#234DE0"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="recall"
                  stroke="#15803D"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="false_positive_rate"
                  name="FPR"
                  stroke="#DC2626"
                  strokeWidth={2.5}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="space-y-4">
          <CardHeader
            title="Confusion Matrix"
            subtitle={`Held-out test @ flag threshold ${flagMetrics.threshold}`}
          />
          <div className="grid grid-cols-2 gap-3 text-center pt-2 sf-tabular">
            <div className="p-4 rounded-[12px] bg-[#DCFCE7] border border-[#86EFAC]">
              <div className="text-xs font-bold text-[#14532D]">True Negative (TN)</div>
              <div className="text-2xl font-extrabold font-heading text-[#0F172A] mt-1">{cm.tn}</div>
            </div>
            <div className="p-4 rounded-[12px] bg-[#FEF3C7] border border-[#FCD34D]">
              <div className="text-xs font-bold text-[#78350F]">False Positive (FP)</div>
              <div className="text-2xl font-extrabold font-heading text-[#0F172A] mt-1">{cm.fp}</div>
            </div>
            <div className="p-4 rounded-[12px] bg-[#FEE2E2] border border-[#FCA5A5]">
              <div className="text-xs font-bold text-[#991B1B]">False Negative (FN)</div>
              <div className="text-2xl font-extrabold font-heading text-[#0F172A] mt-1">{cm.fn}</div>
            </div>
            <div className="p-4 rounded-[12px] bg-[#E8EFFF] border border-[#93C5FD]">
              <div className="text-xs font-bold text-[#1E3A8A]">True Positive (TP)</div>
              <div className="text-2xl font-extrabold font-heading text-[#0F172A] mt-1">{cm.tp}</div>
            </div>
          </div>
          <div className="text-xs text-[#334155] pt-1">
            Registered Versions:{" "}
            <span className="font-mono font-bold text-[#0F172A]">
              {data.available_versions.join(", ")}
            </span>
          </div>
        </Card>
      </div>

      {/* Global Feature Importance + Review Threshold Comparison */}
      {importances.length > 0 && (
        <Card>
          <CardHeader
            title="Global Supervised Model Feature Importances"
            subtitle="Permutation importance across held-out chronological evaluation (top behavioral predictors)"
            className="mb-4"
          />
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={importances} layout="vertical" margin={{ left: 10, right: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  tick={{ fontSize: 13, fill: "#1E293B", fontFamily: "var(--sf-font-mono)" }}
                  unit="%"
                />
                <YAxis
                  dataKey="label"
                  type="category"
                  width={290}
                  tick={{ fontSize: 12.5, fill: "#0F172A", fontFamily: "var(--sf-font-sans)" }}
                />
                <Tooltip
                  formatter={(v: number) => [`${v}%`, "Relative Importance"]}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#94A3B8",
                    borderRadius: "10px",
                    color: "#0F172A",
                    fontFamily: "var(--sf-font-sans)",
                    fontSize: "14px",
                    fontWeight: 600,
                  }}
                />
                <Bar dataKey="importancePct" name="Importance %" fill="#234DE0" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      {/* Model Comparison + Live Drift */}
      <div className="grid grid-cols-1 gap-6">
        <DataTableContainer>
          <div className="p-5 border-b border-[#CBD5E1]">
            <h2 className="sf-card-title text-[#0F172A]">
              Validation Model Benchmark (@ 0.50)
            </h2>
            <p className="text-sm text-[#334155]">
              Model selected strictly on validation split PR-AUC before test evaluation
            </p>
          </div>
          <table className="w-full text-left text-sm border-collapse sf-tabular">
            <thead>
              <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[#0F172A]">
                <th className="py-3 px-4 font-bold">Candidate Model</th>
                <th className="py-3 px-4 font-bold">PR-AUC</th>
                <th className="py-3 px-4 font-bold">ROC-AUC</th>
                <th className="py-3 px-4 font-bold">F1</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]">
              {valComp.map(([name, m]) => (
                <tr key={name} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-[#0F172A]">
                    {name}
                    {name === rep.models.selected_supervised_model && (
                      <span className="ml-2 px-2.5 py-0.5 rounded-full text-xs bg-[#E8EFFF] text-[#1E3A8A] border border-[#93C5FD]">
                        SELECTED
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-[#0F172A]">{m.pr_auc.toFixed(4)}</td>
                  <td className="py-3 px-4 font-mono text-[#0F172A]">{m.roc_auc.toFixed(4)}</td>
                  <td className="py-3 px-4 font-mono text-[#0F172A]">{m.f1.toFixed(4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTableContainer>

        <DataTableContainer>
          <div className="p-5 border-b border-[#CBD5E1] flex items-center justify-between">
            <div>
              <h2 className="sf-card-title text-[#0F172A]">Live Feature Drift (PSI)</h2>
              <p className="text-sm text-[#334155]">Training baseline vs. stored sandbox traffic</p>
            </div>
            <span className="text-sm font-mono font-bold text-[#1E3A8A]">
              n = {data.live_sample_size}
            </span>
          </div>
          <table className="w-full text-left text-sm border-collapse sf-tabular">
            <thead>
              <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[#0F172A]">
                <th className="py-3 px-4 font-bold">Feature</th>
                <th className="py-3 px-4 font-bold">PSI</th>
                <th className="py-3 px-4 font-bold">Train Mean</th>
                <th className="py-3 px-4 font-bold">Live Mean</th>
                <th className="py-3 px-4 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]">
              {data.drift_monitoring.map((d) => (
                <tr key={d.feature} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-[#0F172A]">{d.feature}</td>
                  <td className="py-3 px-4 font-mono text-[#0F172A]">{d.psi.toFixed(4)}</td>
                  <td className="py-3 px-4 font-mono text-[#334155]">
                    {d.train_mean.toFixed(2)}
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold text-[#0F172A]">
                    {d.live_mean !== null ? d.live_mean.toFixed(2) : "—"}
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={d.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTableContainer>
      </div>

      {/* Dataset Provenance & Limitations */}
      <Card className="space-y-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-base text-[#0F172A]">
            <ShieldAlert className="w-5 h-5 text-[#92400E]" />
            <h2>Dataset Provenance, Limitations &amp; Retraining Governance</h2>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F1F5F9] border border-[#CBD5E1] font-mono text-xs font-semibold text-[#334155]">
            <Lock className="w-3.5 h-3.5" />
            Offline CLI Only
          </span>
        </div>
        <p className="text-[#1E293B] leading-relaxed">
          <strong className="text-[#0F172A]">Dataset:</strong> {rep.dataset_provenance.dataset_name}{" "}
          ({rep.dataset_provenance.license}) — {rep.dataset_provenance.num_events.toLocaleString()}{" "}
          events, fraud prevalence {(rep.dataset_provenance.fraud_rate * 100).toFixed(2)}%.{" "}
          <strong className="text-[#1E3A8A]">100% synthetic data.</strong>
        </p>
        <p className="text-[#1E293B]">
          <strong className="text-[#0F172A]">Retraining Policy:</strong>{" "}
          {data.retraining_instructions}
        </p>
        <ul className="list-disc pl-5 text-[#334155] space-y-1">
          {rep.governance.limitations.map((lim, i) => (
            <li key={i}>{lim}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
};
