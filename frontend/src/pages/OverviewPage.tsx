import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Briefcase,
  Check,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Eye,
  Gauge,
  Globe,
  Play,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Target,
  Zap,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, ApiError, type ReadinessResponse } from "../lib/api";
import { useAuth } from "../lib/auth";
import type {
  AlertItem,
  AnalyticsOverview,
  MerchantItem,
  ModelMetricsResponse,
  TransactionDetail,
  TransactionSummary,
} from "../types/api";
import { DecisionBadge, RiskLevelBadge, StatusBadge, SyntheticBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card, CardHeader } from "../components/ui/Card";
import { Select } from "../components/ui/Input";
import { Drawer } from "../components/ui/Modal";
import { DashboardSkeleton } from "../components/ui/Skeleton";
import { AiExplanationPanel } from "../components/AiExplanationPanel";
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from "../components/StateViews";

const RISK_COLORS: Record<string, string> = {
  low: "#16A34A",
  medium: "#D97706",
  high: "#EA580C",
  critical: "#DC2626",
};

const TOOLTIP_STYLE = {
  backgroundColor: "#0F172A",
  borderColor: "#334155",
  borderRadius: "10px",
  color: "#F8FAFC",
  fontFamily: "var(--sf-font-sans)",
  fontSize: "14px",
  fontWeight: 600,
  boxShadow: "0 12px 28px rgba(15, 23, 42, 0.25)",
};

function computeDateFrom(windowKey: string): string | undefined {
  if (windowKey === "all") return undefined;
  const now = new Date();
  const hours = windowKey === "24h" ? 24 : windowKey === "7d" ? 24 * 7 : 24 * 30;
  return new Date(now.getTime() - hours * 3600 * 1000).toISOString();
}

function formatChannelLabel(channel: string): string {
  if (channel === "card_tokenized") return "Card Token";
  if (channel === "upi") return "UPI";
  if (channel === "netbanking") return "Netbanking";
  if (channel === "wallet") return "Wallet";
  return channel.replace(/_/g, " ");
}

export const OverviewPage: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [modelMetrics, setModelMetrics] = useState<ModelMetricsResponse | null>(null);
  const [readiness, setReadiness] = useState<ReadinessResponse | null>(null);
  const [recentSuspicious, setRecentSuspicious] = useState<TransactionSummary[]>([]);
  const [recentAlerts, setRecentAlerts] = useState<AlertItem[]>([]);
  const [merchants, setMerchants] = useState<MerchantItem[]>([]);

  const [selectedMerchant, setSelectedMerchant] = useState<string>("");
  const [dateWindow, setDateWindow] = useState<string>("all");
  const [autoSync, setAutoSync] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [drawerTx, setDrawerTx] = useState<TransactionDetail | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  const dateFrom = useMemo(() => computeDateFrom(dateWindow), [dateWindow]);

  const load = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const mId = selectedMerchant || undefined;
        const [overview, merchantList, mMetrics, suspRes, alertRes, readyRes] =
          await Promise.all([
            api.getAnalyticsOverview({ merchantId: mId, dateFrom }),
            api.getMerchants(),
            api.getModelMetrics(mId).catch(() => null),
            api
              .getTransactions({
                merchant_id: mId,
                date_from: dateFrom,
                sort_by: "risk_score",
                sort_order: "desc",
                page: 1,
                page_size: 6,
              })
              .catch(() => ({ items: [], total: 0, page: 1, page_size: 6 })),
            api
              .getAlerts({
                merchant_id: mId,
                date_from: dateFrom,
                page: 1,
                page_size: 6,
              })
              .catch(() => ({ items: [], total: 0, page: 1, page_size: 6 })),
            typeof api.ready === "function" ? api.ready().catch(() => null) : Promise.resolve(null),
          ]);
        setData(overview);
        setMerchants(merchantList);
        setModelMetrics(mMetrics);
        setRecentSuspicious(suspRes.items);
        setRecentAlerts(alertRes.items);
        setReadiness(readyRes);
        setLastSyncedAt(new Date());
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load risk overview.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedMerchant, dateFrom]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    if (!autoSync) return;
    const timer = setInterval(() => {
      void load(true);
    }, 15_000);
    return () => clearInterval(timer);
  }, [autoSync, load]);

  const handleQuickReplay = async () => {
    setReplaying(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await api.demoReplay({
        merchant_id: selectedMerchant || user?.merchant_id || undefined,
      });
      setSuccessMsg(
        `Replayed ${res.generated_count} synthetic events for ${res.merchant_id}. Live dashboard updated.`
      );
      await load(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Demo replay failed.");
    } finally {
      setReplaying(false);
    }
  };

  const openQuickDrawer = async (txId: string) => {
    setDrawerLoading(true);
    try {
      const detail = await api.getTransactionDetail(txId);
      setDrawerTx(detail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to load transaction detail.");
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleQuickAck = async (alertId: string) => {
    try {
      await api.updateAlertStatus(alertId, "acknowledged");
      setSuccessMsg("Alert acknowledged from monitoring triage queue.");
      await load(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to acknowledge alert.");
    }
  };

  if (loading) return <DashboardSkeleton />;

  const highRiskCount = data
    ? data.risk_distribution
        .filter((r) => r.risk_level === "high" || r.risk_level === "critical")
        .reduce((acc, r) => acc + r.count, 0)
    : 0;

  const totalTx = data?.total_transactions ?? 0;
  const allowPct = totalTx > 0 ? Math.round(((data?.allowed_transactions ?? 0) / totalTx) * 100) : 0;
  const reviewPct = totalTx > 0 ? Math.round(((data?.review_transactions ?? 0) / totalTx) * 100) : 0;
  const flagPct =
    totalTx > 0 ? Math.max(0, 100 - allowPct - reviewPct) : 0;
  const highRiskSharePct = totalTx > 0 ? Math.round((highRiskCount / totalTx) * 100) : 0;
  const intlCount = data?.international_transactions ?? 0;
  const intlPct = totalTx > 0 ? Math.round((intlCount / totalTx) * 100) : 0;
  const flaggedExposure = data?.flagged_volume_at_risk ?? 0;
  const p50Latency = data?.scoring_latency_p50_ms ?? 0;
  const p95Latency = data?.scoring_latency_p95_ms ?? 0;
  const channels = data?.payment_method_breakdown ?? [];
  const topRules = data?.top_triggered_rules ?? [];
  const maxRuleHits = topRules.length > 0 ? Math.max(...topRules.map((r) => r.hits)) : 1;

  const flagStats =
    modelMetrics?.evaluation_report?.held_out_test_metrics?.supervised_at_flag_threshold;

  const driftWarnings =
    modelMetrics?.drift_monitoring.filter((d) => d.status !== "stable").length ?? 0;

  return (
    <div className="space-y-6">
      {/* Sculpted Royal-Sapphire Executive Command Deck */}
      <div className="relative overflow-hidden rounded-[20px] bg-[#0B1B46] bg-gradient-to-br from-[#0A173B] via-[#12296B] to-[#1D40AF] text-white p-6 sm:p-7 border border-[#2563EB]/40 shadow-[0_20px_48px_-16px_rgba(11,27,70,0.45)] space-y-5">
        <svg
          aria-hidden="true"
          viewBox="0 0 280 280"
          className="hidden lg:block absolute -right-10 -top-12 w-72 h-72 opacity-15 pointer-events-none"
        >
          <circle cx="140" cy="140" r="120" fill="none" stroke="#93C5FD" strokeWidth="1.5" strokeDasharray="6 6" />
          <circle cx="140" cy="140" r="82" fill="none" stroke="#FFFFFF" strokeWidth="1.25" />
          <circle cx="140" cy="140" r="44" fill="none" stroke="#60A5FA" strokeWidth="1.25" />
        </svg>

        <div className="relative flex flex-col 2xl:flex-row 2xl:items-center 2xl:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="sf-page-title text-white">Risk Overview</h1>
              <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#1D4ED8] text-white border border-[#60A5FA]/60">
                SANDBOX
              </span>
              {lastSyncedAt && (
                <span className="px-2.5 py-1 rounded-full text-xs font-mono font-semibold bg-[#142966] text-[#DBEAFE] border border-[#3B82F6]/40 whitespace-nowrap">
                  Synced{" "}
                  {lastSyncedAt.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
              )}
            </div>
            <p className="text-base text-[#DBEAFE] mt-1.5 max-w-2xl">
              Real-time portfolio surveillance, policy efficacy, channel risk exposure, and live triage.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant={autoSync ? "secondary" : "outline"}
              size="md"
              onClick={() => setAutoSync((v) => !v)}
              leftIcon={
                <Radio className={`w-4 h-4 ${autoSync ? "text-[#234DE0] animate-pulse" : ""}`} />
              }
            >
              {autoSync ? "Live: 15s" : "Live: Off"}
            </Button>

            <Button
              variant="outline"
              size="md"
              loading={refreshing}
              onClick={() => void load(true)}
              aria-label="Refresh telemetry"
              title="Refresh telemetry"
              className="px-3"
            >
              <RefreshCw className="w-4 h-4" />
            </Button>

            <Select
              aria-label="Filter by date range"
              value={dateWindow}
              onChange={(e) => setDateWindow(e.target.value)}
              options={[
                { value: "all", label: "All Time" },
                { value: "30d", label: "Last 30 Days" },
                { value: "7d", label: "Last 7 Days" },
                { value: "24h", label: "Last 24 Hours" },
              ]}
            />

            {user?.role === "admin" && merchants.length > 0 && (
              <Select
                aria-label="Filter analytics by merchant"
                value={selectedMerchant}
                onChange={(e) => setSelectedMerchant(e.target.value)}
              >
                <option value="">All Merchants</option>
                {merchants.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.id})
                  </option>
                ))}
              </Select>
            )}

            {user?.role !== "viewer" && (
              <Button
                size="md"
                loading={replaying}
                onClick={handleQuickReplay}
                leftIcon={<Play className="w-4 h-4" />}
              >
                Replay Demo Stream
              </Button>
            )}
          </div>
        </div>

        {/* Docked Portfolio Risk Spectrum & Engine Telemetry */}
        <div className="relative rounded-[14px] bg-[#142966] border border-[#3B82F6]/35 p-4 grid grid-cols-1 2xl:grid-cols-12 gap-4 items-center shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="2xl:col-span-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-white">
              <span className="inline-flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-[#93C5FD]" />
                <span>Portfolio Mean ({data?.avg_risk_score ?? 0} / 100)</span>
              </span>
              <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#E0E7FF]">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#4ADE80]" />
                  <strong>0–34 Allow</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FBBF24]" />
                  <strong>35–69 Review</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F87171]" />
                  <strong>70–100 Flag</strong>
                </span>
              </div>
            </div>
            <div className="relative h-3 rounded-full overflow-hidden flex bg-[#091536]">
              <div className="h-full bg-[#22C55E]" style={{ width: "35%" }} />
              <div className="h-full bg-[#F59E0B]" style={{ width: "35%" }} />
              <div className="h-full bg-[#EF4444]" style={{ width: "30%" }} />
              <div
                title={`Mean risk score: ${data?.avg_risk_score ?? 0}`}
                className="absolute top-0 bottom-0 w-2 bg-white ring-2 ring-[#0B1B46] rounded-full transition-all duration-300"
                style={{
                  left: `calc(${Math.min(98, Math.max(1, data?.avg_risk_score ?? 0))}% - 4px)`,
                }}
              />
            </div>
          </div>

          <div className="2xl:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-2.5 border-t 2xl:border-t-0 2xl:border-l border-[#3B82F6]/30 pt-3 2xl:pt-0 2xl:pl-4 text-xs sf-tabular">
            <div className="p-2.5 rounded-[10px] bg-[#183178] border border-[#60A5FA]/30">
              <div className="text-[#DBEAFE] font-semibold flex items-center gap-1 whitespace-nowrap">
                <Zap className="w-3.5 h-3.5 text-[#93C5FD] shrink-0" />
                <span>p50 / p95</span>
              </div>
              <div className="font-mono font-bold text-white mt-0.5 text-sm whitespace-nowrap">
                {p50Latency > 0
                  ? `${Math.round(p50Latency)} / ${Math.round(p95Latency)} ms`
                  : "Ready"}
              </div>
            </div>

            <div className="p-2.5 rounded-[10px] bg-[#183178] border border-[#60A5FA]/30">
              <div className="text-[#DBEAFE] font-semibold flex items-center gap-1 whitespace-nowrap">
                <Globe className="w-3.5 h-3.5 text-[#93C5FD] shrink-0" />
                <span>Cross-Border</span>
              </div>
              <div className="font-mono font-bold text-white mt-0.5 text-sm whitespace-nowrap">
                {intlPct}% ({intlCount} tx)
              </div>
            </div>

            <div className="p-2.5 rounded-[10px] bg-[#183178] border border-[#60A5FA]/30">
              <div className="text-[#DBEAFE] font-semibold flex items-center gap-1 whitespace-nowrap">
                <ShieldCheck className="w-3.5 h-3.5 text-[#86EFAC] shrink-0" />
                <span>Readiness</span>
              </div>
              <div className="font-mono font-bold text-[#86EFAC] mt-0.5 text-sm uppercase whitespace-nowrap">
                {readiness ? readiness.status : "Ready"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void load(false)} />}
      {successMsg && <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg(null)} />}

      {data && data.total_transactions === 0 ? (
        <EmptyState
          title="No transactions analyzed in this window"
          description="Click 'Replay Demo Stream' above or open Demo Simulator to score labeled synthetic events."
          action={
            <Link to="/demo">
              <Button size="lg">Open Demo Simulator</Button>
            </Link>
          }
        />
      ) : (
        data && (
          <>
            {/* 4 Executive KPI Cards with Severity Accents */}
            <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4 sf-tabular">
              <Card hoverable accent="brand">
                <div className="flex items-center justify-between text-sm font-bold text-[#334155]">
                  <span>Total Transactions</span>
                  <div className="w-9 h-9 rounded-[8px] bg-[#E8EFFF] text-[#1E3A8A] flex items-center justify-center">
                    <Activity className="w-5 h-5" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between gap-2 mt-2">
                  <span className="text-3xl font-extrabold font-heading text-[#0F172A]">
                    {data.total_transactions}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#DCFCE7] text-[#14532D] whitespace-nowrap">
                    {allowPct}% Allow
                  </span>
                </div>
                <div className="text-xs font-medium text-[#334155] mt-1.5">
                  {data.synthetic_transactions} synthetic • ₹{data.total_amount_analyzed.toLocaleString()} volume
                </div>
              </Card>

              <Card hoverable accent="danger">
                <div className="flex items-center justify-between text-sm font-bold text-[#334155]">
                  <span>Flagged Transactions</span>
                  <div className="w-9 h-9 rounded-[8px] bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between gap-2 mt-2">
                  <div className="whitespace-nowrap">
                    <span className="text-3xl font-extrabold font-heading text-[#0F172A]">
                      {data.flagged_transactions}
                    </span>
                    <span className="text-sm font-semibold text-[#334155] ml-1.5">
                      ({data.review_transactions} review)
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#FEE2E2] text-[#991B1B] whitespace-nowrap">
                    {flagPct}% Flag
                  </span>
                </div>
                <div className="text-xs font-medium text-[#334155] mt-1.5">
                  {data.open_alerts} open alerts awaiting triage • ₹{flaggedExposure.toLocaleString()} exposed
                </div>
              </Card>

              <Card hoverable accent="warning">
                <div className="flex items-center justify-between text-sm font-bold text-[#334155]">
                  <span>High-Risk Transactions</span>
                  <div className="w-9 h-9 rounded-[8px] bg-[#FFEDD5] text-[#7C2D12] flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                </div>
                <div className="flex items-baseline justify-between gap-2 mt-2">
                  <span className="text-3xl font-extrabold font-heading text-[#0F172A]">
                    {highRiskCount}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#FFEDD5] text-[#7C2D12] whitespace-nowrap">
                    {highRiskSharePct}% Share
                  </span>
                </div>
                <div className="text-xs font-medium text-[#334155] mt-1.5">
                  Mean portfolio risk:{" "}
                  <strong className="text-[#1E3A8A]">{data.avg_risk_score} / 100</strong>
                </div>
              </Card>

              <Card hoverable accent="success">
                <div className="flex items-center justify-between text-sm font-bold text-[#334155]">
                  <span>Model Precision / Recall</span>
                  <div className="w-9 h-9 rounded-[8px] bg-[#DCFCE7] text-[#14532D] flex items-center justify-center">
                    <Target className="w-5 h-5" />
                  </div>
                </div>
                <div className="text-2xl font-extrabold font-heading text-[#0F172A] mt-2">
                  {flagStats
                    ? `${(flagStats.precision * 100).toFixed(1)}% / ${(flagStats.recall * 100).toFixed(1)}%`
                    : "—"}
                </div>
                <div className="text-xs font-medium text-[#334155] mt-1.5">
                  {flagStats
                    ? `Held-out PR-AUC ${flagStats.pr_auc.toFixed(4)} (${modelMetrics?.active_model_version})`
                    : "Model evaluation unavailable"}
                </div>
              </Card>
            </div>

            {/* Row 1 Charts: Asymmetric 7/5 Surveillance Canvas */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Card className="lg:col-span-7">
                <CardHeader
                  title="Transaction Volume & Flagged Events"
                  subtitle="Daily analyzed throughput against REVIEW and FLAG escalations"
                  action={
                    <div className="flex items-center gap-3 text-xs font-semibold text-[#334155]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#234DE0]" />
                        Total
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" />
                        Review
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />
                        Flagged
                      </span>
                    </div>
                  }
                  className="mb-4"
                />
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.time_trends}>
                      <defs>
                        <linearGradient id="sfGradTotal" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#234DE0" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#234DE0" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="sfGradFlag" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#DC2626" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#DC2626" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="bucket" tick={{ fontSize: 13, fill: "#1E293B", fontFamily: "var(--sf-font-mono)" }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 13, fill: "#1E293B", fontFamily: "var(--sf-font-mono)" }} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Area
                        type="monotone"
                        dataKey="total"
                        name="Total Events"
                        stroke="#234DE0"
                        strokeWidth={2.5}
                        fill="url(#sfGradTotal)"
                      />
                      <Area
                        type="monotone"
                        dataKey="review"
                        name="Review"
                        stroke="#D97706"
                        strokeWidth={2}
                        fill="rgba(217, 119, 6, 0.12)"
                      />
                      <Area
                        type="monotone"
                        dataKey="flagged"
                        name="Flagged"
                        stroke="#DC2626"
                        strokeWidth={2.5}
                        fill="url(#sfGradFlag)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="lg:col-span-5 flex flex-col justify-between">
                <div>
                  <CardHeader
                    title="Risk Severity Distribution"
                    subtitle="Tier classification & proportional decision mix"
                    className="mb-3"
                  />
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.risk_distribution}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="risk_level" tick={{ fontSize: 14, fill: "#1E293B", fontFamily: "var(--sf-font-sans)", fontWeight: 600 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 13, fill: "#1E293B", fontFamily: "var(--sf-font-mono)" }} />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Bar dataKey="count" name="Events" radius={[8, 8, 0, 0]}>
                          {data.risk_distribution.map((entry) => (
                            <Cell
                              key={entry.risk_level}
                              fill={RISK_COLORS[entry.risk_level] || "#234DE0"}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="pt-3 mt-2 border-t border-[#CBD5E1] space-y-2 sf-tabular">
                  <div className="h-2.5 rounded-full overflow-hidden flex bg-[#E2E8F0]">
                    <div className="bg-[#16A34A]" style={{ width: `${allowPct}%` }} />
                    <div className="bg-[#D97706]" style={{ width: `${reviewPct}%` }} />
                    <div className="bg-[#DC2626]" style={{ width: `${flagPct}%` }} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                    <span className="text-[#14532D]">
                      Allow: {data.allowed_transactions} ({allowPct}%)
                    </span>
                    <span className="text-[#92400E]">
                      Review: {data.review_transactions} ({reviewPct}%)
                    </span>
                    <span className="text-[#991B1B]">
                      Flag: {data.flagged_transactions} ({flagPct}%)
                    </span>
                  </div>
                </div>
              </Card>
            </div>

            {/* Row 2: Average Risk Score Trend + Channel Vulnerability Matrix + Case/Model Health */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Card className="lg:col-span-5">
                <CardHeader
                  title="Average Risk Score Trend"
                  subtitle="Daily mean risk score (0–100) vs 70-pt flag line"
                  className="mb-4"
                />
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.time_trends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="bucket" tick={{ fontSize: 13, fill: "#1E293B", fontFamily: "var(--sf-font-mono)" }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 13, fill: "#1E293B", fontFamily: "var(--sf-font-mono)" }} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <ReferenceLine
                        y={70}
                        stroke="#DC2626"
                        strokeDasharray="4 4"
                        label={{
                          value: "Flag 70",
                          position: "insideTopRight",
                          fill: "#991B1B",
                          fontFamily: "var(--sf-font-mono)",
                          fontSize: 13,
                          fontWeight: 700,
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="avg_risk_score"
                        name="Avg Risk Score"
                        stroke="#234DE0"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: "#234DE0" }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="lg:col-span-4 space-y-3.5 sf-tabular">
                <CardHeader
                  title="Channel Risk Matrix"
                  subtitle="Payment rail risk concentration & volume"
                />
                {channels.length === 0 ? (
                  <div className="py-8 text-sm text-[#334155] text-center">
                    Channel telemetry populates as events are scored.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {channels.map((ch) => {
                      const chFlagRate = ch.total > 0 ? Math.round((ch.flagged / ch.total) * 100) : 0;
                      const barClr =
                        ch.avg_risk_score >= 70
                          ? "#DC2626"
                          : ch.avg_risk_score >= 35
                            ? "#D97706"
                            : "#16A34A";
                      return (
                        <div
                          key={ch.payment_method}
                          className="p-3 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="font-bold text-[#0F172A]">
                              {formatChannelLabel(ch.payment_method)}
                            </span>
                            <span className="font-mono text-xs font-bold text-[#1E3A8A]">
                              Mean {ch.avg_risk_score} • {chFlagRate}% flag
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${Math.min(100, ch.avg_risk_score)}%`,
                                backgroundColor: barClr,
                              }}
                            />
                          </div>
                          <div className="flex justify-between text-xs text-[#334155]">
                            <span>{ch.total} events ({ch.flagged} flag)</span>
                            <span>₹{ch.total_amount.toLocaleString()}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              <div className="lg:col-span-3 space-y-4 sf-tabular">
                <Card className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="sf-card-title text-[#0F172A]">Case Review Outcomes</h2>
                    <Briefcase className="w-5 h-5 text-[#234DE0]" />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1]">
                      <div className="text-xs font-bold text-[#334155]">Open</div>
                      <div className="text-xl font-extrabold text-[#0F172A] mt-0.5">
                        {data.case_review_outcomes.open_or_active}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-[10px] bg-[#FEE2E2] border border-[#FCA5A5]">
                      <div className="text-xs font-bold text-[#991B1B]">Fraud</div>
                      <div className="text-xl font-extrabold text-[#991B1B] mt-0.5">
                        {data.case_review_outcomes.resolved_fraud}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-[10px] bg-[#DCFCE7] border border-[#86EFAC]">
                      <div className="text-xs font-bold text-[#14532D]">False Pos</div>
                      <div className="text-xl font-extrabold text-[#14532D] mt-0.5">
                        {data.case_review_outcomes.resolved_false_positive}
                      </div>
                    </div>
                  </div>
                </Card>

                <Card className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="sf-card-title text-[#0F172A]">Model &amp; Safety Health</h2>
                    <Cpu className="w-5 h-5 text-[#234DE0]" />
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-[#334155]">Active Model</span>
                      <span className="font-mono font-bold text-[#0F172A]">
                        {modelMetrics?.active_model_version || "v1.0.0"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#334155]">Feature Drift (PSI)</span>
                      <span
                        className={`font-bold ${
                          driftWarnings > 0 ? "text-[#92400E]" : "text-[#14532D]"
                        }`}
                      >
                        {driftWarnings === 0 ? "Healthy (Stable)" : `${driftWarnings} shift(s)`}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#334155]">Reviewed FP Rate</span>
                      <span className="font-mono font-bold text-[#0F172A]">
                        {data.case_review_outcomes.false_positive_rate_in_reviewed !== null
                          ? `${(data.case_review_outcomes.false_positive_rate_in_reviewed * 100).toFixed(1)}%`
                          : "N/A"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2.5 border-t border-[#CBD5E1] text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#14532D] font-bold">
                      <ShieldCheck className="w-4 h-4" />
                      No auto-deploy
                    </span>
                    <Link to="/models" className="text-[#1E3A8A] font-bold hover:underline">
                      Model Metrics →
                    </Link>
                  </div>
                </Card>
              </div>
            </div>

            {/* Policy Rules Telemetry Card */}
            {topRules.length > 0 && (
              <Card className="space-y-4">
                <CardHeader
                  title="Top Deterministic Policy Rules Fired"
                  subtitle="Live frequency & cumulative points contributed by active rules in this scope"
                  action={
                    <Link
                      to="/merchants"
                      className="text-xs font-bold text-[#1E3A8A] hover:underline"
                    >
                      Configure Rules →
                    </Link>
                  }
                />
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sf-tabular">
                  {topRules.map((rule) => {
                    const widthPct = Math.round((rule.hits / maxRuleHits) * 100);
                    return (
                      <div
                        key={rule.rule_id}
                        className="p-3.5 rounded-[12px] bg-[#F8FAFC] border border-[#CBD5E1] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-bold text-sm text-[#0F172A] leading-snug">
                            {rule.rule_name}
                          </div>
                          <RiskLevelBadge level={rule.severity} />
                        </div>
                        <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                          <div
                            className="h-full bg-[#234DE0] rounded-full"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-xs font-mono text-[#334155]">
                          <span>{rule.hits} hit(s)</span>
                          <span className="font-bold text-[#1E3A8A]">
                            +{rule.total_points} total pts
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Live Watchlists with Quick Inline Triage & Evidence Drawer */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <Card padding="none">
                <div className="p-5 border-b border-[#CBD5E1] flex items-center justify-between">
                  <div>
                    <h2 className="sf-card-title text-[#0F172A]">Highest-Risk Transactions</h2>
                    <p className="text-sm text-[#334155]">
                      Click Quick Inspect or open full telemetry dossier
                    </p>
                  </div>
                  <Link
                    to="/transactions"
                    className="text-sm font-bold text-[#1E3A8A] hover:underline"
                  >
                    Explore All →
                  </Link>
                </div>
                {recentSuspicious.length === 0 ? (
                  <div className="p-6 text-sm text-[#334155] text-center">No transactions found.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[#0F172A]">
                          <th className="py-3 px-4 font-bold">Transaction</th>
                          <th className="py-3 px-3 font-bold">Amount</th>
                          <th className="py-3 px-3 font-bold">Risk Score</th>
                          <th className="py-3 px-3 font-bold">Decision</th>
                          <th className="py-3 px-4 font-bold text-right">View</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#CBD5E1]">
                        {recentSuspicious.map((tx) => (
                          <tr
                            key={tx.id}
                            onClick={() => void openQuickDrawer(tx.id)}
                            className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                          >
                            <td className="py-3 px-4">
                              <Link
                                to={`/transactions/${tx.id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="font-mono font-bold text-[#1E3A8A] hover:underline"
                              >
                                {tx.external_tx_id}
                              </Link>
                              <div className="text-xs text-[#334155] truncate max-w-[175px]">
                                {tx.primary_reason || tx.merchant_id}
                              </div>
                            </td>
                            <td className="py-3 px-3 font-bold text-[#0F172A] whitespace-nowrap sf-tabular">
                              {tx.currency} {tx.amount.toLocaleString()}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2 sf-tabular">
                                <span className="font-extrabold text-[#0F172A]">
                                  {tx.risk_score}
                                </span>
                                <RiskLevelBadge level={tx.risk_level} />
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <DecisionBadge decision={tx.decision} />
                            </td>
                            <td
                              className="py-3 px-4 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                aria-label={`Quick inspect ${tx.external_tx_id}`}
                                onClick={() => void openQuickDrawer(tx.id)}
                                className="p-1.5 rounded-[6px] text-[#1E3A8A] hover:bg-[#E8EFFF] transition-colors"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>

              <Card padding="none">
                <div className="p-5 border-b border-[#CBD5E1] flex items-center justify-between">
                  <div>
                    <h2 className="sf-card-title text-[#0F172A]">Recent Risk Alerts Table</h2>
                    <p className="text-sm text-[#334155]">
                      Live automated escalations with one-click acknowledge
                    </p>
                  </div>
                  <Link
                    to="/alerts"
                    className="text-sm font-bold text-[#1E3A8A] hover:underline"
                  >
                    View Queue →
                  </Link>
                </div>
                {recentAlerts.length === 0 ? (
                  <div className="p-6 text-sm text-[#334155] text-center">No recent alerts.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[#0F172A]">
                          <th className="py-3 px-4 font-bold">Transaction</th>
                          <th className="py-3 px-3 font-bold">Summary Reason</th>
                          <th className="py-3 px-3 font-bold">Status</th>
                          <th className="py-3 px-4 font-bold text-right">Triage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#CBD5E1]">
                        {recentAlerts.map((al) => {
                          const borderCls =
                            al.risk_level === "critical"
                              ? "border-l-4 border-l-[#DC2626]"
                              : al.risk_level === "high"
                                ? "border-l-4 border-l-[#EA580C]"
                                : "border-l-4 border-l-transparent";
                          return (
                            <tr key={al.id} className={`hover:bg-[#F8FAFC] ${borderCls}`}>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <Link
                                    to={`/transactions/${al.transaction_id}`}
                                    className="font-mono font-bold text-[#1E3A8A] hover:underline"
                                  >
                                    {al.external_tx_id || al.transaction_id}
                                  </Link>
                                  <SyntheticBadge isSynthetic={al.is_synthetic} />
                                </div>
                                <div className="mt-1">
                                  <RiskLevelBadge level={al.risk_level} />
                                </div>
                              </td>
                              <td className="py-3 px-3 text-[#1E293B] max-w-[190px]">
                                <span className="line-clamp-2 text-xs leading-snug" title={al.summary}>
                                  {al.summary}
                                </span>
                              </td>
                              <td className="py-3 px-3">
                                <StatusBadge status={al.status} />
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  {user?.role !== "viewer" && al.status === "open" && (
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      onClick={() => void handleQuickAck(al.id)}
                                      leftIcon={<Check className="w-3.5 h-3.5" />}
                                    >
                                      Ack
                                    </Button>
                                  )}
                                  <button
                                    type="button"
                                    aria-label={`Inspect alert ${al.external_tx_id || al.transaction_id}`}
                                    onClick={() => void openQuickDrawer(al.transaction_id)}
                                    className="p-1.5 rounded-[6px] text-[#1E3A8A] hover:bg-[#E8EFFF] transition-colors"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-[#334155]">
              <CheckCircle2 className="w-4 h-4 text-[#166534]" />
              <span>{data.data_source_notice}</span>
            </div>
          </>
        )
      )}

      {/* Slide-Over Quick Evidence & AI Drawer from Monitoring */}
      <Drawer
        open={Boolean(drawerTx) || drawerLoading}
        onClose={() => setDrawerTx(null)}
        title={drawerTx ? `Evidence — ${drawerTx.external_tx_id}` : "Loading Telemetry..."}
        subtitle={
          drawerTx
            ? `Model ${drawerTx.assessment.model_version} • ${drawerTx.merchant_id}`
            : undefined
        }
      >
        {drawerLoading ? (
          <LoadingState label="Loading signal & AI dossier..." />
        ) : (
          drawerTx && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-extrabold font-heading text-[#0F172A] sf-tabular">
                    {drawerTx.assessment.risk_score} / 100
                  </span>
                  <RiskLevelBadge level={drawerTx.assessment.risk_level} />
                  <DecisionBadge decision={drawerTx.assessment.decision} />
                </div>
                <Link
                  to={`/transactions/${drawerTx.id}`}
                  className="inline-flex items-center gap-1 text-sm font-bold text-[#1E3A8A] hover:underline"
                >
                  Full Investigation <ExternalLink className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm sf-tabular">
                <div className="p-3.5 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1]">
                  <div className="text-xs font-semibold text-[#334155]">Fraud Probability</div>
                  <div className="text-xl font-bold font-heading text-[#1E3A8A] mt-0.5">
                    {(drawerTx.assessment.fraud_probability * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="p-3.5 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1]">
                  <div className="text-xs font-semibold text-[#334155]">Anomaly Score</div>
                  <div className="text-xl font-bold font-heading text-[#0F172A] mt-0.5">
                    {drawerTx.assessment.anomaly_score.toFixed(3)}
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#334155] mb-2">
                  Triggered Deterministic Rules
                </h3>
                {drawerTx.assessment.rule_matches.length === 0 ? (
                  <p className="text-sm text-[#334155]">No deterministic rules triggered.</p>
                ) : (
                  <div className="space-y-2">
                    {drawerTx.assessment.rule_matches.map((r) => (
                      <div
                        key={r.rule_id}
                        className="p-3.5 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
                      >
                        <div className="flex justify-between font-bold text-[#0F172A]">
                          <span>{r.rule_name}</span>
                          <span className="font-mono text-[#991B1B]">+{r.points} pts</span>
                        </div>
                        <p className="text-xs text-[#334155] mt-1">{r.reason}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <AiExplanationPanel transactionId={drawerTx.id} canGenerate={user?.role !== "viewer"} />
            </div>
          )
        )}
      </Drawer>
    </div>
  );
};
