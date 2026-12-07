import { describe, it, expect, vi, afterEach } from "vitest";
import { buildCsvContent, sanitizeCsvCell } from "../lib/exportCsv";
import { AUTH_EXPIRED_EVENT, ApiError, request } from "../lib/api";

describe("CSV export security sanitization", () => {
  it("neutralizes spreadsheet formula triggers and quotes special characters", () => {
    expect(sanitizeCsvCell("=cmd|'/C calc'!A0")).toBe("'=cmd|'/C calc'!A0");
    expect(sanitizeCsvCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(sanitizeCsvCell("-100")).toBe("'-100");
    expect(sanitizeCsvCell("@RISK")).toBe("'@RISK");
    expect(sanitizeCsvCell("  =HYPERLINK(\"http://evil\")")).toBe(
      '"\'  =HYPERLINK(""http://evil"")"'
    );
    expect(sanitizeCsvCell("Regular, \"quoted\" note")).toBe('"Regular, ""quoted"" note"');
    expect(sanitizeCsvCell(null)).toBe("");
    expect(sanitizeCsvCell(42500)).toBe("42500");
  });

  it("builds valid CRLF CSV payload", () => {
    const csv = buildCsvContent(
      ["ID", "Note"],
      [
        ["tx_1", "=1+1"],
        ["tx_2", "Benign order"],
      ]
    );
    expect(csv).toBe("ID,Note\r\ntx_1,'=1+1\r\ntx_2,Benign order");
  });
});

describe("API request resilience and session expiry handling", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
  });

  it("clears token and emits AUTH_EXPIRED_EVENT on 401 for authenticated routes", async () => {
    localStorage.setItem("sf_access_token", "stale-jwt-token");
    const listener = vi.fn();
    window.addEventListener(AUTH_EXPIRED_EVENT, listener);

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ detail: "Token expired" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(request("/auth/me")).rejects.toMatchObject({
      status: 401,
      message: "Token expired",
    });

    expect(localStorage.getItem("sf_access_token")).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(AUTH_EXPIRED_EVENT, listener);
  });

  it("does not emit AUTH_EXPIRED_EVENT on failed login credentials", async () => {
    const listener = vi.fn();
    window.addEventListener(AUTH_EXPIRED_EVENT, listener);

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ detail: "Invalid email or password." }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(request("/auth/login", { method: "POST" })).rejects.toBeInstanceOf(ApiError);
    expect(listener).not.toHaveBeenCalled();
    window.removeEventListener(AUTH_EXPIRED_EVENT, listener);
  });

  it("aborts and throws 408 ApiError when request exceeds timeout", async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("The operation was aborted", "AbortError"));
          });
        })
    );

    const reqPromise = request("/health", { timeoutMs: 250 });
    const assertion = expect(reqPromise).rejects.toMatchObject({
      status: 408,
      code: "request_timeout",
    });
    await vi.advanceTimersByTimeAsync(300);
    await assertion;
  });
});
