import React, { useEffect, useState } from "react";
import { Bot, Cpu, Lock, ShieldCheck, Sliders, User } from "lucide-react";
import { api, type ReadinessResponse } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  useTheme,
  type FontScaleOption,
  type FontStyleOption,
} from "../lib/theme";
import { StatusBadge } from "../components/ui/Badge";
import { Card } from "../components/ui/Card";
import { Select } from "../components/ui/Input";
import { Tabs } from "../components/ui/Tabs";
import { useToast } from "../components/ui/Toast";

export const SettingsPage: React.FC = () => {
  const { user } = useAuth();
  const { preferences, updatePreferences } = useTheme();
  const { pushToast } = useToast();

  const [tab, setTab] = useState("profile");
  const [health, setHealth] = useState<{
    model_version: string;
    ai_provider_mode: string;
    status: string;
  } | null>(null);
  const [readiness, setReadiness] = useState<ReadinessResponse | null>(null);

  useEffect(() => {
    Promise.allSettled([api.health(), api.ready()]).then(([healthRes, readyRes]) => {
      if (healthRes.status === "fulfilled") setHealth(healthRes.value);
      if (readyRes.status === "fulfilled") setReadiness(readyRes.value);
    });
  }, []);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="sf-page-title text-[#0F172A]">Settings</h1>
        <p className="text-base text-[#334155] mt-1">
          Manage workspace profile, RBAC permissions, notifications, AI provider status, and model configuration.
        </p>
      </div>

      <Tabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: "profile", label: "Profile & Auth" },
          { id: "roles", label: "Roles & Permissions" },
          { id: "workspace", label: "Notifications & Workspace" },
          { id: "ai_model", label: "AI & Model Config" },
        ]}
      />

      {tab === "profile" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Card className="space-y-4">
            <div className="flex items-center gap-2.5">
              <User className="w-5 h-5 text-[#234DE0]" />
              <h2 className="sf-card-title text-[#0F172A]">Account Profile</h2>
            </div>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between py-2.5 border-b border-[#CBD5E1]">
                <dt className="text-[#334155] font-medium">Full Name</dt>
                <dd className="font-bold text-[#0F172A]">{user?.full_name}</dd>
              </div>
              <div className="flex justify-between py-2.5 border-b border-[#CBD5E1]">
                <dt className="text-[#334155] font-medium">Email</dt>
                <dd className="font-mono text-[#0F172A]">{user?.email}</dd>
              </div>
              <div className="flex justify-between py-2.5 border-b border-[#CBD5E1]">
                <dt className="text-[#334155] font-medium">Assigned Role</dt>
                <dd className="uppercase font-mono font-bold text-[#1E3A8A]">{user?.role}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-[#334155] font-medium">Merchant Tenant</dt>
                <dd className="font-mono font-semibold text-[#0F172A]">
                  {user?.merchant_id || "Platform-Wide (Admin)"}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Lock className="w-5 h-5 text-[#234DE0]" />
              <h2 className="sf-card-title text-[#0F172A]">Authentication &amp; Session</h2>
            </div>
            <div className="space-y-3 text-sm text-[#1E293B] leading-relaxed">
              <div className="flex items-center justify-between">
                <span className="font-medium">Token Verification</span>
                <StatusBadge status="active" />
              </div>
              <p>
                Sessions use HS256 signed JWT bearer tokens with unique JTI claims. Signing out immediately writes the token JTI to the server revocation store.
              </p>
              <div className="p-3.5 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1] font-mono text-xs text-[#0F172A]">
                Password Hashing: bcrypt (cost=12) • CORS Allowlist Enforced
              </div>
            </div>
          </Card>
        </div>
      )}

      {tab === "roles" && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#234DE0]" />
            <h2 className="sf-card-title text-[#0F172A]">Role-Based Access Control Matrix</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-[#F1F5F9] border-b border-[#CBD5E1] text-[#0F172A]">
                  <th className="py-3 px-4 font-bold">Capability</th>
                  <th className="py-3 px-4 font-bold">Admin</th>
                  <th className="py-3 px-4 font-bold">Analyst</th>
                  <th className="py-3 px-4 font-bold">Viewer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CBD5E1]">
                {[
                  ["Cross-Merchant Visibility", "Yes", "Tenant Only", "Tenant Only"],
                  ["Analyze & Replay Synthetic Events", "Yes", "Yes", "Read-Only"],
                  ["Triage Alerts & Resolve Cases", "Yes", "Yes", "Read-Only"],
                  ["Invoke AI Risk Assistant", "Yes", "Yes", "Read-Only"],
                  ["Inspect Audit Trail", "Yes", "Tenant Only", "Restricted"],
                  ["Create Merchants & Toggle Rules", "Yes", "No", "No"],
                ].map(([cap, adm, ana, view]) => (
                  <tr key={cap} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-4 font-bold text-[#0F172A]">{cap}</td>
                    <td className="py-3 px-4 font-mono text-[#1E3A8A] font-bold">{adm}</td>
                    <td className="py-3 px-4 font-mono text-[#0F172A]">{ana}</td>
                    <td className="py-3 px-4 font-mono text-[#334155]">{view}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "workspace" && (
        <Card className="space-y-5">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-[#234DE0]" />
            <h2 className="sf-card-title text-[#0F172A]">
              Notification &amp; Workspace Preferences
            </h2>
          </div>

          <div className="space-y-4 text-sm">
            <label className="flex items-center justify-between p-4 rounded-[10px] border border-[#CBD5E1] bg-[#F8FAFC] cursor-pointer">
              <div>
                <div className="font-bold text-[#0F172A]">Critical Alert Toast Notifications</div>
                <div className="text-[#334155]">Show instant action confirmations inside the console</div>
              </div>
              <input
                type="checkbox"
                checked={preferences.criticalPushToast}
                onChange={(e) => {
                  updatePreferences({ criticalPushToast: e.target.checked });
                  pushToast("info", "Workspace notification preference updated.");
                }}
                className="w-5 h-5 accent-[#234DE0]"
              />
            </label>

            <label className="flex items-center justify-between p-4 rounded-[10px] border border-[#CBD5E1] bg-[#F8FAFC] cursor-pointer">
              <div>
                <div className="font-bold text-[#0F172A]">Daily Analyst Summary Digest</div>
                <div className="text-[#334155]">Include resolved case precision metrics in digest</div>
              </div>
              <input
                type="checkbox"
                checked={preferences.emailDigestAlerts}
                onChange={(e) => {
                  updatePreferences({ emailDigestAlerts: e.target.checked });
                  pushToast("info", "Digest preference saved.");
                }}
                className="w-5 h-5 accent-[#234DE0]"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-[10px] border border-[#CBD5E1] bg-[#F8FAFC]">
              <div>
                <div className="font-bold text-[#0F172A]">Default Overview Time Window</div>
                <div className="text-[#334155]">Default range applied on Overview dashboard</div>
              </div>
              <Select
                aria-label="Default overview date window"
                value={preferences.defaultDateWindow}
                onChange={(e) =>
                  updatePreferences({
                    defaultDateWindow: e.target.value as "24h" | "7d" | "30d" | "all",
                  })
                }
                options={[
                  { value: "24h", label: "24 Hours" },
                  { value: "7d", label: "7 Days" },
                  { value: "30d", label: "30 Days" },
                  { value: "all", label: "All Time" },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-[10px] border border-[#CBD5E1] bg-[#F8FAFC]">
              <div>
                <div className="font-bold text-[#0F172A]">Global Font Scale</div>
                <div className="text-[#334155]">Applies unified rem sizing across every page &amp; table</div>
              </div>
              <Select
                aria-label="Global font size"
                value={preferences.fontScale}
                onChange={(e) => {
                  updatePreferences({ fontScale: e.target.value as FontScaleOption });
                  pushToast("success", "Global font size updated across all views.");
                }}
                options={[
                  { value: "standard", label: "Standard (20px)" },
                  { value: "large", label: "Large (22px Default)" },
                  { value: "xl", label: "Extra Large (24px)" },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-[10px] border border-[#CBD5E1] bg-[#F8FAFC]">
              <div>
                <div className="font-bold text-[#0F172A]">Interface Font Style</div>
                <div className="text-[#334155]">Switch heading &amp; UI font pairing globally</div>
              </div>
              <Select
                aria-label="Interface font style"
                value={preferences.fontStyle}
                onChange={(e) => {
                  updatePreferences({ fontStyle: e.target.value as FontStyleOption });
                  pushToast("success", "Font style updated across workspace.");
                }}
                options={[
                  { value: "fintech", label: "Sora + Manrope (Fintech)" },
                  { value: "editorial", label: "Outfit + DM Sans (Editorial)" },
                  { value: "system", label: "System Native UI" },
                ]}
              />
            </div>
          </div>
        </Card>
      )}

      {tab === "ai_model" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Card className="space-y-3 text-sm">
            <div className="flex items-center gap-2.5">
              <Bot className="w-5 h-5 text-[#234DE0]" />
              <h2 className="sf-card-title text-[#0F172A]">AI Provider Configuration</h2>
            </div>
            <div className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1] space-y-2">
              <div className="flex justify-between">
                <span className="text-[#334155]">Active Provider Mode</span>
                <span className="font-mono font-bold text-[#1E3A8A]">
                  {health?.ai_provider_mode || "fallback"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#334155]">API Key Exposure</span>
                <span className="font-bold text-[#14532D]">Masked / Never Exposed</span>
              </div>
            </div>
            <p className="text-[#334155] leading-relaxed">
              Gemini keys are read strictly server-side from environment variables (`GEMINI_API_KEY`). If unset or unreachable, SmartFraud AI automatically uses the deterministic safe fallback explainer.
            </p>
          </Card>

          <Card className="space-y-3 text-sm">
            <div className="flex items-center gap-2.5">
              <Cpu className="w-5 h-5 text-[#234DE0]" />
              <h2 className="sf-card-title text-[#0F172A]">ML Model Configuration</h2>
            </div>
            <div className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1] space-y-2">
              <div className="flex justify-between">
                <span className="text-[#334155]">Active Bundle Version</span>
                <span className="font-mono font-bold text-[#0F172A]">
                  {health?.model_version || "v1.0.0"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#334155]">Auto-Deployment</span>
                <span className="font-bold text-[#14532D]">Disabled (Manual Review Only)</span>
              </div>
            </div>
            <p className="text-[#334155] leading-relaxed">
              Model bundles are immutable artifacts trained offline with chronological splits and validation-locked thresholds.
            </p>
          </Card>

          {readiness && (
            <Card className="md:col-span-2 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-[#234DE0]" />
                  <h2 className="sf-card-title text-[#0F172A]">Service Dependency Readiness</h2>
                </div>
                <StatusBadge status={readiness.status === "ready" ? "active" : "suspended"} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {Object.entries(readiness.checks).map(([dep, info]) => (
                  <div
                    key={dep}
                    className="p-3.5 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1] flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-[#0F172A] uppercase text-xs font-mono">
                        {dep.replace("_", " ")}
                      </div>
                      {info.version && (
                        <div className="text-xs text-[#334155] font-mono mt-0.5">
                          {info.version}
                        </div>
                      )}
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-mono font-bold ${
                        info.status === "ok"
                          ? "bg-[#DCFCE7] text-[#14532D]"
                          : info.status === "not_configured"
                            ? "bg-[#F1F5F9] text-[#334155]"
                            : "bg-[#FEE2E2] text-[#991B1B]"
                      }`}
                    >
                      {info.status}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
};
