import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { api, getStoredTokens, setStoredTokens } from "@/services/api";
import type { User } from "@/types";

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: Record<string, unknown>) => Promise<User>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const logoutInFlightRef = useRef<Promise<void> | null>(null);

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

  const logout = useCallback(async (): Promise<void> => {
    if (logoutInFlightRef.current) {
      return logoutInFlightRef.current;
    }

    const promise = (async () => {
      const tokens = getStoredTokens();
      const access = tokens?.access;
      const refresh = tokens?.refresh;

      try {
        if (refresh) {
          await api.post(
            "/auth/logout/",
            { refresh },
            access
              ? { headers: { Authorization: `Bearer ${access}` } }
              : undefined
          );
        }
      } catch {
        // Best-effort revocation; local auth state is always cleared in finally
      } finally {
        setStoredTokens(null);
        setUser(null);
        logoutInFlightRef.current = null;
      }
    })();

    logoutInFlightRef.current = promise;
    return promise;
  }, []);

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
