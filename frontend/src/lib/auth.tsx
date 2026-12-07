import React, { createContext, useContext, useEffect, useState } from "react";
import { AUTH_EXPIRED_EVENT, api } from "./api";
import type { UserProfile } from "../types/api";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const handleAuthExpired = () => {
      localStorage.removeItem("sf_access_token");
      setUser(null);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);

    const token = localStorage.getItem("sf_access_token");
    if (!token) {
      setLoading(false);
      return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    }
    api
      .me()
      .then((profile) => setUser(profile))
      .catch(() => {
        localStorage.removeItem("sf_access_token");
        setUser(null);
      })
      .finally(() => setLoading(false));

    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  }, []);

  const login = async (email: string, password: string): Promise<UserProfile> => {
    const res = await api.login(email, password);
    localStorage.setItem("sf_access_token", res.access_token);
    setUser(res.user);
    return res.user;
  };

  const logout = async (): Promise<void> => {
    try {
      await api.logout();
    } catch {
      // Clear local session even if server already expired token
    }
    localStorage.removeItem("sf_access_token");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
