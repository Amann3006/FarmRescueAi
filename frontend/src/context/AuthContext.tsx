import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { api, getStoredTokens, setStoredTokens } from "@/services/api";
import type { User } from "@/types";

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: Record<string, unknown>) => Promise<User>;
  logout: () => void;
  refreshProfile: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshProfile = useCallback(async (): Promise<User | null> => {
    const tokens = getStoredTokens();
    if (!tokens?.access) {
      setUser(null);
      setIsLoading(false);
      return null;
    }
    try {
      const resp = await api.get<User>("/auth/profile/");
      setUser(resp.data);
      return resp.data;
    } catch {
      setStoredTokens(null);
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const login = async (email: string, password: string): Promise<User> => {
    const resp = await api.post<{
      user: User;
      tokens: { access: string; refresh: string };
    }>("/auth/login/", { email, password });
    setStoredTokens(resp.data.tokens);
    setUser(resp.data.user);
    return resp.data.user;
  };

  const register = async (payload: Record<string, unknown>): Promise<User> => {
    const resp = await api.post<{
      user: User;
      tokens: { access: string; refresh: string };
    }>("/auth/register/", payload);
    setStoredTokens(resp.data.tokens);
    setUser(resp.data.user);
    return resp.data.user;
  };

  const logout = () => {
    setStoredTokens(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, isLoading, login, register, logout, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
