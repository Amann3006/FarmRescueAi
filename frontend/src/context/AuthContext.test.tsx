import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./AuthContext";
import { api, getStoredTokens, setStoredTokens } from "@/services/api";

function AuthHarness() {
  const { user, isLoading, logout } = useAuth();
  if (isLoading) return <div>Loading</div>;
  return (
    <div>
      <span data-testid="auth-user">{user ? user.email : "anonymous"}</span>
      <button type="button" onClick={() => void logout()}>
        Sign out
      </button>
    </div>
  );
}

describe("AuthContext logout token revocation", () => {
  const originalAdapter = api.defaults.adapter;

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    localStorage.clear();
  });

  it("sends Authorization Bearer header and refresh body, waits for 200, and clears local state", async () => {
    const access = "access-token-123";
    const refresh = "refresh-token-456";
    setStoredTokens({ access, refresh });

    let capturedAuthHeader: string | undefined;
    let capturedBody: unknown;
    let tokensDuringLogoutCall: ReturnType<typeof getStoredTokens> = null;
    let logoutCallCount = 0;

    api.defaults.adapter = async (config) => {
      if (config.url?.includes("/auth/profile/")) {
        return {
          data: {
            id: 1,
            email: "farmer@farmrescue.demo",
            full_name: "Ramesh Patil",
            phone: "",
            role: "farmer",
            is_verified: true,
            is_suspended: false,
            created_at: "2026-12-18T00:00:00Z",
          },
          status: 200,
          statusText: "OK",
          headers: {},
          config,
        };
      }
      if (config.url?.includes("/auth/logout/")) {
        logoutCallCount += 1;
        capturedAuthHeader = String(
          config.headers?.Authorization ?? config.headers?.authorization ?? ""
        );
        capturedBody =
          typeof config.data === "string" ? JSON.parse(config.data) : config.data;
        tokensDuringLogoutCall = getStoredTokens();
        return {
          data: { detail: "Signed out and refresh token revoked." },
          status: 200,
          statusText: "OK",
          headers: {},
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.url}`);
    };

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("auth-user")).toHaveTextContent(
        "farmer@farmrescue.demo"
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    });

    await waitFor(() => {
      expect(screen.getByTestId("auth-user")).toHaveTextContent("anonymous");
    });

    expect(logoutCallCount).toBe(1);
    expect(capturedAuthHeader).toBe(`Bearer ${access}`);
    expect(capturedBody).toEqual({ refresh });
    expect(tokensDuringLogoutCall).toEqual({ access, refresh });
    expect(getStoredTokens()).toBeNull();
  });

  it("clears local tokens and auth state even when logout API fails, and deduplicates concurrent calls", async () => {
    const access = "access-token-abc";
    const refresh = "refresh-token-xyz";
    setStoredTokens({ access, refresh });

    let logoutCallCount = 0;
    let rejectLogout: ((err: Error) => void) | null = null;

    api.defaults.adapter = (config) => {
      if (config.url?.includes("/auth/profile/")) {
        return Promise.resolve({
          data: {
            id: 2,
            email: "buyer@farmrescue.demo",
            full_name: "Ananya Deshmukh",
            phone: "",
            role: "buyer",
            is_verified: true,
            is_suspended: false,
            created_at: "2026-12-18T00:00:00Z",
          },
          status: 200,
          statusText: "OK",
          headers: {},
          config,
        });
      }
      if (config.url?.includes("/auth/logout/")) {
        logoutCallCount += 1;
        return new Promise((_, reject) => {
          rejectLogout = reject;
        });
      }
      return Promise.reject(new Error(`Unexpected request: ${config.url}`));
    };

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("auth-user")).toHaveTextContent(
        "buyer@farmrescue.demo"
      );
    });

    const btn = screen.getByRole("button", { name: "Sign out" });
    await act(async () => {
      btn.click();
      btn.click();
    });

    // Tokens must remain until the in-flight request finishes, and only 1 call is made
    expect(logoutCallCount).toBe(1);
    expect(getStoredTokens()).toEqual({ access, refresh });

    await act(async () => {
      rejectLogout?.(new Error("Network Error"));
    });

    await waitFor(() => {
      expect(screen.getByTestId("auth-user")).toHaveTextContent("anonymous");
    });
    expect(getStoredTokens()).toBeNull();
  });
});
