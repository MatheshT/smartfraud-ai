import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  Plus,
  Save,
  Search,
  ShieldAlert,
  Sliders,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { downloadCsv } from "../lib/exportCsv";
import type { AnalyticsOverview, MerchantItem, RiskRuleItem } from "../types/api";
import { RiskLevelBadge, StatusBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Input, Select } from "../components/ui/Input";
import { Drawer, Modal } from "../components/ui/Modal";
import { DataTableContainer } from "../components/ui/Table";
import { useToast } from "../components/ui/Toast";
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from "../components/StateViews";

export const MerchantsPage: React.FC = () => {
  const { user } = useAuth();
  const { pushToast } = useToast();

  const [merchants, setMerchants] = useState<MerchantItem[]>([]);
  const [rules, setRules] = useState<RiskRuleItem[]>([]);
  const [ruleDraftPoints, setRuleDraftPoints] = useState<Record<string, number>>({});
  const [savingRuleId, setSavingRuleId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newMerId, setNewMerId] = useState("mer_demo_gaming");
  const [newMerName, setNewMerName] = useState("Apex Cloud Gaming");
  const [newMerCat, setNewMerCat] = useState("gaming");
  const [newMerTier, setNewMerTier] = useState("medium");
  const [newMerCountry, setNewMerCountry] = useState("IN");

  const [drawerMerchant, setDrawerMerchant] = useState<MerchantItem | null>(null);
  const [drawerAnalytics, setDrawerAnalytics] = useState<AnalyticsOverview | null>(null);
  const [editRiskTier, setEditRiskTier] = useState("medium");
  const [editStatus, setEditStatus] = useState("active");
  const [updatingMerchant, setUpdatingMerchant] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mList, rList] = await Promise.all([api.getMerchants(), api.getRules()]);
      setMerchants(mList);
      setRules(rList);
      const draft: Record<string, number> = {};
      rList.forEach((r) => {
        draft[r.id] = r.points;
      });
      setRuleDraftPoints(draft);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load merchants & rules.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openMerchantDrawer = async (m: MerchantItem) => {
    setDrawerMerchant(m);
    setEditRiskTier(m.risk_tier);
    setEditStatus(m.status);
    setDrawerAnalytics(null);
    try {
      const ov = await api.getAnalyticsOverview({ merchantId: m.id });
      setDrawerAnalytics(ov);
    } catch {
      setDrawerAnalytics(null);
    }
  };

  const handleSaveMerchantGovernance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawerMerchant) return;
    setUpdatingMerchant(true);
    setError(null);
    try {
      const updated = await api.updateMerchant(drawerMerchant.id, {
        risk_tier: editRiskTier,
        status: editStatus,
      });
      setDrawerMerchant(updated);
      setMerchants((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      const msg = `Updated ${updated.name}: tier=${updated.risk_tier.toUpperCase()}, status=${updated.status}.`;
      setSuccess(msg);
      pushToast("success", msg);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update merchant governance.");
    } finally {
      setUpdatingMerchant(false);
    }
  };

  const handleToggleRule = async (rule: RiskRuleItem) => {
    setSavingRuleId(rule.id);
    setError(null);
    try {
      const updated = await api.updateRule(rule.id, { enabled: !rule.enabled });
      setRules((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      const msg = `Rule ${updated.id} ${updated.enabled ? "enabled" : "disabled"}.`;
      setSuccess(msg);
      pushToast("success", msg);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update rule.");
    } finally {
      setSavingRuleId(null);
    }
  };

  const handleSaveRulePoints = async (rule: RiskRuleItem) => {
    const nextPoints = Number(ruleDraftPoints[rule.id] ?? rule.points);
    if (!Number.isFinite(nextPoints) || nextPoints < 1 || nextPoints > 100) {
      setError("Rule weight must be between 1 and 100 points.");
      return;
    }
    setSavingRuleId(rule.id);
    setError(null);
    try {
      const updated = await api.updateRule(rule.id, { points: nextPoints });
      setRules((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setRuleDraftPoints((prev) => ({ ...prev, [updated.id]: updated.points }));
      const msg = `Updated weight for ${updated.name} to +${updated.points} pts.`;
      setSuccess(msg);
      pushToast("success", msg);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to tune rule points.");
    } finally {
      setSavingRuleId(null);
    }
  };

  const handleCreateMerchant = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createMerchant({
        id: newMerId.trim(),
        name: newMerName.trim(),
        category: newMerCat,
        risk_tier: newMerTier,
        status: "active",
        country: newMerCountry.trim().toUpperCase() || "IN",
      });
      setShowCreateModal(false);
      setSuccess(`Created merchant tenant '${newMerId}'.`);
      pushToast("success", `Merchant '${newMerId}' created.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create merchant.");
    }
  };

  const handleExportGovernanceCsv = () => {
    downloadCsv(
      "smartfraud-governance-policy-report.csv",
      [
        "Entity Type",
        "ID",
        "Name",
        "Category / Severity",
        "Status",
        "Risk Tier / Points",
        "Transactions / Params",
        "Flagged",
      ],
      [
        ...merchants.map((m) => [
          "MERCHANT_TENANT",
          m.id,
          m.name,
          `${m.category} (${m.country})`,
          m.status,
          m.risk_tier,
          m.transaction_count,
          m.flagged_count,
        ]),
        ...rules.map((r) => [
          "RISK_RULE",
          r.id,
          r.name,
          r.severity,
          r.enabled ? "enabled" : "disabled",
          `+${r.points} pts`,
          JSON.stringify(r.config_json),
          "",
        ]),
      ]
    );
    pushToast("success", "Exported tenant & deterministic policy matrix to CSV.");
  };

  const filteredMerchants = merchants.filter((m) => {
    if (statusFilter && m.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeTenants = merchants.filter((m) => m.status === "active").length;
  const highRiskOrSuspended = merchants.filter(
    (m) => m.risk_tier === "high" || m.status === "suspended"
  ).length;
  const enabledRules = rules.filter((r) => r.enabled);
  const totalActivePoints = Math.round(enabledRules.reduce((acc, r) => acc + r.points, 0));

  if (loading) return <LoadingState label="Loading tenant & policy governance console..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="sf-page-title text-[#0F172A]">Merchant Management</h1>
          <p className="text-base text-[#334155] mt-1">
            Tenant-isolated merchant risk governance, tier/status controls, and configurable deterministic policy rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            size="md"
            onClick={handleExportGovernanceCsv}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Export Governance CSV
          </Button>
          {user?.role === "admin" && (
            <Button size="md" onClick={() => setShowCreateModal(true)} leftIcon={<Plus className="w-4 h-4" />}>
              Add Merchant
            </Button>
          )}
        </div>
      </div>

      {/* Governance Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sf-tabular">
        <Card hoverable accent="brand">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Visible Tenants</span>
            <Building2 className="w-5 h-5 text-[#234DE0]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#0F172A] mt-1.5">
            {merchants.length}
          </div>
          <div className="text-xs text-[#334155] mt-0.5">Strict tenant boundary enforced</div>
        </Card>

        <Card hoverable accent="success">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Active Tenants</span>
            <CheckCircle2 className="w-5 h-5 text-[#14532D]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#14532D] mt-1.5">
            {activeTenants}
          </div>
          <div className="text-xs text-[#334155] mt-0.5">
            {merchants.length - activeTenants} monitoring / suspended
          </div>
        </Card>

        <Card hoverable accent="danger">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Elevated Governance</span>
            <ShieldAlert className="w-5 h-5 text-[#991B1B]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#991B1B] mt-1.5">
            {highRiskOrSuspended}
          </div>
          <div className="text-xs text-[#334155] mt-0.5">High-tier or suspended accounts</div>
        </Card>

        <Card hoverable accent="warning">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Active Policy Budget</span>
            <Activity className="w-5 h-5 text-[#B45309]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#0F172A] mt-1.5">
            {enabledRules.length}{" "}
            <span className="text-sm font-semibold text-[#334155]">/ {rules.length}</span>
          </div>
          <div className="text-xs font-mono font-bold text-[#1E3A8A] mt-0.5">
            +{totalActivePoints} max policy pts
          </div>
        </Card>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {success && <SuccessBanner message={success} onDismiss={() => setSuccess(null)} />}

      {/* Search & Filter */}
      <div className="flex flex-wrap gap-3 bg-white p-4 rounded-[14px] border border-[#CBD5E1] shadow-card">
        <div className="flex-1 min-w-[220px]">
          <Input
            aria-label="Search merchants"
            leftIcon={<Search className="w-4 h-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by merchant name, ID, or category..."
          />
        </div>
        <Select
          aria-label="Filter merchants by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { value: "", label: "All Account Statuses" },
            { value: "active", label: "Active" },
            { value: "monitoring", label: "Monitoring" },
            { value: "suspended", label: "Suspended" },
          ]}
        />
      </div>

      {/* Merchant Cards */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
          <Building2 className="w-5 h-5 text-[#234DE0]" />
          <h2>Visible Merchant Tenants ({filteredMerchants.length})</h2>
        </div>

        {filteredMerchants.length === 0 ? (
          <EmptyState
            title="No merchants match your filters"
            description="Adjust the search or status filter."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sf-tabular">
            {filteredMerchants.map((m) => {
              const flagRate =
                m.transaction_count > 0
                  ? Math.round((m.flagged_count / m.transaction_count) * 100)
                  : 0;
              const accentMode =
                m.status === "suspended"
                  ? "danger"
                  : m.risk_tier === "high" || m.status === "monitoring"
                    ? "warning"
                    : "brand";
              return (
                <Card key={m.id} hoverable accent={accentMode} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-[#1E3A8A] font-bold break-all">
                      {m.id}
                    </span>
                    <StatusBadge status={m.status} />
                  </div>
                  <div>
                    <div className="text-lg font-extrabold font-heading text-[#0F172A]">
                      {m.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#334155] mt-1">
                      <span>
                        {m.category} • {m.country}
                      </span>
                      <RiskLevelBadge level={m.risk_tier} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-mono text-[#334155]">
                      <span>Flag Rate</span>
                      <span className="font-bold text-[#0F172A]">{flagRate}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#DC2626]"
                        style={{ width: `${Math.min(100, flagRate)}%` }}
                      />
                    </div>
                  </div>
                  <div className="pt-3 border-t border-[#CBD5E1] flex items-center justify-between text-xs font-mono">
                    <span className="text-[#334155]">
                      Tx: <strong className="text-[#0F172A]">{m.transaction_count}</strong>
                    </span>
                    <span className="text-[#991B1B] font-bold">
                      Flagged: <strong>{m.flagged_count}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => openMerchantDrawer(m)}
                      className="inline-flex items-center gap-1 text-[#1E3A8A] font-sans font-bold hover:underline"
                    >
                      <Eye className="w-4 h-4" />
                      {user?.role === "admin" ? "Govern" : "Details"}
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Deterministic Rules Policy Table */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
            <Sliders className="w-5 h-5 text-[#234DE0]" />
            <h2>Deterministic Policy Rules ({rules.length})</h2>
          </div>
          {user?.role !== "admin" && (
            <span className="text-xs font-mono text-[#334155]">
              Read-only policy view (Admin required to toggle or tune weights)
            </span>
          )}
        </div>

        <DataTableContainer>
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A]">
                <th className="py-3.5 px-4 font-bold">Rule &amp; Threshold Parameters</th>
                <th className="py-3.5 px-3 font-bold">Severity</th>
                <th className="py-3.5 px-3 font-bold">Weight Tuning</th>
                <th className="py-3.5 px-3 font-bold">Status</th>
                {user?.role === "admin" && <th className="py-3.5 px-4 font-bold text-right">Controls</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]">
              {rules.map((r) => {
                const draftVal = ruleDraftPoints[r.id] ?? r.points;
                const weightDirty = Number(draftVal) !== r.points;
                const paramEntries = Object.entries(r.config_json || {});
                return (
                  <tr key={r.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#0F172A]">{r.name}</span>
                        <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#F1F5F9] text-[#334155] border border-[#CBD5E1]">
                          {r.id}
                        </span>
                      </div>
                      <div className="text-xs text-[#334155] mt-1">{r.description}</div>
                      {paramEntries.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {paramEntries.map(([k, v]) => (
                            <span
                              key={k}
                              className="px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-[#E8EFFF] text-[#1E3A8A] border border-[#93C5FD]"
                            >
                              {k}: {String(v)}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <RiskLevelBadge level={r.severity} />
                    </td>
                    <td className="py-3.5 px-3 sf-tabular">
                      {user?.role === "admin" ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            max={100}
                            step={1}
                            aria-label={`Weight points for ${r.name}`}
                            value={draftVal}
                            onChange={(e) =>
                              setRuleDraftPoints((prev) => ({
                                ...prev,
                                [r.id]: Number(e.target.value),
                              }))
                            }
                            className="w-20 h-9 px-2.5 rounded-[8px] border border-[#94A3B8] font-mono text-sm font-bold text-[#0F172A] bg-white focus:outline-none focus:border-[#234DE0]"
                          />
                          {weightDirty && (
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={savingRuleId === r.id}
                              onClick={() => void handleSaveRulePoints(r)}
                              leftIcon={<Save className="w-3.5 h-3.5" />}
                            >
                              Save
                            </Button>
                          )}
                        </div>
                      ) : (
                        <span className="font-mono font-bold text-[#0F172A]">+{r.points} pts</span>
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <StatusBadge status={r.enabled ? "active" : "suspended"} />
                    </td>
                    {user?.role === "admin" && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <Button
                          variant="outline"
                          size="sm"
                          loading={savingRuleId === r.id}
                          onClick={() => void handleToggleRule(r)}
                        >
                          {r.enabled ? "Disable" : "Enable"}
                        </Button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </DataTableContainer>
      </section>

      {/* Merchant Detail & Governance Controls Drawer */}
      <Drawer
        open={Boolean(drawerMerchant)}
        onClose={() => setDrawerMerchant(null)}
        title={drawerMerchant?.name || "Merchant Detail"}
        subtitle={drawerMerchant?.id}
      >
        {drawerMerchant && (
          <div className="space-y-5 text-sm">
            <div className="p-4 rounded-[12px] bg-[#F8FAFC] border border-[#CBD5E1] grid grid-cols-2 gap-3 sf-tabular">
              <div>
                <span className="text-[#334155]">Category / Country</span>
                <div className="font-bold text-[#0F172A] mt-0.5">
                  {drawerMerchant.category} ({drawerMerchant.country})
                </div>
              </div>
              <div>
                <span className="text-[#334155]">Status &amp; Risk Tier</span>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={drawerMerchant.status} />
                  <RiskLevelBadge level={drawerMerchant.risk_tier} />
                </div>
              </div>
              <div>
                <span className="text-[#334155]">Transactions</span>
                <div className="font-extrabold text-base text-[#0F172A] mt-0.5">
                  {drawerMerchant.transaction_count}
                </div>
              </div>
              <div>
                <span className="text-[#334155]">Flagged</span>
                <div className="font-extrabold text-base text-[#991B1B] mt-0.5">
                  {drawerMerchant.flagged_count}
                </div>
              </div>
            </div>

            {drawerAnalytics && (
              <div className="p-4 rounded-[12px] bg-white border border-[#CBD5E1] space-y-2.5 sf-tabular">
                <div className="font-bold text-[#0F172A]">Tenant Portfolio Breakdown</div>
                <div className="flex justify-between text-[#334155]">
                  <span>Mean Risk Score</span>
                  <strong className="text-[#0F172A]">{drawerAnalytics.avg_risk_score} / 100</strong>
                </div>
                <div className="flex justify-between text-[#334155]">
                  <span>Open Alerts</span>
                  <strong className="text-[#0F172A]">{drawerAnalytics.open_alerts}</strong>
                </div>
                <div className="flex justify-between text-[#334155]">
                  <span>Total Volume Analyzed</span>
                  <strong className="text-[#0F172A]">
                    ₹{drawerAnalytics.total_amount_analyzed.toLocaleString()}
                  </strong>
                </div>
                <div className="flex justify-between text-[#334155]">
                  <span>Exposed Flagged Volume</span>
                  <strong className="text-[#991B1B]">
                    ₹{(drawerAnalytics.flagged_volume_at_risk ?? 0).toLocaleString()}
                  </strong>
                </div>
              </div>
            )}

            {user?.role === "admin" && (
              <form
                onSubmit={handleSaveMerchantGovernance}
                className="p-4 rounded-[12px] bg-[#E8EFFF] border border-[#93C5FD] space-y-3.5"
              >
                <div className="font-bold text-[#1E3A8A]">
                  Tenant Risk Tier &amp; Account Controls (Admin)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Select
                    label="Risk Tier"
                    value={editRiskTier}
                    onChange={(e) => setEditRiskTier(e.target.value)}
                    className="w-full"
                    options={[
                      { value: "low", label: "Low" },
                      { value: "medium", label: "Medium" },
                      { value: "high", label: "High" },
                    ]}
                  />
                  <Select
                    label="Account Status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full"
                    options={[
                      { value: "active", label: "Active" },
                      { value: "monitoring", label: "Monitoring" },
                      { value: "suspended", label: "Suspended" },
                    ]}
                  />
                </div>
                <Button type="submit" loading={updatingMerchant} className="w-full">
                  Apply Tenant Governance Update
                </Button>
              </form>
            )}
          </div>
        )}
      </Drawer>

      {/* Admin Create Merchant Modal */}
      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Add New Merchant Tenant"
        subtitle="Creates an isolated merchant workspace."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateMerchant} className="space-y-4">
          <Input
            label="Merchant ID (mer_*)"
            required
            pattern="^mer_[a-z0-9_]+$"
            value={newMerId}
            onChange={(e) => setNewMerId(e.target.value)}
          />
          <Input
            label="Business Name"
            required
            value={newMerName}
            onChange={(e) => setNewMerName(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Category"
              value={newMerCat}
              onChange={(e) => setNewMerCat(e.target.value)}
              className="w-full"
              options={[
                { value: "ecommerce_retail", label: "ecommerce_retail" },
                { value: "digital_goods", label: "digital_goods" },
                { value: "travel_booking", label: "travel_booking" },
                { value: "gaming", label: "gaming" },
                { value: "saas_b2b", label: "saas_b2b" },
              ]}
            />
            <Select
              label="Initial Risk Tier"
              value={newMerTier}
              onChange={(e) => setNewMerTier(e.target.value)}
              className="w-full"
              options={[
                { value: "low", label: "Low" },
                { value: "medium", label: "Medium" },
                { value: "high", label: "High" },
              ]}
            />
          </div>
          <Input
            label="Country Code (ISO-2)"
            maxLength={4}
            value={newMerCountry}
            onChange={(e) => setNewMerCountry(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Merchant</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
