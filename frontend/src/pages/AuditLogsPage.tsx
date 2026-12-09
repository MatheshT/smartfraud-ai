import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Copy,
  Download,
  Eye,
  Lock,
  Search,
  ShieldCheck,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { downloadCsv } from "../lib/exportCsv";
import type { AuditLogItem, AuditLogsResponse } from "../types/api";
import { StatusBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Input, Select } from "../components/ui/Input";
import { Drawer } from "../components/ui/Modal";
import { DataTableContainer, Pagination } from "../components/ui/Table";
import { useToast } from "../components/ui/Toast";
import { EmptyState, ErrorBanner, LoadingState } from "../components/StateViews";

export const AuditLogsPage: React.FC = () => {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const [data, setData] = useState<AuditLogsResponse | null>(null);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inspectedItem, setInspectedItem] = useState<AuditLogItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAuditLogs({
        search: search.trim() || undefined,
        action: actionFilter.trim() || undefined,
        outcome: outcomeFilter || undefined,
        page,
        page_size: 25,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [search, actionFilter, outcomeFilter, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExportCsv = () => {
    if (!data || data.items.length === 0) return;
    downloadCsv(
      `audit-logs-page-${page}.csv`,
      [
        "Seq No",
        "Timestamp",
        "Actor Email",
        "Actor Role",
        "Merchant ID",
        "Action",
        "Resource Type",
        "Resource ID",
        "Outcome",
        "Entry Hash",
      ],
      data.items.map((item) => [
        item.seq_no,
        item.created_at,
        item.actor_email || "anonymous",
        item.actor_role || "",
        item.merchant_id || "",
        item.action,
        item.resource_type,
        item.resource_id || "",
        item.outcome,
        item.entry_hash,
      ])
    );
    pushToast("success", `Exported ${data.items.length} audit entry row(s) with formula-safe CSV.`);
  };

  const handleCopyHash = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      pushToast("success", `${label} copied to clipboard.`);
    } catch {
      pushToast("info", "Clipboard unavailable in current browser context.");
    }
  };

  const deniedOrErrorCount = data
    ? data.items.filter((item) => item.outcome === "denied" || item.outcome === "error").length
    : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="sf-page-title text-[#0F172A]">Audit Logs</h1>
          <p className="text-base text-[#334155] mt-1">
            Append-only SHA-256 hash-chained compliance ledger across auth, policy changes, scoring, cases, and AI synthesis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {data && (
            <span
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-mono font-bold border ${
                data.chain_valid
                  ? "bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]"
                  : "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]"
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              Hash Chain: {data.chain_valid ? "VERIFIED" : "BROKEN"} ({data.chain_verified_entries} entries)
            </span>
          )}
          <Button
            variant="secondary"
            size="md"
            onClick={handleExportCsv}
            disabled={!data || data.items.length === 0}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Export CSV
          </Button>
        </div>
      </div>

      {/* Compliance Summary Cards */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4 sf-tabular">
          <Card hoverable accent={data.chain_valid ? "success" : "danger"}>
            <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
              <span>Chain Integrity</span>
              <ShieldCheck className={`w-5 h-5 ${data.chain_valid ? "text-[#14532D]" : "text-[#991B1B]"}`} />
            </div>
            <div
              className={`text-2xl font-extrabold font-heading mt-1.5 ${
                data.chain_valid ? "text-[#14532D]" : "text-[#991B1B]"
              }`}
            >
              {data.chain_valid ? "VERIFIED" : "BROKEN"}
            </div>
            <div className="text-xs font-mono text-[#334155] mt-0.5">
              {data.chain_verified_entries} hashed entries verified
            </div>
          </Card>

          <Card hoverable accent="brand">
            <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
              <span>Matching Events</span>
              <Activity className="w-5 h-5 text-[#234DE0]" />
            </div>
            <div className="text-3xl font-extrabold font-heading text-[#0F172A] mt-1.5">
              {data.total}
            </div>
            <div className="text-xs text-[#334155] mt-0.5">Across selected filters</div>
          </Card>

          <Card hoverable accent="warning">
            <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
              <span>Denied / Errors Shown</span>
              <AlertTriangle className="w-5 h-5 text-[#B45309]" />
            </div>
            <div className="text-3xl font-extrabold font-heading text-[#92400E] mt-1.5">
              {deniedOrErrorCount}
            </div>
            <div className="text-xs text-[#334155] mt-0.5">On current page ({data.items.length} rows)</div>
          </Card>

          <Card hoverable accent="brand">
            <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
              <span>Governance Scope</span>
              <Lock className="w-5 h-5 text-[#234DE0]" />
            </div>
            <div className="text-lg font-extrabold font-mono text-[#0F172A] mt-2 break-all">
              {user?.merchant_id || "Platform-Wide"}
            </div>
            <div className="text-xs text-[#334155] mt-0.5">Append-only audit stream</div>
          </Card>
        </div>
      )}

      {/* Quick Compliance Filter Chips + Filters */}
      <div className="bg-white p-4 rounded-[14px] border border-[#CBD5E1] shadow-card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#334155] mr-1">
            Compliance Focus:
          </span>
          {[
            {
              label: "All Events",
              active: !actionFilter && !outcomeFilter,
              onClick: () => {
                setPage(1);
                setActionFilter("");
                setOutcomeFilter("");
              },
            },
            {
              label: "Auth & RBAC",
              active: actionFilter === "auth",
              onClick: () => {
                setPage(1);
                setActionFilter("auth");
                setOutcomeFilter("");
              },
            },
            {
              label: "Rule Updates",
              active: actionFilter === "rule",
              onClick: () => {
                setPage(1);
                setActionFilter("rule");
                setOutcomeFilter("");
              },
            },
            {
              label: "Case Decisions",
              active: actionFilter === "case",
              onClick: () => {
                setPage(1);
                setActionFilter("case");
                setOutcomeFilter("");
              },
            },
            {
              label: "Denied Only",
              active: outcomeFilter === "denied",
              onClick: () => {
                setPage(1);
                setActionFilter("");
                setOutcomeFilter("denied");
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            aria-label="Search audit logs"
            leftIcon={<Search className="w-4 h-4" />}
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search actor email, resource, or action..."
          />
          <Input
            aria-label="Filter by action prefix"
            value={actionFilter}
            onChange={(e) => {
              setPage(1);
              setActionFilter(e.target.value);
            }}
            placeholder="Action filter (e.g., case.updated)..."
          />
          <Select
            aria-label="Filter by event status"
            value={outcomeFilter}
            onChange={(e) => {
              setPage(1);
              setOutcomeFilter(e.target.value);
            }}
            className="w-full"
            options={[
              { value: "", label: "All Event Statuses" },
              { value: "success", label: "Success" },
              { value: "denied", label: "Denied" },
              { value: "error", label: "Error" },
            ]}
          />
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingState label="Verifying audit chain and loading records..." />
      ) : data && data.items.length === 0 ? (
        <EmptyState
          title="No audit events match your filters"
          description="Try clearing filters to view chronological workspace events."
        />
      ) : (
        data && (
          <>
            <DataTableContainer>
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A]">
                    <th className="py-3 px-3 font-bold">Seq</th>
                    <th className="py-3 px-3 font-bold">Timestamp</th>
                    <th className="py-3 px-3 font-bold">User</th>
                    <th className="py-3 px-3 font-bold">Action</th>
                    <th className="py-3 px-3 font-bold hidden 2xl:table-cell">Resource</th>
                    <th className="py-3 px-3 font-bold">Status</th>
                    <th className="py-3 px-3 font-bold text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#CBD5E1]">
                  {data.items.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => setInspectedItem(item)}
                      className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-3 font-mono font-semibold text-[#334155]">
                        #{item.seq_no}
                      </td>
                      <td className="py-3 px-3 text-xs text-[#334155]">
                        {new Date(item.created_at).toLocaleString()}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-[#0F172A] break-all">
                        {item.actor_email || "anonymous"}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-[#1E3A8A] break-all">
                        {item.action}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-[#1E293B] hidden 2xl:table-cell">
                        {item.resource_type}
                        {item.resource_id ? `:${item.resource_id}` : ""}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge status={item.outcome} />
                      </td>
                      <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setInspectedItem(item)}
                          leftIcon={<Eye className="w-4 h-4" />}
                        >
                          Details
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <Pagination
                page={page}
                pageSize={25}
                total={data.total}
                onPageChange={setPage}
                itemLabel="audit entries"
              />
            </DataTableContainer>

            <div className="flex items-center gap-2 text-xs text-[#334155]">
              <Lock className="w-4 h-4 shrink-0" />
              <span>{data.tamper_resistance_notice}</span>
            </div>
          </>
        )
      )}

      {/* Detailed Event Inspection Drawer */}
      <Drawer
        open={Boolean(inspectedItem)}
        onClose={() => setInspectedItem(null)}
        title={inspectedItem ? `Audit Event #${inspectedItem.seq_no}` : "Audit Event"}
        subtitle={inspectedItem?.action}
      >
        {inspectedItem && (
          <div className="space-y-4 text-sm">
            <div className="p-4 rounded-[12px] bg-[#F8FAFC] border border-[#CBD5E1] space-y-2.5">
              <div className="flex justify-between">
                <span className="text-[#334155]">Actor</span>
                <span className="font-mono font-bold text-[#0F172A]">
                  {inspectedItem.actor_email || "anonymous"} ({inspectedItem.actor_role || "—"})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#334155]">Merchant Tenant</span>
                <span className="font-mono font-medium text-[#0F172A]">
                  {inspectedItem.merchant_id || "PLATFORM"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#334155]">Outcome</span>
                <StatusBadge status={inspectedItem.outcome} />
              </div>
              <div className="flex justify-between">
                <span className="text-[#334155]">Timestamp</span>
                <span className="text-[#0F172A]">
                  {new Date(inspectedItem.created_at).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#334155]">
                Structured Event Details
              </h3>
              <pre className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A] font-mono text-xs overflow-x-auto">
                {JSON.stringify(inspectedItem.details_json, null, 2)}
              </pre>
            </div>

            <div className="space-y-3 pt-2 border-t border-[#CBD5E1]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#334155]">
                  Cryptographic Chain Link
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#E8EFFF] text-[#1E3A8A]">
                  {inspectedItem.seq_no > 1
                    ? `#${inspectedItem.seq_no - 1} → #${inspectedItem.seq_no}`
                    : "GENESIS → #1"}
                </span>
              </div>

              <div className="p-3 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#334155]">Previous Hash</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyHash("Previous hash", inspectedItem.prev_hash)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                </div>
                <div className="font-mono text-xs text-[#1E293B] break-all">
                  {inspectedItem.prev_hash}
                </div>
              </div>

              <div className="p-3 rounded-[10px] bg-[#E8EFFF] border border-[#93C5FD] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1E3A8A]">Entry Hash (SHA-256)</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyHash("Entry hash", inspectedItem.entry_hash)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#1E3A8A] hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                </div>
                <div className="font-mono text-xs font-bold text-[#0F172A] break-all">
                  {inspectedItem.entry_hash}
                </div>
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
};
