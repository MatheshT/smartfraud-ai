import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { LoginPage } from "../pages/LoginPage";
import { AuthProvider } from "../lib/auth";
import * as apiModule from "../lib/api";

describe("LoginPage", () => {
  it("renders demo accounts and submits login credentials", async () => {
    const loginSpy = vi.spyOn(apiModule.api, "login").mockResolvedValue({
      access_token: "test.jwt.token",
      token_type: "bearer",
      expires_at: "2026-12-05T00:00:00Z",
      user: {
        id: "usr_1",
        email: "admin@smartfraud.ai",
        full_name: "Admin",
        role: "admin",
        merchant_id: null,
        is_active: true,
        created_at: "2026-12-04T00:00:00Z",
      },
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>
    );

    await userEvent.click(screen.getByText("Platform Admin"));
    const emailInput = screen.getByLabelText("Email Address") as HTMLInputElement;
    expect(emailInput.value).toBe("admin@smartfraud.ai");

    await userEvent.click(screen.getByRole("button", { name: "Sign In" }));
    expect(loginSpy).toHaveBeenCalledWith("admin@smartfraud.ai", "SmartFraud!Demo2026");
    loginSpy.mockRestore();
  });
});
