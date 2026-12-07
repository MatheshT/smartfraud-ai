export type Role = "admin" | "analyst" | "viewer";
export type RiskLevel = "low" | "medium" | "high" | "critical";
export type Decision = "allow" | "review" | "flag";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  merchant_id: string | null;
  is_active: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_at: string;
  user: UserProfile;
}

export interface RuleMatch {
  rule_id: string;
  rule_name: string;
  severity: string;
  points: number;
  reason: string;
}

export interface FeatureContribution {
  feature: string;
  label: string;
  value: number;
  baseline_median: number;
  contribution: number;
  direction: "increases_risk" | "reduces_risk" | "neutral";
}

export interface RiskAssessment {
  id: string;
  risk_score: number;
  risk_level: RiskLevel;
  decision: Decision;
  advisory_notice: string;
  anomaly_score: number;
  fraud_probability: number;
  rule_score: number;
  model_version: string;
  rule_matches: RuleMatch[];
  feature_contributions: FeatureContribution[];
  scoring_latency_ms: number;
  created_at: string;
}

export interface TransactionSummary {
  id: string;
  external_tx_id: string;
  merchant_id: string;
  amount: number;
  currency: string;
  event_timestamp: string;
  payment_method_category: string;
  merchant_category: string;
  is_international: boolean;
  is_synthetic: boolean;
  scenario_tag: string | null;
  created_at: string;
  risk_score: number;
  risk_level: RiskLevel;
  decision: Decision;
  anomaly_score: number;
  fraud_probability: number;
  model_version: string;
  primary_reason?: string | null;
}

export interface TransactionDetail extends TransactionSummary {
  device_id_hash: string;
  device_trust_score: number;
  device_is_new: boolean;
  ip_risk_score: number;
  geo_distance_km: number;
  geo_velocity_kmh: number;
  tx_count_1h: number;
  tx_count_24h: number;
  amount_sum_24h: number;
  avg_amount_30d: number;
  account_age_days: number;
  failed_attempts_1h: number;
  sanitized_note: string | null;
  assessment: RiskAssessment;
  alert_id: string | null;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface AlertItem {
  id: string;
  transaction_id: string;
  external_tx_id: string | null;
  merchant_id: string;
  amount: number | null;
  currency: string | null;
  risk_score: number;
  risk_level: RiskLevel;
  decision: Decision;
  status: "open" | "acknowledged" | "case_created" | "dismissed";
  summary: string;
  is_synthetic: boolean;
  created_at: string;
  updated_at: string;
}

export interface CaseNote {
  id: string;
  case_id: string;
  author_user_id: string;
  author_email: string;
  note: string;
  created_at: string;
}

export interface CaseAssignee {
  id: string;
  email: string;
  full_name: string;
  role: string;
  merchant_id: string | null;
}

export interface CaseForensics {
  case_id: string;
  device_id_hash: string;
  device_tx_count: number;
  device_flagged_count: number;
  merchant_open_cases: number;
  related_device_transactions: {
    transaction_id: string;
    external_tx_id: string;
    merchant_id: string;
    amount: number;
    currency: string;
    risk_score: number;
    risk_level: RiskLevel;
    decision: Decision;
    event_timestamp: string;
    is_synthetic: boolean;
  }[];
}

export interface CaseItem {
  id: string;
  alert_id: string | null;
  transaction_id: string;
  merchant_id: string;
  title: string;
  status: "open" | "in_review" | "escalated" | "resolved_fraud" | "resolved_false_positive";
  priority: RiskLevel;
  assigned_to_user_id: string | null;
  assigned_to_email?: string | null;
  assigned_to_name?: string | null;
  created_by_user_id: string;
  resolution_summary: string | null;
  is_synthetic: boolean;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  notes: CaseNote[];
}

export interface AnalyticsOverview {
  merchant_scope: string | null;
  total_transactions: number;
  synthetic_transactions: number;
  flagged_transactions: number;
  review_transactions: number;
  allowed_transactions: number;
  open_alerts: number;
  avg_risk_score: number;
  total_amount_analyzed: number;
  flagged_volume_at_risk?: number;
  international_transactions?: number;
  scoring_latency_p50_ms?: number;
  scoring_latency_p95_ms?: number;
  risk_distribution: { risk_level: string; count: number }[];
  decision_distribution: { decision: string; count: number }[];
  payment_method_breakdown?: {
    payment_method: string;
    total: number;
    flagged: number;
    review: number;
    total_amount: number;
    avg_risk_score: number;
  }[];
  top_triggered_rules?: {
    rule_id: string;
    rule_name: string;
    severity: string;
    hits: number;
    total_points: number;
  }[];
  time_trends: {
    bucket: string;
    total: number;
    flagged: number;
    review: number;
    avg_risk_score: number;
  }[];
  case_review_outcomes: {
    total_cases: number;
    open_or_active: number;
    resolved_fraud: number;
    resolved_false_positive: number;
    false_positive_rate_in_reviewed: number | null;
  };
  data_source_notice: string;
}

export interface AIExplainResponse {
  transaction_id: string;
  merchant_id: string;
  ai_generated: boolean;
  provider: string;
  model_name: string;
  fallback_used: boolean;
  prompt_injection_signals_detected: boolean;
  disclaimer: string;
  explanation: {
    summary: string;
    key_risk_factors: string[];
    uncertainty_notes: string[];
    recommended_analyst_actions: string[];
  };
  generated_at: string;
}

export interface MerchantItem {
  id: string;
  name: string;
  category: string;
  risk_tier: string;
  status: string;
  country: string;
  created_at: string;
  transaction_count: number;
  flagged_count: number;
}

export interface RiskRuleItem {
  id: string;
  name: string;
  description: string;
  severity: string;
  points: number;
  enabled: boolean;
  config_json: Record<string, unknown>;
  updated_at: string;
}

export interface AuditLogItem {
  id: string;
  seq_no: number;
  actor_user_id: string | null;
  actor_email: string | null;
  actor_role: string | null;
  merchant_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  outcome: string;
  details_json: Record<string, unknown>;
  prev_hash: string;
  entry_hash: string;
  created_at: string;
}

export interface AuditLogsResponse extends PaginatedResponse<AuditLogItem> {
  chain_valid: boolean;
  chain_verified_entries: number;
  tamper_resistance_notice: string;
}

export interface ModelMetricsResponse {
  active_model_version: string;
  available_versions: string[];
  evaluation_report: {
    model_version: string;
    trained_at: string;
    dataset_provenance: {
      dataset_name: string;
      license: string;
      is_synthetic: boolean;
      num_events: number;
      fraud_count: number;
      fraud_rate: number;
      limitations: string[];
    };
    splits: {
      method: string;
      train_rows: number;
      validation_rows: number;
      test_rows: number;
      test_fraud_count: number;
      test_fraud_rate: number;
    };
    models: {
      unsupervised_baseline: string;
      selected_supervised_model: string;
      validation_model_comparison_at_0_5: Record<
        string,
        {
          precision: number;
          recall: number;
          f1: number;
          false_positive_rate: number;
          pr_auc: number;
          roc_auc: number;
        }
      >;
    };
    threshold_selection: {
      selected_review_threshold: number;
      selected_flag_threshold: number;
      flag_selection_criterion: string;
    };
    held_out_test_metrics: {
      supervised_at_flag_threshold: {
        threshold: number;
        precision: number;
        recall: number;
        f1: number;
        false_positive_rate: number;
        pr_auc: number;
        roc_auc: number;
        confusion_matrix: { tn: number; fp: number; fn: number; tp: number };
      };
      supervised_at_review_threshold: {
        threshold: number;
        precision: number;
        recall: number;
        f1: number;
        false_positive_rate: number;
        confusion_matrix: { tn: number; fp: number; fn: number; tp: number };
      };
      unsupervised_isolation_forest_at_0_65: {
        threshold: number;
        precision: number;
        recall: number;
        f1: number;
        false_positive_rate: number;
        pr_auc: number;
        roc_auc: number;
      };
      threshold_tradeoffs: {
        threshold: number;
        precision: number;
        recall: number;
        f1: number;
        false_positive_rate: number;
      }[];
    };
    global_feature_importances: { feature: string; label: string; importance: number }[];
    governance: {
      auto_deploy_enabled: boolean;
      retraining_policy: string;
      limitations: string[];
    };
  };
  drift_monitoring: {
    feature: string;
    psi: number;
    status: string;
    train_mean: number;
    live_mean: number | null;
    sample_count: number;
  }[];
  live_sample_size: number;
  retraining_instructions: string;
}

export interface DemoBatchOut {
  generated_count: number;
  merchant_id: string;
  is_synthetic_notice: string;
  events: TransactionDetail[];
}
