import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail } from "lucide-react";
import { useAuth } from "../lib/auth";
import { ApiError } from "../lib/api";
import { ErrorBanner } from "../components/StateViews";
import { BrandLogo } from "../components/ui/BrandLogo";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";

const DEMO_ACCOUNTS = [
  {
    label: "Platform Admin",
    email: "admin@smartfraud.ai",
    scope: "All Merchants",
    role: "admin",
  },
  {
    label: "NovaCart Analyst",
    email: "analyst.mer1@smartfraud.ai",
    scope: "mer_nova_retail",
    role: "analyst",
  },
  {
    label: "Orbit Analyst",
    email: "analyst.mer2@smartfraud.ai",
    scope: "mer_orbit_digital",
    role: "analyst",
  },
  {
    label: "NovaCart Viewer",
    email: "viewer.mer1@smartfraud.ai",
    scope: "mer_nova_retail (RO)",
    role: "viewer",
  },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("analyst.mer1@smartfraud.ai");
  const [password, setPassword] = useState("SmartFraud!Demo2026");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen sf-blueprint-bg text-[#0F172A] flex flex-col">
      <div className="sf-glass border-b border-[#CBD5E1]/80 sticky top-0 z-20">
        <div className="px-4 sm:px-8 h-16 flex items-center justify-between max-w-7xl w-full mx-auto">
          <Link to="/" aria-label="SmartFraud AI Home">
            <BrandLogo size="md" />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E293B] hover:text-[#234DE0] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Product Overview
          </Link>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="sf-specular-card w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-[20px] overflow-hidden shadow-modal">
          {/* Left Sculpted Royal-Cobalt Architectural Vault */}
          <div className="lg:col-span-5 relative overflow-hidden bg-[#17358F] bg-gradient-to-br from-[#0F2461] via-[#17358F] to-[#234DE0] text-white p-8 sm:p-9 flex flex-col justify-between space-y-8">
            <svg
              aria-hidden="true"
              viewBox="0 0 260 260"
              className="absolute -right-14 -bottom-14 w-64 h-64 opacity-15 pointer-events-none"
            >
              <circle cx="130" cy="130" r="110" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeDasharray="6 6" />
              <circle cx="130" cy="130" r="78" fill="none" stroke="#93C5FD" strokeWidth="1.5" />
              <circle cx="130" cy="130" r="44" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
            </svg>

            <div className="relative space-y-4">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 font-mono text-xs font-bold uppercase tracking-wider text-white">
                <span className="w-2 h-2 rounded-full bg-[#4ADE80]" />
                Track 02 • Defensive Sandbox
              </span>
              <h1 className="font-heading text-2xl sm:text-3xl font-extrabold leading-snug text-white">
                AI Risk Manager{" "}
                <span className="text-[#93C5FD]">Operations Console</span>
              </h1>
              <p className="text-base text-[#E0E7FF] leading-relaxed">
                Evaluate synthetic payment flows, inspect deterministic and ML evidence, and resolve human investigation cases under strict tenant isolation.
              </p>
            </div>

            <ul className="relative space-y-3 text-sm font-medium text-white">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#93C5FD] shrink-0 mt-1" />
                <span>Calibrated fraud probability separated from unsupervised anomaly score</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#93C5FD] shrink-0 mt-1" />
                <span>Role-based &amp; merchant-scoped API enforcement</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#93C5FD] shrink-0 mt-1" />
                <span>SHA-256 hash-chained audit logging</span>
              </li>
            </ul>

            <div className="relative rounded-[12px] bg-white/10 border border-white/20 px-4 py-3">
              <p className="text-xs font-mono font-semibold text-[#E0E7FF]">
                Synthetic sandbox environment only. No live financial processing.
              </p>
            </div>
          </div>

          {/* Right Form */}
          <div className="lg:col-span-7 p-6 sm:p-10 space-y-6 bg-white">
            <div>
              <h2 className="text-2xl font-extrabold text-[#0F172A] font-heading">
                Sign in to SmartFraud AI
              </h2>
              <p className="text-base text-[#334155] mt-1">
                Authenticate with your workspace credentials or choose a local demo persona below.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && <ErrorBanner message={error} />}

              <Input
                id="login-email"
                label="Email Address"
                type="email"
                required
                leftIcon={<Mail className="w-4 h-4" />}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <Input
                id="login-password"
                label="Password"
                type={showPassword ? "text" : "password"}
                required
                leftIcon={<Lock className="w-4 h-4" />}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                rightSlot={
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="p-1.5 rounded-[6px] text-[#334155] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />

              <Button type="submit" size="lg" loading={submitting} className="w-full">
                Sign In
              </Button>
            </form>

            <div className="pt-5 border-t border-[#CBD5E1]">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A] mb-3">
                <KeyRound className="w-4 h-4 text-[#234DE0]" />
                <span>Local Demo Accounts (Click to Fill)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {DEMO_ACCOUNTS.map((acc) => {
                  const active = email === acc.email;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword("SmartFraud!Demo2026");
                      }}
                      className={`text-left p-3.5 rounded-[12px] border transition-all duration-150 ${
                        active
                          ? "border-[#234DE0] bg-[#E8EFFF]/90 ring-2 ring-[#234DE0]/15 shadow-xs"
                          : "border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#234DE0] hover:bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {active && <CheckCircle2 className="w-4 h-4 text-[#234DE0] shrink-0" />}
                          <span className="text-base font-bold text-[#0F172A] truncate">
                            {acc.label}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-mono font-bold uppercase border shrink-0 ${
                            active
                              ? "bg-[#234DE0] text-white border-[#234DE0]"
                              : "bg-white text-[#1E3A8A] border-[#CBD5E1]"
                          }`}
                        >
                          {acc.role}
                        </span>
                      </div>
                      <div className="text-xs font-mono font-medium text-[#334155] truncate mt-1">
                        {acc.scope}
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs font-mono text-[#334155] mt-3">
                Default local password:{" "}
                <span className="select-all text-[#1E3A8A] font-bold">SmartFraud!Demo2026</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
