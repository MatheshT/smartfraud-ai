import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  FileJson,
  Fingerprint,
  MessageSquarePlus,
  Search,
  ShieldAlert,
  UserCheck,
  XCircle,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { downloadCsv } from "../lib/exportCsv";
import type {
  AuditLogItem,
  CaseAssignee,
  CaseForensics,
  CaseItem,
  TransactionDetail,
} from "../types/api";
import {
  DecisionBadge,
  RiskLevelBadge,
  StatusBadge,
  SyntheticBadge,
} from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Input, Select } from "../components/ui/Input";
import { Tabs } from "../components/ui/Tabs";
import { useToast } from "../components/ui/Toast";
import { AiExplanationPanel } from "../components/AiExplanationPanel";
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from "../components/StateViews";

const PLAYBOOK_STEPS = [
  { id: "device", label: "Verify device trust score & known-device continuity" },
  { id: "velocity", label: "Check 1h/24h velocity burst vs. 30d spend baseline" },
  { id: "geo", label: "Validate IP risk & geo-travel velocity plausibility" },
  { id: "ai_review", label: "Review AI evidence synthesis & document final rationale" },
];

const RESOLUTION_TEMPLATES = [
  {
    label: "Confirmed Fraud — ATO / Velocity",
    status: "resolved_fraud",
    summary:
      "Confirmed unauthorized velocity / device takeover pattern corroborated by rules and ML evidence.",
  },
  {
    label: "False Positive — Genuine Customer",
    status: "resolved_false_positive",
    summary:
      "Verified legitimate merchant/customer activity within expected behavioral variance; false positive logged.",
  },
  {
    label: "Escalate — Merchant Outreach",
    status: "escalated",
    summary:
      "Escalated for merchant customer verification prior to final determination.",
  },
];

function formatAgeLabel(iso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export const CasesPage: React.FC = () => {
  const { user } = useAuth();
  const { pushToast } = useToast();

  const [cases, setCases] = useState<CaseItem[]>([]);
  const [assignees, setAssignees] = useState<CaseAssignee[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [activeTab, setActiveTab] = useState("signals");

  const [linkedTx, setLinkedTx] = useState<TransactionDetail | null>(null);
  const [forensics, setForensics] = useState<CaseForensics | null>(null);
  const [caseAuditLogs, setCaseAuditLogs] = useState<AuditLogItem[]>([]);
  const [checkedPlaybook, setCheckedPlaybook] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [nextStatus, setNextStatus] = useState("");
  const [nextPriority, setNextPriority] = useState("medium");
  const [nextAssignee, setNextAssignee] = useState("");
  const [resolutionText, setResolutionText] = useState("");
  const [newNote, setNewNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, assigneeList] = await Promise.all([
        api.getCases({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          priority: priorityFilter || undefined,
          page: 1,
          page_size: 40,
        }),
        api.getCaseAssignees().catch(() => [] as CaseAssignee[]),
      ]);
      setCases(res.items);
      setAssignees(assigneeList);
      if (res.items.length > 0 && !res.items.some((c) => c.id === selectedId)) {
        const first = res.items[0];
        setSelectedId(first.id);
        setNextStatus(first.status);
        setNextPriority(first.priority);
        setNextAssignee(first.assigned_to_user_id || "");
        setResolutionText(first.resolution_summary || "");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load cases.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, priorityFilter, selectedId]);

  useEffect(() => {
    load();
  }, [load]);

  const activeCase = cases.find((c) => c.id === selectedId) || null;

  useEffect(() => {
    if (!activeCase) {
      setLinkedTx(null);
      setForensics(null);
      setCaseAuditLogs([]);
      return;
    }
    api.getTransactionDetail(activeCase.transaction_id).then(setLinkedTx).catch(() => {});
    api.getCaseForensics(activeCase.id).then(setForensics).catch(() => setForensics(null));
    if (user?.role !== "viewer") {
      api
        .getAuditLogs({ search: activeCase.id, page_size: 15 })
        .then((res) => setCaseAuditLogs(res.items))
        .catch(() => {});
    }
  }, [activeCase, user?.role]);

  const handleSelectCase = (c: CaseItem) => {
    setSelectedId(c.id);
    setNextStatus(c.status);
    setNextPriority(c.priority);
    setNextAssignee(c.assigned_to_user_id || "");
    setResolutionText(c.resolution_summary || "");
    setNewNote("");
    setCheckedPlaybook({});
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await api.updateCase(activeCase.id, {
        status: nextStatus || undefined,
        priority: nextPriority || undefined,
        assigned_to_user_id: nextAssignee || undefined,
        resolution_summary: resolutionText.trim() || undefined,
        note: newNote.trim() || undefined,
      });
      setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setNewNote("");
      const msg = `Case ${updated.id} updated (${updated.status.replace(/_/g, " ")}).`;
      setSuccess(msg);
      pushToast("success", msg);
      if (user?.role !== "viewer") {
        api
          .getAuditLogs({ search: updated.id, page_size: 15 })
          .then((res) => setCaseAuditLogs(res.items))
          .catch(() => {});
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update case.");
    } finally {
      setSaving(false);
    }
  };

  const handleExportQueueCsv = () => {
    if (cases.length === 0) return;
    downloadCsv(
      "investigation-cases-queue.csv",
      [
        "Case ID",
        "Merchant ID",
        "Transaction ID",
        "Title",
        "Status",
        "Priority",
        "Assignee",
        "Created At",
        "Resolution Summary",
      ],
      cases.map((c) => [
        c.id,
        c.merchant_id,
        c.transaction_id,
        c.title,
        c.status,
        c.priority,
        c.assigned_to_email || "Unassigned",
        c.created_at,
        c.resolution_summary || "",
      ])
    );
    pushToast("success", `Exported ${cases.length} case record(s) to CSV.`);
  };

  const handleDownloadDossier = () => {
    if (!activeCase) return;
    const dossier = {
      exported_at: new Date().toISOString(),
      case: activeCase,
      transaction_evidence: linkedTx,
      device_forensics: forensics,
      audit_trail: caseAuditLogs,
    };
    const blob = new Blob([JSON.stringify(dossier, null, 2)], {
      type: "application/json;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeCase.id}-forensic-dossier.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast("success", `Downloaded forensic dossier for ${activeCase.id}.`);
  };

  const handleInsertPlaybookSummary = () => {
    const completed = PLAYBOOK_STEPS.filter((s) => checkedPlaybook[s.id]).map((s) => s.label);
    if (completed.length === 0) {
      pushToast("info", "Select at least one playbook check first.");
      return;
    }
    const summary = `[Playbook Verified: ${completed.length}/${PLAYBOOK_STEPS.length}] ${completed.join("; ")}.`;
    setNewNote((prev) => (prev.trim() ? `${prev.trim()}\n${summary}` : summary));
    pushToast("success", "Playbook verification appended to draft analyst note.");
  };

  const activeQueueCount = cases.filter(
    (c) => c.status === "open" || c.status === "in_review" || c.status === "escalated"
  ).length;
  const fraudCount = cases.filter((c) => c.status === "resolved_fraud").length;
  const fpCount = cases.filter((c) => c.status === "resolved_false_positive").length;
  const resolvedCount = fraudCount + fpCount;
  const fpShare = resolvedCount > 0 ? Math.round((fpCount / resolvedCount) * 100) : null;

  const telemetryRows = linkedTx
    ? [
        {
          signal: "Amount vs 30d Avg",
          observed: `${linkedTx.currency} ${linkedTx.amount.toLocaleString()}`,
          baseline: `${linkedTx.currency} ${linkedTx.avg_amount_30d.toLocaleString()}`,
          elevated: linkedTx.amount > Math.max(1, linkedTx.avg_amount_30d) * 3,
        },
        {
          signal: "Device Trust",
          observed: `${linkedTx.device_trust_score.toFixed(2)} (${linkedTx.device_is_new ? "New" : "Known"})`,
          baseline: ">= 0.50 Known",
          elevated: linkedTx.device_trust_score < 0.4 || linkedTx.device_is_new,
        },
        {
          signal: "IP Risk Score",
          observed: linkedTx.ip_risk_score.toFixed(2),
          baseline: "< 0.45",
          elevated: linkedTx.ip_risk_score >= 0.65,
        },
        {
          signal: "Geo Velocity",
          observed: `${linkedTx.geo_velocity_kmh} km/h`,
          baseline: "< 250 km/h",
          elevated: linkedTx.geo_velocity_kmh >= 500,
        },
        {
          signal: "Velocity (1h / Failed)",
          observed: `${linkedTx.tx_count_1h} tx / ${linkedTx.failed_attempts_1h} failed`,
          baseline: "<= 3 tx / hr",
          elevated: linkedTx.tx_count_1h >= 4 || linkedTx.failed_attempts_1h >= 2,
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col 2xl:flex-row 2xl:items-center 2xl:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="sf-page-title text-[#0F172A]">Investigation Console</h1>
          <p className="text-base text-[#334155] mt-1">
            Forensic workbench uniting signal deltas, same-device clustering, AI advisory, assignee routing, and case resolution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            size="md"
            disabled={cases.length === 0}
            onClick={handleExportQueueCsv}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Export Queue CSV
          </Button>
          <Select
            aria-label="Filter cases by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            options={[
              { value: "", label: "All Priorities" },
              { value: "critical", label: "Critical" },
              { value: "high", label: "High" },
              { value: "medium", label: "Medium" },
              { value: "low", label: "Low" },
            ]}
          />
          <Select
            aria-label="Filter cases by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: "", label: "All Statuses" },
              { value: "open", label: "Open" },
              { value: "in_review", label: "In Review" },
              { value: "escalated", label: "Escalated" },
              { value: "resolved_fraud", label: "Resolved: Fraud" },
              { value: "resolved_false_positive", label: "Resolved: False Positive" },
            ]}
          />
        </div>
      </div>

      {/* Workload Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4 sf-tabular">
        <Card hoverable accent="brand">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Loaded Cases</span>
            <Briefcase className="w-5 h-5 text-[#234DE0]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#0F172A] mt-1.5">
            {cases.length}
          </div>
          <div className="text-xs text-[#334155] mt-0.5">Matching workspace scope</div>
        </Card>

        <Card hoverable accent="warning">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Active Backlog</span>
            <Clock className="w-5 h-5 text-[#B45309]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#92400E] mt-1.5">
            {activeQueueCount}
          </div>
          <div className="text-xs text-[#334155] mt-0.5">Open, in review &amp; escalated</div>
        </Card>

        <Card hoverable accent="danger">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Confirmed Fraud</span>
            <XCircle className="w-5 h-5 text-[#991B1B]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#991B1B] mt-1.5">
            {fraudCount}
          </div>
          <div className="text-xs text-[#334155] mt-0.5">Confirmed risk findings</div>
        </Card>

        <Card hoverable accent="success">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>False Positive</span>
            <CheckCircle2 className="w-5 h-5 text-[#14532D]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#14532D] mt-1.5">
            {fpCount}
          </div>
          <div className="text-xs text-[#334155] mt-0.5">
            {fpShare !== null ? `${fpShare}% of reviewed outcomes` : "Awaiting closed reviews"}
          </div>
        </Card>
      </div>

      {/* Queue Search & Status Chips */}
      <div className="bg-white p-4 rounded-[14px] border border-[#CBD5E1] shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="w-full lg:max-w-sm">
          <Input
            aria-label="Search investigation cases"
            leftIcon={<Search className="w-4 h-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search case ID, title, or tx ID..."
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: "All", val: "" },
            { label: "Open", val: "open" },
            { label: "In Review", val: "in_review" },
            { label: "Escalated", val: "escalated" },
            { label: "Resolved: Fraud", val: "resolved_fraud" },
            { label: "False Positive", val: "resolved_false_positive" },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => setStatusFilter(chip.val)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                statusFilter === chip.val
                  ? "bg-[#234DE0] text-white border-[#234DE0] shadow-sm"
                  : "bg-[#F8FAFC] text-[#1E293B] border-[#CBD5E1] hover:border-[#234DE0] hover:text-[#1E3A8A]"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {success && <SuccessBanner message={success} onDismiss={() => setSuccess(null)} />}

      {loading ? (
        <LoadingState label="Loading investigation workbench..." />
      ) : cases.length === 0 ? (
        <EmptyState
          title="No investigation cases found"
          description="Open a case from any Risk Alert or Transaction Detail page to start documenting findings."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Case Queue Column */}
          <div className="space-y-3 lg:col-span-4 max-h-[820px] overflow-y-auto pr-1">
            {cases.map((c) => {
              const selected = c.id === activeCase?.id;
              const urgencyBorder =
                c.priority === "critical"
                  ? "border-l-4 border-l-[#DC2626]"
                  : c.priority === "high"
                    ? "border-l-4 border-l-[#EA580C]"
                    : "border-l-4 border-l-[#234DE0]/30";
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectCase(c)}
                  className={`w-full text-left p-4 rounded-[14px] border transition-all duration-150 ${urgencyBorder} ${
                    selected
                      ? "border-[#234DE0] bg-[#E8EFFF] shadow-card"
                      : "border-[#CBD5E1] bg-white hover:border-[#234DE0] shadow-card"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono text-xs font-bold text-[#334155] truncate">
                      {c.id}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-mono font-semibold text-[#334155]">
                        {formatAgeLabel(c.created_at)}
                      </span>
                      <SyntheticBadge isSynthetic={c.is_synthetic} />
                    </div>
                  </div>
                  <div className="text-base font-bold text-[#0F172A] line-clamp-2 leading-snug">
                    {c.title}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 mt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={c.status} />
                      <RiskLevelBadge level={c.priority} />
                    </div>
                    <span className="text-xs font-mono font-semibold text-[#1E3A8A] truncate max-w-[125px]">
                      {c.assigned_to_name ? c.assigned_to_name.split(" ")[0] : "Unassigned"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Investigation Workbench */}
          {activeCase && (
            <div className="lg:col-span-8 space-y-5">
              <Card className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#CBD5E1] pb-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-extrabold font-heading text-[#0F172A]">
                      {activeCase.title}
                    </h2>
                    <div className="text-xs text-[#334155] mt-1.5 font-mono flex flex-wrap items-center gap-2">
                      <span>Merchant: {activeCase.merchant_id}</span>
                      <span>•</span>
                      <Link
                        to={`/transactions/${activeCase.transaction_id}`}
                        className="text-[#1E3A8A] hover:underline font-bold inline-flex items-center gap-1"
                      >
                        Tx: {linkedTx?.external_tx_id || activeCase.transaction_id}
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                      {activeCase.alert_id && (
                        <>
                          <span>•</span>
                          <span>Alert: {activeCase.alert_id}</span>
                        </>
                      )}
                      {activeCase.assigned_to_email && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1 text-[#1E3A8A] font-bold">
                            <UserCheck className="w-3.5 h-3.5" />
                            {activeCase.assigned_to_email}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <RiskLevelBadge level={activeCase.priority} />
                    <StatusBadge status={activeCase.status} />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleDownloadDossier}
                      leftIcon={<FileJson className="w-4 h-4" />}
                    >
                      Dossier JSON
                    </Button>
                  </div>
                </div>

                <Tabs
                  activeTab={activeTab}
                  onChange={setActiveTab}
                  tabs={[
                    { id: "signals", label: "Signals & Timeline" },
                    {
                      id: "forensics",
                      label: "Entity & Forensics",
                      count: forensics?.related_device_transactions.length,
                    },
                    { id: "ai", label: "AI Summary" },
                    { id: "audit", label: "Case Audit", count: caseAuditLogs.length },
                  ]}
                />

                {activeTab === "signals" && (
                  <div className="space-y-5">
                    {linkedTx ? (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-[12px] bg-[#F8FAFC] border border-[#CBD5E1] text-xs sf-tabular">
                          <div>
                            <div className="text-[#334155] font-semibold">Risk Score</div>
                            <div className="text-xl font-extrabold text-[#0F172A] mt-0.5">
                              {linkedTx.assessment.risk_score}/100
                            </div>
                          </div>
                          <div>
                            <div className="text-[#334155] font-semibold">Recommendation</div>
                            <div className="mt-1">
                              <DecisionBadge decision={linkedTx.assessment.decision} />
                            </div>
                          </div>
                          <div>
                            <div className="text-[#334155] font-semibold">Fraud Prob</div>
                            <div className="text-xl font-extrabold text-[#1E3A8A] mt-0.5">
                              {(linkedTx.assessment.fraud_probability * 100).toFixed(1)}%
                            </div>
                          </div>
                          <div>
                            <div className="text-[#334155] font-semibold">Anomaly Score</div>
                            <div className="text-xl font-extrabold text-[#0F172A] mt-0.5">
                              {linkedTx.assessment.anomaly_score.toFixed(3)}
                            </div>
                          </div>
                        </div>

                        {/* Telemetry Signal Delta Matrix */}
                        <div className="space-y-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#334155]">
                            Observed Telemetry vs Baseline Matrix
                          </h3>
                          <div className="border border-[#CBD5E1] rounded-[10px] overflow-hidden">
                            <table className="w-full text-left text-sm border-collapse">
                              <thead>
                                <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[#0F172A]">
                                  <th className="py-2.5 px-3.5 font-bold">Signal</th>
                                  <th className="py-2.5 px-3 font-bold">Observed</th>
                                  <th className="py-2.5 px-3 font-bold">Baseline</th>
                                  <th className="py-2.5 px-3.5 font-bold text-right">Flag</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#CBD5E1]">
                                {telemetryRows.map((row) => (
                                  <tr key={row.signal} className="bg-white">
                                    <td className="py-2.5 px-3.5 font-semibold text-[#0F172A]">
                                      {row.signal}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-xs font-bold text-[#0F172A]">
                                      {row.observed}
                                    </td>
                                    <td className="py-2.5 px-3 font-mono text-xs text-[#334155]">
                                      {row.baseline}
                                    </td>
                                    <td className="py-2.5 px-3.5 text-right">
                                      <span
                                        className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                          row.elevated
                                            ? "bg-[#FEE2E2] text-[#991B1B]"
                                            : "bg-[#DCFCE7] text-[#14532D]"
                                        }`}
                                      >
                                        {row.elevated ? "Elevated" : "Normal"}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {/* Matched Rules Table */}
                        <div className="space-y-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#334155] flex items-center gap-1.5">
                            <ShieldAlert className="w-4 h-4 text-[#234DE0]" />
                            Matched Rules Table ({linkedTx.assessment.rule_matches.length})
                          </h3>
                          {linkedTx.assessment.rule_matches.length === 0 ? (
                            <p className="text-sm text-[#334155]">No deterministic rule matches.</p>
                          ) : (
                            <div className="border border-[#CBD5E1] rounded-[10px] overflow-hidden">
                              <table className="w-full text-left text-sm border-collapse">
                                <thead>
                                  <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[#0F172A]">
                                    <th className="py-2.5 px-4 font-bold">Rule</th>
                                    <th className="py-2.5 px-4 font-bold">Reason</th>
                                    <th className="py-2.5 px-4 font-bold text-right">Weight</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#CBD5E1]">
                                  {linkedTx.assessment.rule_matches.map((rm) => (
                                    <tr key={rm.rule_id} className="bg-white">
                                      <td className="py-3 px-4 font-bold text-[#0F172A]">
                                        {rm.rule_name}
                                      </td>
                                      <td className="py-3 px-4 text-[#1E293B]">{rm.reason}</td>
                                      <td className="py-3 px-4 font-mono font-bold text-[#991B1B] text-right">
                                        +{rm.points}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <p className="text-sm text-[#334155]">Loading linked transaction telemetry...</p>
                    )}

                    {/* Notes Timeline */}
                    <div className="pt-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#334155] flex items-center gap-1.5 mb-2.5">
                        <Clock className="w-4 h-4 text-[#234DE0]" />
                        Analyst Investigation Timeline ({activeCase.notes.length})
                      </h3>
                      <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                        {activeCase.notes.length === 0 ? (
                          <p className="text-sm text-[#334155]">No analyst notes recorded yet.</p>
                        ) : (
                          activeCase.notes.map((n) => (
                            <div
                              key={n.id}
                              className="p-3.5 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
                            >
                              <div className="flex items-center justify-between text-xs text-[#334155] mb-1">
                                <span className="font-bold text-[#0F172A]">{n.author_email}</span>
                                <span>{new Date(n.created_at).toLocaleString()}</span>
                              </div>
                              <p className="text-[#0F172A] whitespace-pre-line">{n.note}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "forensics" && (
                  <div className="space-y-5">
                    {forensics ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sf-tabular">
                          <div className="p-3.5 rounded-[12px] bg-[#F8FAFC] border border-[#CBD5E1]">
                            <div className="text-xs font-bold text-[#334155] flex items-center gap-1.5">
                              <Fingerprint className="w-4 h-4 text-[#234DE0]" />
                              <span>Device Co-Activity</span>
                            </div>
                            <div className="text-xl font-extrabold font-heading text-[#0F172A] mt-1">
                              {forensics.device_tx_count} tx
                            </div>
                            <div className="text-xs font-mono text-[#334155] truncate mt-0.5">
                              {forensics.device_id_hash}
                            </div>
                          </div>

                          <div className="p-3.5 rounded-[12px] bg-[#FEE2E2] border border-[#FCA5A5]">
                            <div className="text-xs font-bold text-[#991B1B]">
                              Same-Device Flagged
                            </div>
                            <div className="text-xl font-extrabold font-heading text-[#991B1B] mt-1">
                              {forensics.device_flagged_count} flagged
                            </div>
                            <div className="text-xs text-[#7F1D1D] mt-0.5">
                              Across {forensics.device_tx_count} tenant events
                            </div>
                          </div>

                          <div className="p-3.5 rounded-[12px] bg-[#E8EFFF] border border-[#93C5FD]">
                            <div className="text-xs font-bold text-[#1E3A8A]">
                              Merchant Open Cases
                            </div>
                            <div className="text-xl font-extrabold font-heading text-[#0F172A] mt-1">
                              {forensics.merchant_open_cases}
                            </div>
                            <div className="text-xs text-[#1E3A8A] mt-0.5">
                              Active queue in {activeCase.merchant_id}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#334155]">
                            Other Tenant Transactions Sharing This Device Hash (
                            {forensics.related_device_transactions.length})
                          </h3>
                          {forensics.related_device_transactions.length === 0 ? (
                            <p className="text-sm text-[#334155] p-3.5 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1]">
                              No other transactions observed on this device fingerprint in {activeCase.merchant_id}.
                            </p>
                          ) : (
                            <div className="border border-[#CBD5E1] rounded-[10px] overflow-hidden">
                              <table className="w-full text-left text-sm border-collapse">
                                <thead>
                                  <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[#0F172A]">
                                    <th className="py-2.5 px-3.5 font-bold">Transaction ID</th>
                                    <th className="py-2.5 px-3 font-bold">Amount</th>
                                    <th className="py-2.5 px-3 font-bold">Score</th>
                                    <th className="py-2.5 px-3.5 font-bold text-right">Decision</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#CBD5E1]">
                                  {forensics.related_device_transactions.map((rt) => (
                                    <tr key={rt.transaction_id} className="bg-white hover:bg-[#F8FAFC]">
                                      <td className="py-2.5 px-3.5 font-mono font-bold">
                                        <Link
                                          to={`/transactions/${rt.transaction_id}`}
                                          className="text-[#1E3A8A] hover:underline"
                                        >
                                          {rt.external_tx_id}
                                        </Link>
                                      </td>
                                      <td className="py-2.5 px-3 font-bold text-[#0F172A] sf-tabular">
                                        {rt.currency} {rt.amount.toLocaleString()}
                                      </td>
                                      <td className="py-2.5 px-3 font-mono font-bold text-[#0F172A]">
                                        {rt.risk_score}
                                      </td>
                                      <td className="py-2.5 px-3.5 text-right">
                                        <DecisionBadge decision={rt.decision} />
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <p className="text-sm text-[#334155]">Loading entity forensic links...</p>
                    )}

                    {/* Standardized Investigation SOP Checklist */}
                    <div className="p-4 rounded-[12px] bg-[#F8FAFC] border border-[#CBD5E1] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1E3A8A]">
                          <ClipboardCheck className="w-4 h-4" />
                          <span>Forensic Verification Playbook</span>
                        </div>
                        {user?.role !== "viewer" && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={handleInsertPlaybookSummary}
                          >
                            Append Checklist Summary to Note
                          </Button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {PLAYBOOK_STEPS.map((step) => (
                          <label
                            key={step.id}
                            className="flex items-start gap-2.5 p-2.5 rounded-[8px] bg-white border border-[#CBD5E1] text-sm cursor-pointer hover:border-[#234DE0]"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(checkedPlaybook[step.id])}
                              onChange={(e) =>
                                setCheckedPlaybook((prev) => ({
                                  ...prev,
                                  [step.id]: e.target.checked,
                                }))
                              }
                              className="mt-1 w-4 h-4 accent-[#234DE0]"
                            />
                            <span className="text-[#0F172A] font-medium leading-snug">
                              {step.label}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "ai" && (
                  <AiExplanationPanel
                    transactionId={activeCase.transaction_id}
                    canGenerate={user?.role !== "viewer"}
                  />
                )}

                {activeTab === "audit" && (
                  <div className="space-y-2">
                    {user?.role === "viewer" ? (
                      <p className="text-sm text-[#334155]">Audit logs require analyst or admin access.</p>
                    ) : caseAuditLogs.length === 0 ? (
                      <p className="text-sm text-[#334155]">No case-specific audit records yet.</p>
                    ) : (
                      caseAuditLogs.map((log) => (
                        <div
                          key={log.id}
                          className="p-3.5 rounded-[10px] border border-[#CBD5E1] bg-[#F8FAFC] text-sm flex flex-wrap justify-between gap-2"
                        >
                          <div>
                            <span className="font-mono font-bold text-[#0F172A]">{log.action}</span>{" "}
                            <span className="text-[#334155]">by {log.actor_email}</span>
                          </div>
                          <span className="font-mono text-xs text-[#334155]">
                            #{log.seq_no} • {new Date(log.created_at).toLocaleString()}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Human Review, Assignment & Resolution Form */}
                {user?.role !== "viewer" && (
                  <form
                    onSubmit={handleUpdate}
                    className="space-y-4 pt-5 border-t border-[#CBD5E1] text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#334155]">
                        Human Review &amp; Case Resolution
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {RESOLUTION_TEMPLATES.map((tpl) => (
                          <button
                            key={tpl.label}
                            type="button"
                            onClick={() => {
                              setNextStatus(tpl.status);
                              setResolutionText(tpl.summary);
                            }}
                            className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F8FAFC] text-[#1E3A8A] border border-[#CBD5E1] hover:border-[#234DE0] hover:bg-[#E8EFFF] transition-colors"
                          >
                            {tpl.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label htmlFor="case-status" className="block font-bold text-[#0F172A] mb-1.5">
                          Case Status / Resolution
                        </label>
                        <select
                          id="case-status"
                          value={nextStatus}
                          onChange={(e) => setNextStatus(e.target.value)}
                          className="w-full h-11 px-3 rounded-[8px] border border-[#94A3B8] bg-white text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#234DE0]"
                        >
                          <option value="open">Open</option>
                          <option value="in_review">In Review</option>
                          <option value="escalated">Escalated</option>
                          <option value="resolved_fraud">Resolved: Confirmed Fraud</option>
                          <option value="resolved_false_positive">Resolved: False Positive</option>
                        </select>
                      </div>

                      <div>
                        <label htmlFor="case-priority" className="block font-bold text-[#0F172A] mb-1.5">
                          Priority
                        </label>
                        <select
                          id="case-priority"
                          value={nextPriority}
                          onChange={(e) => setNextPriority(e.target.value)}
                          className="w-full h-11 px-3 rounded-[8px] border border-[#94A3B8] bg-white text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#234DE0]"
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="critical">Critical</option>
                        </select>
                      </div>

                      <div>
                        <label htmlFor="case-assignee" className="block font-bold text-[#0F172A] mb-1.5">
                          Assigned Investigator
                        </label>
                        <select
                          id="case-assignee"
                          value={nextAssignee}
                          onChange={(e) => setNextAssignee(e.target.value)}
                          className="w-full h-11 px-3 rounded-[8px] border border-[#94A3B8] bg-white text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#234DE0]"
                        >
                          <option value="">Keep current / Unassigned</option>
                          {assignees.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.full_name} ({a.role})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="case-resolution" className="block font-bold text-[#0F172A] mb-1.5">
                        Resolution Summary
                      </label>
                      <input
                        id="case-resolution"
                        type="text"
                        value={resolutionText}
                        onChange={(e) => setResolutionText(e.target.value)}
                        placeholder="Final outcome rationale..."
                        className="w-full h-11 px-3.5 rounded-[8px] border border-[#94A3B8] bg-white text-sm text-[#0F172A] placeholder-[#475569] focus:outline-none focus:border-[#234DE0]"
                      />
                    </div>

                    <div>
                      <label htmlFor="case-note" className="block font-bold text-[#0F172A] mb-1.5">
                        Append Analyst Note
                      </label>
                      <textarea
                        id="case-note"
                        rows={2}
                        value={newNote}
                        onChange={(e) => setNewNote(e.target.value)}
                        placeholder="Record device verification, merchant contact, or escalation details..."
                        className="w-full p-3.5 rounded-[8px] border border-[#94A3B8] bg-white text-sm text-[#0F172A] placeholder-[#475569] focus:outline-none focus:border-[#234DE0]"
                      />
                    </div>

                    <Button
                      type="submit"
                      size="lg"
                      loading={saving}
                      leftIcon={<MessageSquarePlus className="w-4 h-4" />}
                    >
                      Save Case Update
                    </Button>
                  </form>
                )}
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
