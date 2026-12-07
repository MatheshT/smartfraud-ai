import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { LandingPage } from "../pages/LandingPage";
import { AiAssistantPage } from "../pages/AiAssistantPage";
import { AuthProvider } from "../lib/auth";
import * as apiModule from "../lib/api";

describe("LandingPage and AiAssistantPage", () => {
  it("renders Razorpay-inspired SmartFraud AI landing hero and navigation", async () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <LandingPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(
      screen.getByRole("heading", { name: /Stop Fraud Before It Impacts Your Business\./i })
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Explore Dashboard/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/View How It Works/i)).toBeInTheDocument();
    expect(screen.getAllByText("Product").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Security").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Everything Needed to/i)).toBeInTheDocument();
    expect(screen.getByText(/4-Layer Scoring Architecture Overview/i)).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: /Real-Time Alerts & Triage/i })
    );
    expect(
      screen.getByText(/Every REVIEW or FLAG recommendation raises a structured risk alert/i)
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: /Held-Out ML & Audit Governance/i })
    );
    expect(screen.getByText(/Chronological 60\/20\/20 splits/i)).toBeInTheDocument();
  });

  it("renders conversational AI Risk Assistant and invokes explainTransaction", async () => {
    localStorage.setItem("sf_access_token", "demo-token");
    vi.spyOn(apiModule.api, "me").mockResolvedValue({
      id: "usr_analyst_mer1",
      email: "analyst.mer1@smartfraud.ai",
      full_name: "Rohan Mehta",
      role: "analyst",
      merchant_id: "mer_nova_retail",
      is_active: true,
      created_at: "2026-12-04T00:00:00Z",
    });
    vi.spyOn(apiModule.api, "getTransactions").mockResolvedValue({
      items: [
        {
          id: "tx_abc",
          external_tx_id: "SYN-ATO-101",
          merchant_id: "mer_nova_retail",
          amount: 55000,
          currency: "INR",
          event_timestamp: "2026-12-04T06:00:00Z",
          payment_method_category: "card_tokenized",
          merchant_category: "digital_goods",
          is_international: true,
          is_synthetic: true,
          scenario_tag: "demo_fraud_ato_new_device",
          created_at: "2026-12-04T06:00:00Z",
          risk_score: 88.2,
          risk_level: "critical",
          decision: "flag",
          anomaly_score: 0.91,
          fraud_probability: 0.89,
          model_version: "v1.0.0",
          primary_reason: "New Device + High-Risk IP",
        },
      ],
      total: 1,
      page: 1,
      page_size: 20,
    });
    vi.spyOn(apiModule.api, "explainTransaction").mockResolvedValue({
      transaction_id: "tx_abc",
      merchant_id: "mer_nova_retail",
      ai_generated: true,
      provider: "deterministic_fallback",
      model_name: "smartfraud-evidence-synthesizer-v1",
      fallback_used: false,
      prompt_injection_signals_detected: false,
      disclaimer: "AI-generated advisory summary. Does not compute risk scores.",
      explanation: {
        summary: "Critical risk driven by untrusted device and high IP risk.",
        key_risk_factors: ["New Device + High-Risk IP"],
        uncertainty_notes: ["Synthetic event requiring human verification."],
        recommended_analyst_actions: ["Open investigation case."],
      },
      generated_at: "2026-12-04T06:01:00Z",
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <AiAssistantPage />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText("SYN-ATO-101").length).toBeGreaterThanOrEqual(1);
    });

    await userEvent.click(
      screen.getByRole("button", { name: /Explain why this transaction received its current risk score\./i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Critical risk driven by untrusted device and high IP risk\./i)
      ).toBeInTheDocument();
    });

    localStorage.removeItem("sf_access_token");
    vi.restoreAllMocks();
  });
});
