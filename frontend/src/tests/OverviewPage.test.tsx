import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { OverviewPage } from "../pages/OverviewPage";
import { AuthProvider } from "../lib/auth";
import * as apiModule from "../lib/api";

describe("OverviewPage", () => {
  it("renders real overview metrics and model KPIs from API without inventing data", async () => {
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
    vi.spyOn(apiModule.api, "getAnalyticsOverview").mockResolvedValue({
      merchant_scope: "mer_nova_retail",
      total_transactions: 14,
      synthetic_transactions: 14,
      flagged_transactions: 4,
      review_transactions: 2,
      allowed_transactions: 8,
      open_alerts: 3,
      avg_risk_score: 41.25,
      total_amount_analyzed: 185000,
      risk_distribution: [
        { risk_level: "low", count: 8 },
        { risk_level: "medium", count: 2 },
        { risk_level: "high", count: 3 },
        { risk_level: "critical", count: 1 },
      ],
      decision_distribution: [
        { decision: "allow", count: 8 },
        { decision: "review", count: 2 },
        { decision: "flag", count: 4 },
      ],
      time_trends: [
        { bucket: "2026-12-04", total: 14, flagged: 4, review: 2, avg_risk_score: 41.25 },
      ],
      case_review_outcomes: {
        total_cases: 2,
        open_or_active: 1,
        resolved_fraud: 1,
        resolved_false_positive: 0,
        false_positive_rate_in_reviewed: 0,
      },
      data_source_notice: "All figures are computed dynamically from stored database records.",
    });
    vi.spyOn(apiModule.api, "getMerchants").mockResolvedValue([]);
    vi.spyOn(apiModule.api, "getTransactions").mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 5,
    });
    vi.spyOn(apiModule.api, "getAlerts").mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 5,
    });
    vi.spyOn(apiModule.api, "getModelMetrics").mockResolvedValue({
      active_model_version: "v1.0.0",
      available_versions: ["v1.0.0"],
      evaluation_report: {
        model_version: "v1.0.0",
        trained_at: "2026-12-04T00:00:00Z",
        dataset_provenance: {
          dataset_name: "SmartFraud-Synthetic-PaymentRisk-30D",
          license: "MIT",
          is_synthetic: true,
          num_events: 20000,
          fraud_count: 613,
          fraud_rate: 0.03065,
          limitations: [],
        },
        splits: {
          method: "chronological",
          train_rows: 12000,
          validation_rows: 4000,
          test_rows: 4000,
          test_fraud_count: 129,
          test_fraud_rate: 0.0323,
        },
        models: {
          unsupervised_baseline: "IsolationForest",
          selected_supervised_model: "logistic_regression_baseline",
          validation_model_comparison_at_0_5: {},
        },
        threshold_selection: {
          selected_review_threshold: 0.05,
          selected_flag_threshold: 0.27,
          flag_selection_criterion: "F1",
        },
        held_out_test_metrics: {
          supervised_at_flag_threshold: {
            threshold: 0.27,
            precision: 0.936,
            recall: 0.907,
            f1: 0.9213,
            false_positive_rate: 0.0021,
            pr_auc: 0.8774,
            roc_auc: 0.9743,
            confusion_matrix: { tn: 3863, fp: 8, fn: 12, tp: 117 },
          },
          supervised_at_review_threshold: {
            threshold: 0.05,
            precision: 0.6914,
            recall: 0.938,
            f1: 0.7961,
            false_positive_rate: 0.0139,
            confusion_matrix: { tn: 3817, fp: 54, fn: 8, tp: 121 },
          },
          unsupervised_isolation_forest_at_0_65: {
            threshold: 0.65,
            precision: 0.5195,
            recall: 0.9302,
            f1: 0.6667,
            false_positive_rate: 0.0287,
            pr_auc: 0.8633,
            roc_auc: 0.9827,
          },
          threshold_tradeoffs: [],
        },
        global_feature_importances: [],
        governance: {
          auto_deploy_enabled: false,
          retraining_policy: "Manual",
          limitations: [],
        },
      },
      drift_monitoring: [],
      live_sample_size: 14,
      retraining_instructions: "Manual",
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <OverviewPage />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("14")).toBeInTheDocument();
    });
    expect(screen.getByText(/93\.6% \/ 90\.7%/)).toBeInTheDocument();
    expect(screen.getByText(/3 open alerts awaiting triage/i)).toBeInTheDocument();
    localStorage.removeItem("sf_access_token");
    vi.restoreAllMocks();
  });
});
