/**
 * AuthContext Module
 *
 * Responsibilities:
 * - Provide global authentication and account management state
 * - Handle site unlocking via passcode verification
 * - Manage and refresh linked cloud storage accounts
 * - Check backend auth configuration on startup
 *
 * Boundaries:
 * - Does not handle raw API calls (delegated to apiClient)
 * - Does not manage persistent user sessions (delegated to sessionStorage)
 */


import React, { useState, useEffect, useCallback } from 'react';
import { AuthContext, type Account } from './AuthContext.types';
export type { Account };
export { AuthContext };

import { apiClient } from "../../services/apiClient";

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isUnlocked, setIsUnlocked] = useState(() => {
    return sessionStorage.getItem('site_unlocked') === 'true';
  });
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem('access_token');
  });
  const [error, setError] = useState<string | null>(null);
  const [connectedAccounts, setConnectedAccounts] = useState<Account[]>([]);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(false);

  const refreshAccounts = useCallback(async () => {
    if (!isUnlocked) return;
    setIsLoadingAccounts(true);
    try {
      const accounts = await apiClient.get<Account[]>('/accounts/');
      setConnectedAccounts(accounts);
    } catch (err: unknown) {
      console.error('Failed to fetch accounts:', err);
      // If unauthorized, reset unlock state
      const errorMessage = err instanceof Error ? err.message : String(err);
      if (errorMessage.includes('401')) {
        setIsUnlocked(false);
        setToken(null);
        sessionStorage.removeItem('site_unlocked');
        localStorage.removeItem('access_token');
      }
    } finally {
      setIsLoadingAccounts(false);
    }
  }, [isUnlocked]);

  const logoutAccount = async (id: number) => {
    try {
      await apiClient.delete(`/accounts/${id}`);
      await refreshAccounts();
    } catch (err) {
      console.error('Failed to logout account:', err);
      throw err;
    }
  };

  // Check backend auth configuration on startup
  useEffect(() => {
    const checkAuthStatus = async () => {
      try {
        const baseUrl = import.meta.env.VITE_API_BASE_URL;
        const response = await fetch(`${baseUrl}/auth/status`);
        const data = await response.json();

        if (!data.require_auth) {
          setIsUnlocked(true);
          sessionStorage.setItem('site_unlocked', 'true');
        } else {
          const savedToken = localStorage.getItem('access_token');
          if (!savedToken) {
            setIsUnlocked(false);
            sessionStorage.removeItem('site_unlocked');
          }
        }
      } catch (err) {
        console.error('Failed to check auth status:', err);
        // On error, default to requiring auth (safe fallback)
      } finally {
        setIsCheckingAuth(false);
      }
    };

    checkAuthStatus();
  }, []);

  useEffect(() => {
    if (isUnlocked) {
      refreshAccounts();
    }
  }, [isUnlocked, refreshAccounts]);

  const unlock = async (passcode: string) => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: passcode }),
      });

      if (!response.ok) {
        throw new Error('Invalid credentials');
      }

      const data = await response.json();
      localStorage.setItem('access_token', data.access_token);
      setToken(data.access_token);

      setIsUnlocked(true);
      setError(null);
      sessionStorage.setItem('site_unlocked', 'true');
      return true;
    } catch (err) {
      console.error('Login error:', err);
      setError('Incorrect passcode. Please try again.');
      return false;
    }
  };

  const login = async (username: string, passcode: string) => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: passcode }),
      });

      if (!response.ok) {
        throw new Error('Invalid credentials');
      }

      const data = await response.json();
      localStorage.setItem('access_token', data.access_token);
      setToken(data.access_token);

      setIsUnlocked(true);
      setError(null);
      sessionStorage.setItem('site_unlocked', 'true');
      return true;
    } catch (err) {
      console.error('Login error:', err);
      setError('Incorrect username or passcode. Please try again.');
      return false;
    }
  };

  // Listen for Google login success message from OAuth popup
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'google-auth-success' && event.data.token) {
        const receivedToken = event.data.token;
        localStorage.setItem('access_token', receivedToken);
        setToken(receivedToken);
        setIsUnlocked(true);
        setError(null);
        sessionStorage.setItem('site_unlocked', 'true');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const googleLogin = async () => {
    try {
      const baseUrl = import.meta.env.VITE_API_BASE_URL;
      const response = await fetch(`${baseUrl}/auth/google/login`);
      if (!response.ok) {
        throw new Error('Failed to start Google login');
      }
      const data = await response.json();
      window.open(data.auth_url, '_blank', 'width=500,height=600');
    } catch (err) {
      console.error('Failed to start Google login:', err);
      setError('Failed to initiate Google Sign-In.');
    }
  };

  return (
    <AuthContext.Provider value={{
      isUnlocked,
      isCheckingAuth,
      token,
      unlock,
      login,
      error,
      connectedAccounts,
      isLoadingAccounts,
      refreshAccounts,
      logoutAccount,
      googleLogin,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

