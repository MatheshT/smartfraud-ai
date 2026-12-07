import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AiExplanationPanel } from "../components/AiExplanationPanel";
import { DecisionBadge, SyntheticBadge } from "../components/Badges";
import * as apiModule from "../lib/api";

describe("Badges and AiExplanationPanel", () => {
  it("renders synthetic and decision badges clearly", () => {
    render(
      <div>
        <SyntheticBadge isSynthetic={true} />
        <DecisionBadge decision="flag" />
      </div>
    );
    expect(screen.getByText("SYNTHETIC")).toBeInTheDocument();
    expect(screen.getByText("flag")).toBeInTheDocument();
  });

  it("invokes AI explainer API and displays disclaimer and sanitized alert", async () => {
    vi.spyOn(apiModule.api, "explainTransaction").mockResolvedValue({
      transaction_id: "tx_123",
      merchant_id: "mer_nova_retail",
      ai_generated: true,
      provider: "deterministic_fallback",
      model_name: "smartfraud-evidence-synthesizer-v1",
      fallback_used: false,
      prompt_injection_signals_detected: true,
      disclaimer:
        "AI-generated advisory summary for human analysts. It does not compute risk scores or autonomously block payments.",
      explanation: {
        summary: "High-risk velocity burst combined with untrusted device.",
        key_risk_factors: ["Rule [HIGH]: Velocity >= 5"],
        uncertainty_notes: ["Anomaly score reflects rarity, not confirmed fraud."],
        recommended_analyst_actions: ["Open investigation case."],
      },
      generated_at: "2026-12-04T06:00:00Z",
    });

    render(<AiExplanationPanel transactionId="tx_123" canGenerate={true} />);

    await userEvent.click(screen.getByRole("button", { name: /Generate AI Explanation/i }));

    await waitFor(() => {
      expect(screen.getByText(/High-risk velocity burst/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Prompt Injection Neutralized/i)).toBeInTheDocument();
    expect(screen.getByText(/does not compute risk scores/i)).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
