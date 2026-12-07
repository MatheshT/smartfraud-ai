import type {
  AIExplainResponse,
  AlertItem,
  AnalyticsOverview,
  AuditLogsResponse,
  CaseAssignee,
  CaseForensics,
  CaseItem,
  DemoBatchOut,
  MerchantItem,
  ModelMetricsResponse,
  PaginatedResponse,
  RiskRuleItem,
  TokenResponse,
  TransactionDetail,
  TransactionSummary,
  UserProfile,
} from "../types/api";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api/v1";
const DEFAULT_TIMEOUT_MS = 15_000;
export const AUTH_EXPIRED_EVENT = "sf:auth-expired";

export interface ReadinessResponse {
  status: "ready" | "degraded";
  service: string;
  environment: string;
  model_version: string;
  ai_provider_mode: string;
  checks: Record<string, { status: string; version?: string; error_type?: string }>;
  timestamp: string;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function getToken(): string | null {
  return localStorage.getItem("sf_access_token");
}

interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  acceptStatuses?: number[];
}

export async function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, acceptStatuses = [], ...fetchInit } = init;
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(fetchInit.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  let timedOut = false;
  const externalSignal = fetchInit.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let resp: Response;
  try {
    resp = await fetch(`${API_BASE}${path}`, {
      ...fetchInit,
      headers,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      if (timedOut) {
        throw new ApiError(
          408,
          "request_timeout",
          "Request timed out. Please verify backend availability and retry."
        );
      }
      throw new ApiError(499, "request_aborted", "Request was cancelled.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }

  if (!resp.ok && !acceptStatuses.includes(resp.status)) {
    let code = `http_${resp.status}`;
    let message = `Request failed (${resp.status})`;
    try {
      const errBody = await resp.json();
      if (errBody?.error) {
        code = errBody.error.code || code;
        message = errBody.error.message || message;
      } else if (errBody?.detail) {
        message = String(errBody.detail);
      }
    } catch {
      // Ignore parse errors
    }
    if (
      resp.status === 401 &&
      path !== "/auth/login" &&
      typeof window !== "undefined"
    ) {
      localStorage.removeItem("sf_access_token");
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
    }
    throw new ApiError(resp.status, code, message);
  }
  return (await resp.json()) as T;
}

export const api = {
  health: () =>
    request<{
      status: string;
      service: string;
      model_version: string;
      ai_provider_mode: string;
    }>("/health"),

  ready: () =>
    request<ReadinessResponse>("/ready", {
      acceptStatuses: [503],
    }),

  login: (email: string, password: string) =>
    request<TokenResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  logout: () =>
    request<{ status: string }>("/auth/logout", {
      method: "POST",
    }),

  me: () => request<UserProfile>("/auth/me"),

  getAnalyticsOverview: (params?: { merchantId?: string; dateFrom?: string; dateTo?: string }) => {
    const sp = new URLSearchParams();
    if (params?.merchantId) sp.set("merchant_id", params.merchantId);
    if (params?.dateFrom) sp.set("date_from", params.dateFrom);
    if (params?.dateTo) sp.set("date_to", params.dateTo);
    const qs = sp.toString() ? `?${sp.toString()}` : "";
    return request<AnalyticsOverview>(`/analytics/overview${qs}`);
  },

  getTransactions: (params: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") sp.set(k, String(v));
    });
    return request<PaginatedResponse<TransactionSummary>>(`/transactions?${sp.toString()}`);
  },

  getTransactionDetail: (id: string) => request<TransactionDetail>(`/transactions/${id}`),

  analyzeTransaction: (payload: Record<string, unknown>) =>
    request<TransactionDetail>("/transactions/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getAlerts: (params: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") sp.set(k, String(v));
    });
    return request<PaginatedResponse<AlertItem>>(`/alerts?${sp.toString()}`);
  },

  updateAlertStatus: (id: string, status: string) =>
    request<AlertItem>(`/alerts/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),

  getCases: (params: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") sp.set(k, String(v));
    });
    return request<PaginatedResponse<CaseItem>>(`/cases?${sp.toString()}`);
  },

  getCaseAssignees: (merchantId?: string) => {
    const qs = merchantId ? `?merchant_id=${encodeURIComponent(merchantId)}` : "";
    return request<CaseAssignee[]>(`/cases/assignees${qs}`);
  },

  getCaseForensics: (caseId: string) => request<CaseForensics>(`/cases/${caseId}/forensics`),

  createCase: (payload: {
    transaction_id: string;
    alert_id?: string | null;
    title: string;
    priority: string;
    assigned_to_user_id?: string;
    initial_note?: string;
  }) =>
    request<CaseItem>("/cases", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateCase: (
    id: string,
    payload: {
      status?: string;
      priority?: string;
      assigned_to_user_id?: string;
      resolution_summary?: string;
      note?: string;
    }
  ) =>
    request<CaseItem>(`/cases/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  explainTransaction: (transactionId: string, analystQuestion?: string) =>
    request<AIExplainResponse>("/ai/explain", {
      method: "POST",
      body: JSON.stringify({
        transaction_id: transactionId,
        analyst_question: analystQuestion || undefined,
      }),
    }),

  getMerchants: () => request<MerchantItem[]>("/merchants"),

  createMerchant: (payload: Record<string, unknown>) =>
    request<MerchantItem>("/merchants", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateMerchant: (
    merchantId: string,
    payload: { risk_tier?: string; status?: string }
  ) =>
    request<MerchantItem>(`/merchants/${merchantId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getRules: () => request<RiskRuleItem[]>("/merchants/rules"),

  updateRule: (ruleId: string, payload: { enabled?: boolean; points?: number }) =>
    request<RiskRuleItem>(`/merchants/rules/${ruleId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getModelMetrics: (merchantId?: string) => {
    const qs = merchantId ? `?merchant_id=${encodeURIComponent(merchantId)}` : "";
    return request<ModelMetricsResponse>(`/models/metrics${qs}`);
  },

  getAuditLogs: (params: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") sp.set(k, String(v));
    });
    return request<AuditLogsResponse>(`/audit-logs?${sp.toString()}`);
  },

  demoGenerate: (payload: { merchant_id?: string; count: number; scenario_mix: string }) =>
    request<DemoBatchOut>("/demo/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  demoReplay: (payload: { merchant_id?: string }) =>
    request<DemoBatchOut>("/demo/replay", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  demoReset: (payload: { merchant_id?: string }) =>
    request<{
      status: string;
      deleted_transactions: number;
      deleted_alerts: number;
      deleted_cases: number;
      audit_logs_preserved: boolean;
    }>("/demo/reset", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
