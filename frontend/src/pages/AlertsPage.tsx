import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Briefcase,
  Check,
  Eye,
  Flame,
  Inbox,
  Search,
  XCircle,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { AlertItem, TransactionDetail } from "../types/api";
import { DecisionBadge, RiskLevelBadge, StatusBadge, SyntheticBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Input, Select } from "../components/ui/Input";
import { Drawer } from "../components/ui/Modal";
import { DataTableContainer, Pagination } from "../components/ui/Table";
import { useToast } from "../components/ui/Toast";
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from "../components/StateViews";

function dateFromWindow(win: string): string | undefined {
  if (!win || win === "all") return undefined;
  const hrs = win === "24h" ? 24 : win === "7d" ? 24 * 7 : 24 * 30;
  return new Date(Date.now() - hrs * 3600 * 1000).toISOString();
}

export const AlertsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [riskFilter, setRiskFilter] = useState("");
  const [dateWindow, setDateWindow] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [evidenceTx, setEvidenceTx] = useState<TransactionDetail | null>(null);
  const [evidenceLoading, setEvidenceLoading] = useState(false);

  const dateFrom = useMemo(() => dateFromWindow(dateWindow), [dateWindow]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAlerts({
        status: statusFilter || undefined,
        risk_level: riskFilter || undefined,
        search: search.trim() || undefined,
        date_from: dateFrom,
        page,
        page_size: 20,
      });
      setAlerts(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load alerts.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, riskFilter, search, dateFrom, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusUpdate = async (alertId: string, nextStatus: string) => {
    setError(null);
    try {
      await api.updateAlertStatus(alertId, nextStatus);
      setSuccess(`Alert updated to '${nextStatus}'.`);
      pushToast("success", `Alert marked ${nextStatus}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update alert.");
    }
  };

  const handleCreateCase = async (alert: AlertItem) => {
    setError(null);
    try {
      await api.createCase({
        transaction_id: alert.transaction_id,
        alert_id: alert.id,
        title: `Alert Investigation: ${alert.external_tx_id || alert.transaction_id}`,
        priority: alert.risk_level,
        initial_note: alert.summary,
      });
      pushToast("success", `Investigation case opened for alert ${alert.id}.`);
      navigate("/cases");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create case from alert.");
    }
  };

  const inspectEvidence = async (txId: string) => {
    setEvidenceLoading(true);
    try {
      const detail = await api.getTransactionDetail(txId);
      setEvidenceTx(detail);
    } catch (err) {
      pushToast("error", err instanceof ApiError ? err.message : "Unable to load evidence.");
    } finally {
      setEvidenceLoading(false);
    }
  };

  const openPageCount = alerts.filter((a) => a.status === "open").length;
  const highCritCount = alerts.filter(
    (a) => a.risk_level === "critical" || a.risk_level === "high"
  ).length;
  const caseCreatedCount = alerts.filter((a) => a.status === "case_created").length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="sf-page-title text-[#0F172A]">Risk Alerts</h1>
        <p className="text-base text-[#334155] mt-1">
          Clear triage table of automatically raised REVIEW and FLAG assessments ({total} matching alerts).
        </p>
      </div>

      {/* Quick Alert Queue Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4 sf-tabular">
        <Card hoverable accent="brand">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Matching Alerts</span>
            <Inbox className="w-5 h-5 text-[#234DE0]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#0F172A] mt-1.5">{total}</div>
          <div className="text-xs text-[#334155] mt-0.5">Across selected filters</div>
        </Card>

        <Card hoverable accent="warning">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Open (Needs Triage)</span>
            <AlertTriangle className="w-5 h-5 text-[#B45309]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#92400E] mt-1.5">
            {openPageCount}
          </div>
          <div className="text-xs text-[#334155] mt-0.5">On current page</div>
        </Card>

        <Card hoverable accent="danger">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Critical / High Severity</span>
            <Flame className="w-5 h-5 text-[#991B1B]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#991B1B] mt-1.5">
            {highCritCount}
          </div>
          <div className="text-xs text-[#334155] mt-0.5">Priority escalation targets</div>
        </Card>

        <Card hoverable accent="success">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Escalated to Case</span>
            <Briefcase className="w-5 h-5 text-[#14532D]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#0F172A] mt-1.5">
            {caseCreatedCount}
          </div>
          <div className="text-xs text-[#334155] mt-0.5">Linked to analyst cases</div>
        </Card>
      </div>

      {/* Quick Triage Filter Chips + Filter Controls */}
      <div className="bg-white p-4 rounded-[14px] border border-[#CBD5E1] shadow-card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#334155] mr-1">
            Quick Queue:
          </span>
          {[
            {
              label: "All Alerts",
              active: !riskFilter && !statusFilter,
              onClick: () => {
                setPage(1);
                setRiskFilter("");
                setStatusFilter("");
              },
            },
            {
              label: "Needs Triage (Open)",
              active: statusFilter === "open" && !riskFilter,
              onClick: () => {
                setPage(1);
                setRiskFilter("");
                setStatusFilter("open");
              },
            },
            {
              label: "Critical Priority",
              active: riskFilter === "critical",
              onClick: () => {
                setPage(1);
                setRiskFilter("critical");
                setStatusFilter("");
              },
            },
            {
              label: "Escalated Cases",
              active: statusFilter === "case_created",
              onClick: () => {
                setPage(1);
                setRiskFilter("");
                setStatusFilter("case_created");
              },
            },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.onClick}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                chip.active
                  ? "bg-[#234DE0] text-white border-[#234DE0] shadow-sm"
                  : "bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:border-[#234DE0] hover:text-[#1E3A8A]"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-3">
          <div className="sm:col-span-2 lg:col-span-3 2xl:col-span-2">
            <Input
              aria-label="Search alerts"
              leftIcon={<Search className="w-4 h-4" />}
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search alert, tx ID, or summary..."
            />
          </div>

          <Select
            aria-label="Filter alerts by priority/severity"
            value={riskFilter}
            onChange={(e) => {
              setPage(1);
              setRiskFilter(e.target.value);
            }}
            className="w-full"
            options={[
              { value: "", label: "All Severities" },
              { value: "critical", label: "Critical Priority" },
              { value: "high", label: "High Priority" },
              { value: "medium", label: "Medium Priority" },
            ]}
          />

          <Select
            aria-label="Filter alerts by status"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="w-full"
            options={[
              { value: "", label: "All Statuses" },
              { value: "open", label: "Open" },
              { value: "acknowledged", label: "Acknowledged" },
              { value: "case_created", label: "Case Created" },
              { value: "dismissed", label: "Dismissed" },
            ]}
          />

          <Select
            aria-label="Filter alerts by date"
            value={dateWindow}
            onChange={(e) => {
              setPage(1);
              setDateWindow(e.target.value);
            }}
            className="w-full"
            options={[
              { value: "all", label: "All Dates" },
              { value: "24h", label: "Last 24 Hours" },
              { value: "7d", label: "Last 7 Days" },
              { value: "30d", label: "Last 30 Days" },
            ]}
          />
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {success && <SuccessBanner message={success} onDismiss={() => setSuccess(null)} />}

      {loading ? (
        <LoadingState label="Loading risk alerts..." />
      ) : alerts.length === 0 ? (
        <EmptyState
          title="No alerts match the current filters"
          description="Alerts appear automatically whenever a scored synthetic transaction triggers REVIEW or FLAG."
        />
      ) : (
        <DataTableContainer>
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A]">
                <th className="py-3 px-3.5 font-bold">Transaction / Merchant</th>
                <th className="py-3 px-3 font-bold">Amount &amp; Score</th>
                <th className="py-3 px-3 font-bold">Detection Summary</th>
                <th className="py-3 px-3 font-bold">Severity &amp; Status</th>
                <th className="py-3 px-3.5 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]">
              {alerts.map((al) => {
                const urgencyBorder =
                  al.risk_level === "critical"
                    ? "border-l-4 border-l-[#DC2626]"
                    : al.risk_level === "high"
                      ? "border-l-4 border-l-[#EA580C]"
                      : al.risk_level === "medium"
                        ? "border-l-4 border-l-[#D97706]"
                        : "border-l-4 border-l-transparent";
                return (
                  <tr key={al.id} className={`hover:bg-[#F8FAFC] transition-colors ${urgencyBorder}`}>
                    <td className="py-3 px-3.5">
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <Link
                          to={`/transactions/${al.transaction_id}`}
                          className="font-mono font-bold text-[#1E3A8A] hover:underline"
                        >
                          {al.external_tx_id || al.transaction_id}
                        </Link>
                        <SyntheticBadge isSynthetic={al.is_synthetic} />
                      </div>
                      <div className="text-xs font-mono font-semibold text-[#334155] mt-0.5">
                        {al.merchant_id}
                      </div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-bold text-[#0F172A] sf-tabular">
                        {al.currency} {al.amount?.toLocaleString()}
                      </div>
                      <div className="text-xs font-bold text-[#334155] sf-tabular mt-0.5">
                        Score: <span className="text-[#0F172A]">{al.risk_score}</span> / 100
                      </div>
                    </td>

                    <td className="py-3 px-3 text-[#1E293B] max-w-[260px]">
                      <p className="line-clamp-2 leading-snug" title={al.summary}>
                        {al.summary}
                      </p>
                      <span className="text-xs text-[#334155]">
                        {new Date(al.created_at).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <RiskLevelBadge level={al.risk_level} />
                        <DecisionBadge decision={al.decision} />
                        <StatusBadge status={al.status} />
                      </div>
                    </td>

                    <td className="py-3 px-3.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5 w-[250px]">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => inspectEvidence(al.transaction_id)}
                          leftIcon={<Eye className="w-4 h-4" />}
                        >
                          Evidence
                        </Button>

                        {user?.role !== "viewer" && (
                          <>
                            {al.status === "open" && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleStatusUpdate(al.id, "acknowledged")}
                                leftIcon={<Check className="w-4 h-4" />}
                              >
                                Acknowledge
                              </Button>
                            )}
                            {al.status !== "case_created" && (
                              <Button
                                size="sm"
                                onClick={() => handleCreateCase(al)}
                                leftIcon={<Briefcase className="w-4 h-4" />}
                              >
                                Open Case
                              </Button>
                            )}
                            {al.status !== "dismissed" && al.status !== "case_created" && (
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => handleStatusUpdate(al.id, "dismissed")}
                                leftIcon={<XCircle className="w-4 h-4" />}
                              >
                                Dismiss
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <Pagination
            page={page}
            pageSize={20}
            total={total}
            onPageChange={setPage}
            itemLabel="alerts"
          />
        </DataTableContainer>
      )}

      <Drawer
        open={Boolean(evidenceTx) || evidenceLoading}
        onClose={() => setEvidenceTx(null)}
        title={evidenceTx ? `Alert Evidence — ${evidenceTx.external_tx_id}` : "Loading Evidence..."}
        subtitle={evidenceTx ? `Risk Score ${evidenceTx.assessment.risk_score}/100` : undefined}
      >
        {evidenceLoading ? (
          <LoadingState label="Loading rule & ML evidence..." />
        ) : (
          evidenceTx && (
            <div className="space-y-4 text-sm">
              <div className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1] grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[#334155]">Fraud Probability</span>
                  <div className="font-bold text-base text-[#1E3A8A]">
                    {(evidenceTx.assessment.fraud_probability * 100).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <span className="text-[#334155]">Anomaly Score</span>
                  <div className="font-bold text-base text-[#0F172A]">
                    {evidenceTx.assessment.anomaly_score.toFixed(3)}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="font-mono font-bold uppercase tracking-wider text-xs text-[#1E3A8A]">
                  Triggered Rules
                </h3>
                {evidenceTx.assessment.rule_matches.map((rm) => (
                  <div
                    key={rm.rule_id}
                    className="p-3.5 rounded-[10px] border border-[#CBD5E1] bg-white"
                  >
                    <div className="flex justify-between font-bold text-[#0F172A]">
                      <span>{rm.rule_name}</span>
                      <span className="font-mono text-[#991B1B]">+{rm.points} pts</span>
                    </div>
                    <p className="text-[#334155] mt-1">{rm.reason}</p>
                  </div>
                ))}
              </div>

              <Link to={`/transactions/${evidenceTx.id}`} className="block pt-2">
                <Button size="lg" className="w-full">
                  Open Full Transaction Detail
                </Button>
              </Link>
            </div>
          )
        )}
      </Drawer>
    </div>
  );
};
