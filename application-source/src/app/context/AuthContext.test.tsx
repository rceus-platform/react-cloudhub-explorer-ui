/**
 * AuthContext Tests
 *
 * Responsibilities:
 * - Validate site unlocking logic with correct/incorrect passcodes
 * - Verify account fetching and state management
 * - Test account logout and state synchronization
 * - Ensure session persistence via sessionStorage
 * - Verify auth-disabled auto-unlock via /auth/status
 *
 * Boundaries:
 * - Does not test individual account provider login flows
 */

import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { AuthProvider } from "./AuthContext";
import { useAuth } from "../../hooks/useAuth";
import { apiClient } from "../../services/apiClient";
import React from "react";

vi.mock("../../services/apiClient", () => ({
    apiClient: {
        get: vi.fn(),
        delete: vi.fn(),
    },
}));

/** Helper to mock fetch for /auth/status */
const mockAuthStatus = (requireAuth: boolean) => {
    (globalThis.fetch as Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ require_auth: requireAuth }),
    });
};

/** Main test suite for the global authentication and account management context */
describe("AuthContext", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        sessionStorage.clear();
        localStorage.clear();
        globalThis.fetch = vi.fn();
    });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
        <AuthProvider>{children}</AuthProvider>
    );

    it("should auto-unlock when auth is disabled", async () => {
        mockAuthStatus(false);
        (apiClient.get as Mock).mockResolvedValue([]);

        const { result } = renderHook(() => useAuth(), { wrapper });

        await waitFor(() => {
            expect(result.current.isCheckingAuth).toBe(false);
        });

        expect(result.current.isUnlocked).toBe(true);
        expect(sessionStorage.getItem("site_unlocked")).toBe("true");
    });

    it("should remain locked when auth is enabled", async () => {
        mockAuthStatus(true);

        const { result } = renderHook(() => useAuth(), { wrapper });

        await waitFor(() => {
            expect(result.current.isCheckingAuth).toBe(false);
        });

        expect(result.current.isUnlocked).toBe(false);
    });

    it("should default to locked on auth status fetch failure", async () => {
        (globalThis.fetch as Mock).mockRejectedValueOnce(
            new Error("Network error"),
        );

        const consoleSpy = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
        const { result } = renderHook(() => useAuth(), { wrapper });

        await waitFor(() => {
            expect(result.current.isCheckingAuth).toBe(false);
        });

        expect(result.current.isUnlocked).toBe(false);
        expect(consoleSpy).toHaveBeenCalledWith(
            "Failed to check auth status:",
            expect.any(Error),
        );
        consoleSpy.mockRestore();
    });

    it("should initialize with locked state by default", async () => {
        mockAuthStatus(true);
        const { result } = renderHook(() => useAuth(), { wrapper });

        await waitFor(() => {
            expect(result.current.isCheckingAuth).toBe(false);
        });

        expect(result.current.isUnlocked).toBe(false);
    });

    it("should unlock correctly with valid passcode", async () => {
        mockAuthStatus(true);
        (apiClient.get as Mock).mockResolvedValue([]);

        const { result } = renderHook(() => useAuth(), { wrapper });

        await waitFor(() => {
            expect(result.current.isCheckingAuth).toBe(false);
        });

        // Mock successful login
        (globalThis.fetch as Mock).mockResolvedValueOnce({
            ok: true,
            json: async () => ({ access_token: "fake_token" }),
        });

        await act(async () => {
            const success = await result.current.unlock("8080");
            expect(success).toBe(true);
        });

        expect(result.current.isUnlocked).toBe(true);
        expect(sessionStorage.getItem("site_unlocked")).toBe("true");
    });

    it("should set error state with invalid passcode", async () => {
        mockAuthStatus(true);

        const { result } = renderHook(() => useAuth(), { wrapper });

        await waitFor(() => {
            expect(result.current.isCheckingAuth).toBe(false);
        });

        // Mock failed login
        (globalThis.fetch as Mock).mockResolvedValueOnce({
            ok: false,
            status: 401,
        });

        const consoleSpy = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});

        await act(async () => {
            const success = await result.current.unlock("wrong");
            expect(success).toBe(false);
        });

        expect(result.current.isUnlocked).toBe(false);
        expect(result.current.error).toBe(
            "Incorrect passcode. Please try again.",
        );
        consoleSpy.mockRestore();
    });

    it("should fetch accounts when unlocked", async () => {
        mockAuthStatus(false);
        const mockAccounts = [
            { id: 1, email: "test@mega.nz", provider: "mega", label: "Work" },
        ];
        (apiClient.get as Mock).mockResolvedValue(mockAccounts);

        const { result } = renderHook(() => useAuth(), { wrapper });

        await waitFor(() => {
            expect(result.current.isUnlocked).toBe(true);
        });

        await waitFor(() => {
            expect(apiClient.get).toHaveBeenCalledWith("/accounts/");
            expect(result.current.connectedAccounts).toEqual(mockAccounts);
        });
    });

    it("should handle account logout", async () => {
        mockAuthStatus(false);
        const mockAccounts = [
            { id: 1, email: "test@mega.nz", provider: "mega", label: "Work" },
        ];
        (apiClient.get as Mock).mockResolvedValue(mockAccounts);

        const { result } = renderHook(() => useAuth(), { wrapper });

        await waitFor(() => {
            expect(result.current.isUnlocked).toBe(true);
        });

        (apiClient.get as Mock).mockResolvedValue([]);

        await act(async () => {
            await result.current.logoutAccount(1);
        });

        expect(apiClient.delete).toHaveBeenCalledWith("/accounts/1");
        await waitFor(() => {
            expect(result.current.connectedAccounts).toEqual([]);
        });
    });

    it("should handle error during account fetching", async () => {
        mockAuthStatus(false);
        const consoleSpy = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
        (apiClient.get as Mock).mockRejectedValue(new Error("Network Error"));

        const { result } = renderHook(() => useAuth(), { wrapper });

        await waitFor(() => {
            expect(result.current.isUnlocked).toBe(true);
        });

        await waitFor(() => {
            expect(consoleSpy).toHaveBeenCalledWith(
                "Failed to fetch accounts:",
                expect.any(Error),
            );
        });
        consoleSpy.mockRestore();
    });

    it("should handle error during account logout", async () => {
        mockAuthStatus(false);
        const consoleSpy = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
        (apiClient.get as Mock).mockResolvedValue([]);
        (apiClient.delete as Mock).mockRejectedValue(
            new Error("Delete Failed"),
        );

        const { result } = renderHook(() => useAuth(), { wrapper });

        await waitFor(() => {
            expect(result.current.isUnlocked).toBe(true);
        });

        await expect(result.current.logoutAccount(1)).rejects.toThrow(
            "Delete Failed",
        );
        expect(consoleSpy).toHaveBeenCalledWith(
            "Failed to logout account:",
            expect.any(Error),
        );

        consoleSpy.mockRestore();
    });

    it("should initiate googleLogin and open popup window", async () => {
        mockAuthStatus(true);
        const windowOpenSpy = vi.spyOn(window, "open").mockImplementation(() => null);

        const { result } = renderHook(() => useAuth(), { wrapper });

        await waitFor(() => {
            expect(result.current.isCheckingAuth).toBe(false);
        });

        (globalThis.fetch as Mock).mockResolvedValueOnce({
            ok: true,
            json: async () => ({ auth_url: "https://accounts.google.com/o/oauth2/v2/auth" }),
        });

        await act(async () => {
            await result.current.googleLogin();
        });

        expect(windowOpenSpy).toHaveBeenCalledWith(
            "https://accounts.google.com/o/oauth2/v2/auth",
            "_blank",
            "width=500,height=600"
        );
        windowOpenSpy.mockRestore();
    });

    it("should unlock site on google-auth-success message event", async () => {
        mockAuthStatus(true);
        (apiClient.get as Mock).mockResolvedValue([]);

        const { result } = renderHook(() => useAuth(), { wrapper });

        await waitFor(() => {
            expect(result.current.isCheckingAuth).toBe(false);
        });

        expect(result.current.isUnlocked).toBe(false);

        act(() => {
            window.dispatchEvent(
                new MessageEvent("message", {
                    data: {
                        type: "google-auth-success",
                        token: "google-jwt-token-xyz",
                    },
                })
            );
        });

        await waitFor(() => {
            expect(result.current.isUnlocked).toBe(true);
        });

        expect(result.current.token).toBe("google-jwt-token-xyz");
        expect(localStorage.getItem("access_token")).toBe("google-jwt-token-xyz");
        expect(sessionStorage.getItem("site_unlocked")).toBe("true");
    });
});

