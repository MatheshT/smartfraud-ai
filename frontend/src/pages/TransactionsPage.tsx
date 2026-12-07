import React, { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Activity, Download, ExternalLink, Plus, Search, ShieldAlert, TrendingUp } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { downloadCsv } from "../lib/exportCsv";
import type { TransactionDetail, TransactionSummary } from "../types/api";
import { DecisionBadge, RiskLevelBadge, SyntheticBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Input, Select } from "../components/ui/Input";
import { Drawer, Modal } from "../components/ui/Modal";
import { DataTableContainer, Pagination } from "../components/ui/Table";
import { useToast } from "../components/ui/Toast";
import { AiExplanationPanel } from "../components/AiExplanationPanel";
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from "../components/StateViews";

function barColor(level: string) {
  if (level === "critical") return "#DC2626";
  if (level === "high") return "#EA580C";
  if (level === "medium") return "#D97706";
  return "#16A34A";
}

export const TransactionsPage: React.FC = () => {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const [searchParams] = useSearchParams();

  const [items, setItems] = useState<TransactionSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [riskLevel, setRiskLevel] = useState("");
  const [decision, setDecision] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [sortBy, setSortBy] = useState("event_timestamp");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [drawerTx, setDrawerTx] = useState<TransactionDetail | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formState, setFormState] = useState({
    external_tx_id: `SYN-MAN-${Math.floor(1000 + Math.random() * 9000)}`,
    merchant_id: user?.merchant_id || "mer_nova_retail",
    amount: 42500,
    currency: "INR",
    payment_method_category: "card_tokenized",
    merchant_category: "digital_goods",
    is_international: true,
    device_trust_score: 0.19,
    device_is_new: true,
    ip_risk_score: 0.86,
    geo_distance_km: 1450,
    geo_velocity_kmh: 1120,
    tx_count_1h: 5,
    tx_count_24h: 7,
    avg_amount_30d: 2100,
    account_age_days: 10,
    failed_attempts_1h: 3,
    sanitized_note: "Manual synthetic sandbox risk test",
  });

  useEffect(() => {
    const q = searchParams.get("search");
    if (q !== null) setSearch(q);
  }, [searchParams]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getTransactions({
        page,
        page_size: 15,
        search: search.trim() || undefined,
        risk_level: riskLevel || undefined,
        decision: decision || undefined,
        payment_method: paymentMethod || undefined,
        sort_by: sortBy,
        sort_order: "desc",
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load transactions.");
    } finally {
      setLoading(false);
    }
  }, [page, search, riskLevel, decision, paymentMethod, sortBy]);

  useEffect(() => {
    load();
  }, [load]);

  const openQuickDrawer = async (txId: string) => {
    setDrawerLoading(true);
    try {
      const detail = await api.getTransactionDetail(txId);
      setDrawerTx(detail);
    } catch (err) {
      pushToast("error", err instanceof ApiError ? err.message : "Could not load transaction detail.");
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleAnalyzeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.analyzeTransaction({
        ...formState,
        event_timestamp: new Date().toISOString(),
        device_id_hash: "dev_manual_sandbox_01",
        amount_sum_24h: formState.amount * 1.4,
        is_synthetic: true,
        scenario_tag: "manual_sandbox_input",
      });
      setShowModal(false);
      const msg = `Scored ${created.external_tx_id}: ${created.assessment.risk_score}/100 (${created.assessment.decision.toUpperCase()})`;
      setSuccess(msg);
      pushToast("success", msg);
      setFormState((prev) => ({
        ...prev,
        external_tx_id: `SYN-MAN-${Math.floor(1000 + Math.random() * 9000)}`,
      }));
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to analyze synthetic event.");
    } finally {
      setSubmitting(false);
    }
  };

  const flaggedOnPage = items.filter((i) => i.decision === "flag").length;
  const maxScoreOnPage =
    items.length > 0 ? Math.max(...items.map((i) => i.risk_score)) : 0;

  const handleExportCsv = () => {
    if (items.length === 0) return;
    downloadCsv(
      `transactions-page-${page}.csv`,
      [
        "Transaction ID",
        "External ID",
        "Merchant ID",
        "Amount",
        "Currency",
        "Event Timestamp",
        "Risk Score",
        "Risk Level",
        "Decision",
        "Payment Method",
        "Synthetic",
        "Primary Reason",
      ],
      items.map((tx) => [
        tx.id,
        tx.external_tx_id,
        tx.merchant_id,
        tx.amount,
        tx.currency,
        tx.event_timestamp,
        tx.risk_score,
        tx.risk_level,
        tx.decision,
        tx.payment_method_category,
        tx.is_synthetic ? "SYNTHETIC" : "SANDBOX",
        tx.primary_reason,
      ])
    );
    pushToast("success", `Exported ${items.length} transaction row(s) with formula-safe CSV.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col 2xl:flex-row 2xl:items-center 2xl:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="sf-page-title text-[#0F172A]">Transaction Explorer</h1>
          <p className="text-base text-[#334155] mt-1">
            Inspect analyzed synthetic events, hybrid risk scores, rule triggers, and AI investigation summaries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            size="md"
            onClick={handleExportCsv}
            disabled={items.length === 0}
            leftIcon={<Download className="w-4 h-4" />}
          >
            Export CSV
          </Button>
          {user?.role !== "viewer" && (
            <Button size="md" onClick={() => setShowModal(true)} leftIcon={<Plus className="w-4 h-4" />}>
              Analyze Synthetic Event
            </Button>
          )}
        </div>
      </div>

      {/* Quick Explorer Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sf-tabular">
        <Card hoverable accent="brand">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Matching Transactions</span>
            <Activity className="w-5 h-5 text-[#234DE0]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#0F172A] mt-1.5">{total}</div>
          <div className="text-xs text-[#334155] mt-0.5">
            Click any row to open quick evidence drawer
          </div>
        </Card>

        <Card hoverable accent="danger">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Flagged on Current Page</span>
            <ShieldAlert className="w-5 h-5 text-[#991B1B]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#991B1B] mt-1.5">
            {flaggedOnPage}{" "}
            <span className="text-sm font-semibold text-[#334155]">/ {items.length} shown</span>
          </div>
          <div className="text-xs text-[#334155] mt-0.5">High-risk FLAG recommendation</div>
        </Card>

        <Card hoverable accent="warning">
          <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
            <span>Peak Score Shown</span>
            <TrendingUp className="w-5 h-5 text-[#B45309]" />
          </div>
          <div className="text-3xl font-extrabold font-heading text-[#0F172A] mt-1.5">
            {maxScoreOnPage}{" "}
            <span className="text-sm font-semibold text-[#334155]">/ 100</span>
          </div>
          <div className="text-xs text-[#334155] mt-0.5">Combined rules + calibrated ML</div>
        </Card>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {success && <SuccessBanner message={success} onDismiss={() => setSuccess(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3 bg-white p-4 rounded-[14px] border border-[#CBD5E1] shadow-card">
        <div className="sm:col-span-2 lg:col-span-3 2xl:col-span-2">
          <Input
            aria-label="Search transactions by ID"
            leftIcon={<Search className="w-4 h-4" />}
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search external or internal tx ID..."
          />
        </div>

        <Select
          aria-label="Filter by risk level"
          value={riskLevel}
          onChange={(e) => {
            setPage(1);
            setRiskLevel(e.target.value);
          }}
          className="w-full"
          options={[
            { value: "", label: "All Levels" },
            { value: "critical", label: "Critical" },
            { value: "high", label: "High" },
            { value: "medium", label: "Medium" },
            { value: "low", label: "Low" },
          ]}
        />

        <Select
          aria-label="Filter by decision"
          value={decision}
          onChange={(e) => {
            setPage(1);
            setDecision(e.target.value);
          }}
          className="w-full"
          options={[
            { value: "", label: "All Statuses" },
            { value: "flag", label: "Flag" },
            { value: "review", label: "Review" },
            { value: "allow", label: "Allow" },
          ]}
        />

        <Select
          aria-label="Filter by payment method"
          value={paymentMethod}
          onChange={(e) => {
            setPage(1);
            setPaymentMethod(e.target.value);
          }}
          className="w-full"
          options={[
            { value: "", label: "All Methods" },
            { value: "upi", label: "UPI" },
            { value: "card_tokenized", label: "Card Token" },
            { value: "netbanking", label: "Netbanking" },
            { value: "wallet", label: "Wallet" },
          ]}
        />

        <Select
          aria-label="Sort transactions"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="w-full"
          options={[
            { value: "event_timestamp", label: "Newest" },
            { value: "risk_score", label: "High Score" },
            { value: "amount", label: "High Amount" },
          ]}
        />
      </div>

      {loading ? (
        <LoadingState label="Querying transactions..." />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching transactions"
          description="Try clearing search filters or generate synthetic events in Demo Simulator."
        />
      ) : (
        <DataTableContainer>
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A]">
                <th className="py-3 px-2.5 font-bold">Transaction / Tenant</th>
                <th className="py-3 px-2 font-bold">Amount &amp; Time</th>
                <th className="py-3 px-2 font-bold">Score</th>
                <th className="py-3 px-2 font-bold">Level</th>
                <th className="py-3 px-2 font-bold hidden 2xl:table-cell">Reason</th>
                <th className="py-3 px-2 font-bold">Decision</th>
                <th className="py-3 px-2.5 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#CBD5E1]">
              {items.map((tx) => {
                const reasonText =
                  tx.primary_reason || `Prob ${(tx.fraud_probability * 100).toFixed(1)}%`;
                return (
                  <tr
                    key={tx.id}
                    className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    onClick={() => openQuickDrawer(tx.id)}
                  >
                    <td className="py-3 px-2.5">
                      <div className="font-mono font-bold text-[#0F172A] flex items-center gap-1.5 whitespace-nowrap">
                        <span>{tx.external_tx_id}</span>
                        <SyntheticBadge isSynthetic={tx.is_synthetic} />
                      </div>
                      <div className="text-xs font-mono font-semibold text-[#334155] mt-0.5 whitespace-nowrap">
                        {tx.merchant_id} •{" "}
                        <span className="uppercase">{tx.payment_method_category}</span>
                      </div>
                    </td>
                    <td className="py-3 px-2 whitespace-nowrap">
                      <div className="font-bold text-[#0F172A] sf-tabular">
                        {tx.currency} {tx.amount.toLocaleString()}
                      </div>
                      <div className="text-xs text-[#334155] mt-0.5">
                        {new Date(tx.event_timestamp).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                    </td>
                    <td className="py-3 px-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-extrabold text-[#0F172A] sf-tabular">
                          {tx.risk_score}
                        </span>
                        <div className="w-7 h-2 rounded-full bg-[#E2E8F0] overflow-hidden hidden xl:block">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, tx.risk_score)}%`,
                              backgroundColor: barColor(tx.risk_level),
                            }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-2">
                      <RiskLevelBadge level={tx.risk_level} />
                    </td>
                    <td className="py-3 px-2 hidden 2xl:table-cell text-[#1E293B]">
                      <span title={reasonText} className="block max-w-[140px] truncate">
                        {reasonText}
                      </span>
                    </td>
                    <td className="py-3 px-2">
                      <DecisionBadge decision={tx.decision} />
                    </td>
                    <td
                      className="py-3 px-2.5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Link
                        to={`/transactions/${tx.id}`}
                        className="inline-flex items-center gap-1 text-[#1E3A8A] font-bold hover:underline"
                      >
                        Inspect →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <Pagination
            page={page}
            pageSize={15}
            total={total}
            onPageChange={setPage}
            itemLabel="transactions"
          />
        </DataTableContainer>
      )}

      <Drawer
        open={Boolean(drawerTx) || drawerLoading}
        onClose={() => setDrawerTx(null)}
        title={drawerTx ? `Transaction ${drawerTx.external_tx_id}` : "Loading Transaction..."}
        subtitle={
          drawerTx
            ? `Model ${drawerTx.assessment.model_version} • ${drawerTx.merchant_id}`
            : undefined
        }
      >
        {drawerLoading ? (
          <LoadingState label="Loading evidence..." />
        ) : (
          drawerTx && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-extrabold font-heading text-[#0F172A]">
                    {drawerTx.assessment.risk_score} / 100
                  </span>
                  <RiskLevelBadge level={drawerTx.assessment.risk_level} />
                  <DecisionBadge decision={drawerTx.assessment.decision} />
                </div>
                <Link to={`/transactions/${drawerTx.id}`}>
                  <Button
                    variant="outline"
                    size="sm"
                    rightIcon={<ExternalLink className="w-4 h-4" />}
                  >
                    Open Full Page
                  </Button>
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm p-4 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1]">
                <div>
                  <div className="text-[#334155]">Fraud Probability</div>
                  <div className="font-bold text-[#1E3A8A] text-base mt-0.5">
                    {(drawerTx.assessment.fraud_probability * 100).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-[#334155]">Anomaly Score (IsoForest)</div>
                  <div className="font-bold text-[#0F172A] text-base mt-0.5">
                    {drawerTx.assessment.anomaly_score.toFixed(3)}
                  </div>
                </div>
                <div>
                  <div className="text-[#334155]">Amount</div>
                  <div className="font-bold text-[#0F172A]">
                    {drawerTx.currency} {drawerTx.amount.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[#334155]">Velocity / IP Risk</div>
                  <div className="font-bold text-[#0F172A]">
                    {drawerTx.tx_count_1h} tx/1h • IP {drawerTx.ip_risk_score.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#1E3A8A]">
                  Rule Matches ({drawerTx.assessment.rule_matches.length})
                </h3>
                {drawerTx.assessment.rule_matches.length === 0 ? (
                  <p className="text-sm text-[#334155]">No deterministic rules triggered.</p>
                ) : (
                  drawerTx.assessment.rule_matches.map((rm) => (
                    <div
                      key={rm.rule_id}
                      className="p-3.5 rounded-[10px] border border-[#CBD5E1] bg-white text-sm"
                    >
                      <div className="flex justify-between font-bold text-[#0F172A]">
                        <span>{rm.rule_name}</span>
                        <span className="font-mono text-[#991B1B]">+{rm.points} pts</span>
                      </div>
                      <p className="text-[#334155] mt-1">{rm.reason}</p>
                    </div>
                  ))
                )}
              </div>

              <AiExplanationPanel
                transactionId={drawerTx.id}
                canGenerate={user?.role !== "viewer"}
              />
            </div>
          )
        )}
      </Drawer>

      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title="Submit Synthetic Transaction Event"
        subtitle="Runs deterministic rules and frozen ML scoring without live payment execution."
      >
        <form onSubmit={handleAnalyzeSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <Input
            label="External Tx ID"
            required
            value={formState.external_tx_id}
            onChange={(e) => setFormState({ ...formState, external_tx_id: e.target.value })}
          />
          <Input
            label="Merchant ID"
            required
            disabled={!!user?.merchant_id}
            value={formState.merchant_id}
            onChange={(e) => setFormState({ ...formState, merchant_id: e.target.value })}
          />
          <Input
            label="Amount"
            type="number"
            min={1}
            step="0.01"
            required
            value={formState.amount}
            onChange={(e) => setFormState({ ...formState, amount: Number(e.target.value) })}
          />
          <Select
            label="Payment Method"
            value={formState.payment_method_category}
            onChange={(e) =>
              setFormState({ ...formState, payment_method_category: e.target.value })
            }
            className="w-full"
            options={[
              { value: "upi", label: "UPI" },
              { value: "card_tokenized", label: "Card Tokenized" },
              { value: "netbanking", label: "Netbanking" },
              { value: "wallet", label: "Wallet" },
            ]}
          />
          <Input
            label="IP Risk Score (0–1)"
            type="number"
            min={0}
            max={1}
            step="0.01"
            value={formState.ip_risk_score}
            onChange={(e) => setFormState({ ...formState, ip_risk_score: Number(e.target.value) })}
          />
          <Input
            label="Device Trust Score (0–1)"
            type="number"
            min={0}
            max={1}
            step="0.01"
            value={formState.device_trust_score}
            onChange={(e) =>
              setFormState({ ...formState, device_trust_score: Number(e.target.value) })
            }
          />
          <Input
            label="1h Velocity Count"
            type="number"
            min={0}
            value={formState.tx_count_1h}
            onChange={(e) => setFormState({ ...formState, tx_count_1h: Number(e.target.value) })}
          />
          <Input
            label="Failed Attempts (1h)"
            type="number"
            min={0}
            value={formState.failed_attempts_1h}
            onChange={(e) =>
              setFormState({ ...formState, failed_attempts_1h: Number(e.target.value) })
            }
          />

          <div className="sm:col-span-2 flex flex-wrap items-center gap-6 py-1">
            <label className="inline-flex items-center gap-2 font-bold text-[#0F172A]">
              <input
                type="checkbox"
                checked={formState.device_is_new}
                onChange={(e) => setFormState({ ...formState, device_is_new: e.target.checked })}
                className="w-4 h-4 accent-[#234DE0]"
              />
              New / Unrecognized Device
            </label>
            <label className="inline-flex items-center gap-2 font-bold text-[#0F172A]">
              <input
                type="checkbox"
                checked={formState.is_international}
                onChange={(e) =>
                  setFormState({ ...formState, is_international: e.target.checked })
                }
                className="w-4 h-4 accent-[#234DE0]"
              />
              International Checkout
            </label>
          </div>

          <div className="sm:col-span-2">
            <Input
              label="Sanitized Note (No Card / PAN)"
              value={formState.sanitized_note}
              onChange={(e) => setFormState({ ...formState, sanitized_note: e.target.value })}
            />
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2.5 pt-2">
            <Button variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Run Risk Engine
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
