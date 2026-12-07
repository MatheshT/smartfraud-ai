import React, { useState } from "react";
import { Bot, CheckCircle2, ShieldAlert, Sparkles } from "lucide-react";
import { api, ApiError } from "../lib/api";
import type { AIExplainResponse } from "../types/api";
import { ErrorBanner } from "./StateViews";
import { Button } from "./ui/Button";

interface Props {
  transactionId: string;
  canGenerate: boolean;
}

const SUGGESTED_QUESTIONS = [
  "Summarize the highest-weight fraud signals.",
  "What should I verify with the merchant first?",
  "Could this be a legitimate customer edge case?",
];

export const AiExplanationPanel: React.FC<Props> = ({ transactionId, canGenerate }) => {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AIExplainResponse | null>(null);

  const runExplain = async (promptText?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.explainTransaction(
        transactionId,
        (promptText ?? question).trim() || undefined
      );
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to generate AI explanation.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runExplain();
  };

  return (
    <section
      aria-labelledby="ai-panel-title"
      className="rounded-[14px] border border-[#93C5FD] bg-white p-6 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[10px] bg-[#E8EFFF] text-[#1E3A8A] border border-[#93C5FD] flex items-center justify-center">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 id="ai-panel-title" className="sf-card-title text-[#0F172A]">
              AI Investigation Assistant
            </h2>
            <p className="text-sm text-[#334155]">
              Explains triggered rules and ML features in plain English to speed up analyst review.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#E8EFFF] text-[#1E3A8A] border border-[#93C5FD]">
          AI Advisory • Never Determines Risk Score
        </span>
      </div>

      {canGenerate ? (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  setQuestion(q);
                  runExplain(q);
                }}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#F8FAFC] text-[#0F172A] hover:text-[#1E3A8A] hover:bg-[#E8EFFF] border border-[#CBD5E1] hover:border-[#234DE0] transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={240}
              aria-label="Optional analyst question for AI assistant"
              placeholder="Ask a question about this transaction (e.g., why did it flag?)..."
              className="flex-1 h-12 px-4 text-base text-[#0F172A] placeholder-[#475569] rounded-[8px] border border-[#94A3B8] bg-white focus:outline-none focus:border-[#234DE0] focus:ring-2 focus:ring-[#234DE0]/20"
            />
            <Button
              type="submit"
              size="lg"
              loading={loading}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              {data ? "Regenerate Explanation" : "Generate AI Explanation"}
            </Button>
          </form>
        </div>
      ) : (
        <div className="mt-3 p-3.5 rounded-[8px] bg-[#FEF3C7] border border-[#FCD34D] text-xs font-medium text-[#78350F]">
          Viewer role has read-only access; analyst or admin permissions are required to invoke AI explanations.
        </div>
      )}

      {error && (
        <div className="mt-4">
          <ErrorBanner message={error} />
        </div>
      )}

      {data && (
        <div className="space-y-4 mt-5 pt-5 border-t border-[#CBD5E1] sf-animate-in">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-full font-mono font-semibold bg-[#F8FAFC] text-[#0F172A] border border-[#CBD5E1]">
              Provider: {data.provider}
            </span>
            <span className="px-2.5 py-1 rounded-full font-mono font-semibold bg-[#F8FAFC] text-[#1E293B] border border-[#CBD5E1]">
              Model: {data.model_name}
            </span>
            {data.fallback_used && (
              <span className="px-2.5 py-1 rounded-full font-bold bg-[#FEF3C7] text-[#78350F] border border-[#FCD34D]">
                Fallback Active
              </span>
            )}
            {data.prompt_injection_signals_detected && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5]">
                <ShieldAlert className="w-3.5 h-3.5" />
                Prompt Injection Neutralized
              </span>
            )}
          </div>

          <div className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#CBD5E1] text-base text-[#0F172A] leading-relaxed">
            {data.explanation.summary}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-[10px] border border-[#CBD5E1] bg-white">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E3A8A] mb-2.5">
                Key Risk Evidence
              </h3>
              <ul className="space-y-2 text-sm text-[#1E293B]">
                {data.explanation.key_risk_factors.map((f, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#234DE0] mt-2 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-[10px] border border-[#86EFAC] bg-[#DCFCE7]/50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#14532D] mb-2.5">
                Recommended Analyst Actions
              </h3>
              <ul className="space-y-2 text-sm text-[#0F172A]">
                {data.explanation.recommended_analyst_actions.map((a, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#166534] mt-0.5 shrink-0" />
                    <span>{a}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="p-3.5 rounded-[10px] bg-[#FEF3C7] border border-[#FCD34D]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#78350F] mb-1">
              Uncertainty &amp; Limitations
            </h3>
            <ul className="space-y-1 text-xs text-[#78350F] list-disc pl-4">
              {data.explanation.uncertainty_notes.map((u, i) => (
                <li key={i}>{u}</li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-[#334155] border-t border-[#CBD5E1] pt-2.5">
            {data.disclaimer}
          </p>
        </div>
      )}
    </section>
  );
};
