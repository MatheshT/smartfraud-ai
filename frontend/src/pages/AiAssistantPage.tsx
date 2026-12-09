import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, CheckCircle2, Search, Send, ShieldAlert, Sparkles } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { AIExplainResponse, TransactionSummary } from "../types/api";
import { DecisionBadge, RiskLevelBadge, SyntheticBadge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { SkeletonBlock } from "../components/ui/Skeleton";
import { EmptyState, ErrorBanner } from "../components/StateViews";

interface ConversationTurn {
  id: string;
  question: string;
  response: AIExplainResponse;
}

const SUGGESTED_QUESTIONS = [
  "Explain why this transaction received its current risk score.",
  "Which deterministic rules and ML features drove the decision?",
  "What safe verification steps should an analyst take next?",
  "Could legitimate customer behavior explain these signals?",
];

export const AiAssistantPage: React.FC = () => {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<TransactionSummary[]>([]);
  const [search, setSearch] = useState("");
  const [selectedTx, setSelectedTx] = useState<TransactionSummary | null>(null);

  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [loadingTx, setLoadingTx] = useState(true);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTransactions = useCallback(async () => {
    setLoadingTx(true);
    try {
      const res = await api.getTransactions({
        search: search.trim() || undefined,
        sort_by: "risk_score",
        sort_order: "desc",
        page: 1,
        page_size: 20,
      });
      setTransactions(res.items);
      if (res.items.length > 0 && !selectedTx) {
        setSelectedTx(res.items[0]);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load transactions.");
    } finally {
      setLoadingTx(false);
    }
  }, [search, selectedTx]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const askAssistant = async (promptText: string) => {
    if (!selectedTx || user?.role === "viewer") return;
    const trimmed = promptText.trim();
    setAsking(true);
    setError(null);
    try {
      const res = await api.explainTransaction(selectedTx.id, trimmed || undefined);
      setTurns((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          question: trimmed || "Summarize overall risk evidence and next steps.",
          response: res,
        },
      ]);
      setQuestion("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Assistant request failed.");
    } finally {
      setAsking(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    askAssistant(question);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="sf-page-title text-[#0F172A]">AI Risk Assistant</h1>
          <p className="text-base text-[#334155] mt-1">
            Conversational investigation copilot grounded strictly in deterministic rule evidence and ML feature attributions.
          </p>
        </div>
        <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#E8EFFF] text-[#1E3A8A] border border-[#93C5FD]">
          AI Advisory Only • Never Overrides Risk Decisions
        </span>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Target Transaction Selector */}
        <Card padding="none" className="lg:col-span-5 flex flex-col max-h-[680px]">
          <div className="p-4 border-b border-[#CBD5E1] space-y-3 bg-[#F8FAFC]">
            <h2 className="sf-card-title text-[#0F172A]">Select Event to Investigate</h2>
            <Input
              aria-label="Filter transactions for AI assistant"
              leftIcon={<Search className="w-4 h-4" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tx ID..."
            />
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#CBD5E1]">
            {loadingTx ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <SkeletonBlock key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : transactions.length === 0 ? (
              <div className="p-6 text-sm text-[#334155] text-center">
                No transactions available. Replay demo events first.
              </div>
            ) : (
              transactions.map((tx) => {
                const active = tx.id === selectedTx?.id;
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => {
                      setSelectedTx(tx);
                      setTurns([]);
                    }}
                    className={`w-full text-left p-4 transition-colors ${
                      active ? "bg-[#E8EFFF] border-l-4 border-[#234DE0]" : "hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-mono text-sm font-bold text-[#0F172A] break-all">
                        {tx.external_tx_id}
                      </span>
                      <RiskLevelBadge level={tx.risk_level} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#334155] mt-1.5">
                      <span>
                        {tx.currency} {tx.amount.toLocaleString()}
                      </span>
                      <span className="font-mono font-bold text-[#0F172A]">
                        Score: {tx.risk_score}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Right: Conversational Investigation Canvas */}
        <Card padding="none" className="lg:col-span-7 flex flex-col min-h-[640px] overflow-hidden">
          {selectedTx ? (
            <>
              {/* Active Context Header */}
              <div className="p-4 sm:p-5 border-b border-[#CBD5E1] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-bold text-[#0F172A]">
                      {selectedTx.external_tx_id}
                    </span>
                    <DecisionBadge decision={selectedTx.decision} />
                    <SyntheticBadge isSynthetic={selectedTx.is_synthetic} />
                  </div>
                  <div className="text-xs font-medium text-[#334155]">
                    Score {selectedTx.risk_score}/100 • Fraud Prob{" "}
                    {(selectedTx.fraud_probability * 100).toFixed(1)}% • Anomaly{" "}
                    {selectedTx.anomaly_score.toFixed(2)}
                  </div>
                </div>
                <Link
                  to={`/transactions/${selectedTx.id}`}
                  className="text-sm font-bold text-[#1E3A8A] hover:underline"
                >
                  Open Full Detail →
                </Link>
              </div>

              {/* Conversation Thread */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-white">
                {turns.length === 0 && !asking && (
                  <div className="py-10 text-center space-y-4">
                    <div className="w-12 h-12 rounded-full bg-[#E8EFFF] border border-[#93C5FD] text-[#1E3A8A] flex items-center justify-center mx-auto">
                      <Bot className="w-6 h-6" />
                    </div>
                    <div className="max-w-md mx-auto space-y-1">
                      <h3 className="text-base font-bold text-[#0F172A]">
                        Ask SmartFraud AI Assistant
                      </h3>
                      <p className="text-sm text-[#334155]">
                        Choose a suggested investigation prompt below or ask your own question. Untrusted transaction text is isolated and sanitized.
                      </p>
                    </div>
                    {user?.role !== "viewer" && (
                      <div className="flex flex-wrap justify-center gap-2 max-w-xl mx-auto">
                        {SUGGESTED_QUESTIONS.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => askAssistant(q)}
                            className="px-3.5 py-2 rounded-full text-xs font-semibold bg-[#F8FAFC] text-[#0F172A] hover:bg-[#E8EFFF] hover:text-[#1E3A8A] border border-[#CBD5E1] hover:border-[#234DE0] transition-colors"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {turns.map((turn) => (
                  <div key={turn.id} className="space-y-3 sf-animate-in">
                    {/* User Bubble */}
                    <div className="flex justify-end">
                      <div className="max-w-lg px-4 py-3 rounded-[14px] rounded-tr-[4px] bg-[#234DE0] text-white text-sm font-semibold shadow-sm">
                        {turn.question}
                      </div>
                    </div>

                    {/* Assistant Structured Card */}
                    <div className="rounded-[14px] border border-[#CBD5E1] bg-[#F8FAFC] p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[#234DE0]" />
                          <span className="text-sm font-bold text-[#0F172A]">
                            AI-Generated Explanation ({turn.response.provider})
                          </span>
                        </div>
                        {turn.response.prompt_injection_signals_detected && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5]">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Injection Neutralized
                          </span>
                        )}
                      </div>

                      <p className="text-base text-[#0F172A] leading-relaxed">
                        {turn.response.explanation.summary}
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                        <div className="p-3.5 rounded-[10px] bg-white border border-[#CBD5E1]">
                          <div className="font-bold text-[#1E3A8A] uppercase text-xs mb-1.5">
                            Risk Factors &amp; Evidence
                          </div>
                          <ul className="space-y-1.5 text-[#1E293B] list-disc pl-4">
                            {turn.response.explanation.key_risk_factors.map((f, idx) => (
                              <li key={idx}>{f}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="p-3.5 rounded-[10px] bg-white border border-[#86EFAC]">
                          <div className="font-bold text-[#14532D] uppercase text-xs mb-1.5">
                            Suggested Safe Actions
                          </div>
                          <ul className="space-y-1.5 text-[#0F172A]">
                            {turn.response.explanation.recommended_analyst_actions.map((a, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" />
                                <span>{a}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <p className="text-xs text-[#334155]">{turn.response.disclaimer}</p>
                    </div>
                  </div>
                ))}

                {asking && (
                  <div className="p-4 rounded-[12px] border border-[#CBD5E1] bg-[#F8FAFC] space-y-2">
                    <SkeletonBlock className="h-4 w-48" />
                    <SkeletonBlock className="h-12 w-full" />
                  </div>
                )}
              </div>

              {/* Prompt Bar */}
              <div className="p-4 border-t border-[#CBD5E1] bg-[#F8FAFC]">
                {user?.role === "viewer" ? (
                  <p className="text-xs font-medium text-[#78350F]">
                    Viewer accounts are read-only; analyst or admin access is needed to query the AI assistant.
                  </p>
                ) : (
                  <form onSubmit={handleSubmit} className="flex gap-2.5">
                    <input
                      type="text"
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      maxLength={240}
                      placeholder="Ask about risk signals, rules, or investigation actions..."
                      className="flex-1 h-11 px-4 text-base text-[#0F172A] placeholder-[#475569] rounded-[8px] border border-[#94A3B8] bg-white focus:outline-none focus:border-[#234DE0] focus:ring-2 focus:ring-[#234DE0]/20"
                    />
                    <Button
                      type="submit"
                      size="lg"
                      loading={asking}
                      rightIcon={<Send className="w-4 h-4" />}
                    >
                      Ask
                    </Button>
                  </form>
                )}
              </div>
            </>
          ) : (
            <div className="p-8">
              <EmptyState
                title="No transaction selected"
                description="Generate synthetic transactions in Demo Simulator or select an event from the left panel."
              />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
