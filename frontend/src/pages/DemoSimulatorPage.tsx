import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Play, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { MerchantItem, TransactionDetail } from "../types/api";
import { DecisionBadge, RiskLevelBadge, SyntheticBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Input, Select } from "../components/ui/Input";
import { DataTableContainer } from "../components/ui/Table";
import { useToast } from "../components/ui/Toast";
import { ErrorBanner, SuccessBanner } from "../components/StateViews";

export const DemoSimulatorPage: React.FC = () => {
  const { user } = useAuth();
  const { pushToast } = useToast();

  const [merchants, setMerchants] = useState<MerchantItem[]>([]);
  const [merchantId, setMerchantId] = useState(user?.merchant_id || "mer_nova_retail");
  const [count, setCount] = useState(6);
  const [scenarioMix, setScenarioMix] = useState("balanced");
  const [events, setEvents] = useState<TransactionDetail[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    api
      .getMerchants()
      .then((list) => {
        setMerchants(list);
        if (!user?.merchant_id && list.length > 0) setMerchantId(list[0].id);
      })
      .catch(() => {});
  }, [user]);

  const handleGenerate = async () => {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.demoGenerate({
        merchant_id: user?.merchant_id || merchantId,
        count,
        scenario_mix: scenarioMix,
      });
      setEvents(res.events);
      const msg = `Generated & scored ${res.generated_count} synthetic events for ${res.merchant_id}.`;
      setSuccess(msg);
      pushToast("success", msg);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to generate demo transactions.");
    } finally {
      setBusy(false);
    }
  };

  const handleReplay = async () => {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.demoReplay({
        merchant_id: user?.merchant_id || merchantId,
      });
      setEvents(res.events);
      const msg = `Replayed 6 curated scenarios for ${res.merchant_id}.`;
      setSuccess(msg);
      pushToast("success", msg);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to replay curated stream.");
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.demoReset({
        merchant_id: user?.role === "admin" ? undefined : user?.merchant_id || undefined,
      });
      setEvents([]);
      const msg = `Cleared ${res.deleted_transactions} synthetic transactions, ${res.deleted_alerts} alerts, and ${res.deleted_cases} cases. Audit trail preserved.`;
      setSuccess(msg);
      pushToast("info", "Synthetic demo data cleared; audit trail preserved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to reset demo records.");
    } finally {
      setBusy(false);
    }
  };

  const flagCount = events.filter((e) => e.assessment.decision === "flag").length;
  const reviewCount = events.filter((e) => e.assessment.decision === "review").length;
  const allowCount = events.filter((e) => e.assessment.decision === "allow").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="sf-page-title text-[#0F172A]">Synthetic Demo Simulator &amp; Replay</h1>
        <p className="text-base text-[#334155] mt-1">
          Generate and replay labeled synthetic payment scenarios through the live Risk Engine. Every generated record is marked{" "}
          <code className="font-mono text-[#1E3A8A] font-bold">is_synthetic=true</code>.
        </p>
      </div>

      {error && <ErrorBanner message={error} />}
      {success && <SuccessBanner message={success} onDismiss={() => setSuccess(null)} />}

      <Card className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select
            id="demo-merchant"
            label="Target Merchant Tenant"
            disabled={!!user?.merchant_id}
            value={merchantId}
            onChange={(e) => setMerchantId(e.target.value)}
            className="w-full"
          >
            {merchants.map((m) => (
              <option key={m.id} value={m.id} className="bg-white text-[#0F172A]">
                {m.name} ({m.id})
              </option>
            ))}
          </Select>

          <Select
            id="demo-scenario"
            label="Scenario Mix"
            value={scenarioMix}
            onChange={(e) => setScenarioMix(e.target.value)}
            className="w-full"
            options={[
              { value: "balanced", label: "Balanced Mix (Normal + All Attack Types)" },
              { value: "normal", label: "Routine Normal Traffic" },
              { value: "fraud_velocity_burst", label: "Card / UPI Velocity Burst" },
              { value: "fraud_ato_new_device", label: "Account Takeover (New Device + High IP)" },
              { value: "fraud_geo_impossible", label: "Impossible Geo-Velocity Travel" },
              { value: "fraud_young_cashout", label: "New Account Digital Cash-Out" },
            ]}
          />

          <Input
            id="demo-count"
            label="Batch Count (1–30)"
            type="number"
            min={1}
            max={30}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          />
        </div>

        {user?.role === "viewer" ? (
          <p className="text-sm font-medium text-[#78350F]">
            Viewer accounts cannot generate or reset synthetic transactions.
          </p>
        ) : (
          <div className="flex flex-wrap gap-3 pt-1">
            <Button size="lg" loading={busy} onClick={handleReplay} leftIcon={<Play className="w-4 h-4" />}>
              Replay 6-Scenario Stream
            </Button>

            <Button
              variant="secondary"
              size="lg"
              loading={busy}
              onClick={handleGenerate}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              Generate Synthetic Batch
            </Button>

            <Button
              variant="danger"
              size="lg"
              loading={busy}
              onClick={handleReset}
              leftIcon={<Trash2 className="w-4 h-4" />}
            >
              Reset Synthetic Data
            </Button>
          </div>
        )}
      </Card>

      {events.length > 0 && (
        <div className="space-y-4">
          {/* Quick Outcome Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card>
              <div className="text-sm font-bold text-[#334155]">Safe Allow</div>
              <div className="text-3xl font-extrabold font-heading text-[#14532D] mt-1">
                {allowCount}
              </div>
            </Card>
            <Card>
              <div className="text-sm font-bold text-[#334155]">Analyst Review</div>
              <div className="text-3xl font-extrabold font-heading text-[#78350F] mt-1">
                {reviewCount}
              </div>
            </Card>
            <Card>
              <div className="text-sm font-bold text-[#334155]">High-Risk Flagged</div>
              <div className="text-3xl font-extrabold font-heading text-[#991B1B] mt-1">
                {flagCount}
              </div>
            </Card>
          </div>

          <DataTableContainer>
            <div className="px-5 py-4 border-b border-[#CBD5E1] bg-[#F8FAFC] flex items-center justify-between text-sm font-bold text-[#0F172A]">
              <span>Latest Simulated Stream Output ({events.length} events)</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[#1E3A8A]">
                <RefreshCw className="w-4 h-4" /> Live Risk Engine Results
              </span>
            </div>
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#CBD5E1] bg-[#F1F5F9] text-[#0F172A]">
                  <th className="py-3 px-4 font-bold">Transaction ID</th>
                  <th className="py-3 px-4 font-bold">Scenario Pattern</th>
                  <th className="py-3 px-4 font-bold">Amount</th>
                  <th className="py-3 px-4 font-bold">Risk Score</th>
                  <th className="py-3 px-4 font-bold">Level &amp; Decision</th>
                  <th className="py-3 px-4 font-bold text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CBD5E1]">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2 font-mono font-bold text-[#0F172A]">
                        <span>{ev.external_tx_id}</span>
                        <SyntheticBadge isSynthetic={ev.is_synthetic} />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#334155]">
                      {ev.scenario_tag}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#0F172A] whitespace-nowrap">
                      {ev.currency} {ev.amount.toLocaleString()} ({ev.payment_method_category})
                    </td>
                    <td className="py-3.5 px-4 font-extrabold text-[#0F172A]">
                      {ev.assessment.risk_score}/100
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <RiskLevelBadge level={ev.assessment.risk_level} />
                        <DecisionBadge decision={ev.assessment.decision} />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Link to={`/transactions/${ev.id}`}>
                        <Button variant="outline" size="sm">
                          Inspect
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DataTableContainer>
        </div>
      )}
    </div>
  );
};
