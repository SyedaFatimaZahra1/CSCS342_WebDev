
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import { apiRequest } from "../api";

const AuthContext = createContext(null);

const TOKEN_KEY = "algotrace_token";

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() =>
    localStorage.getItem(TOKEN_KEY)
  );

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const login = async (username, password) => {
    const result = await apiRequest("/auth/login/", {
      method: "POST",
      body: { username, password },
    });

    localStorage.setItem(TOKEN_KEY, result.token);
    setToken(result.token);
    setUser(result.user);

    return result.user;
  };

  const register = async (username, email, password) => {
    const result = await apiRequest("/auth/register/", {
      method: "POST",
      body: { username, email, password },
    });

    localStorage.setItem(TOKEN_KEY, result.token);
    setToken(result.token);
    setUser(result.user);

    return result.user;
  };

  useEffect(() => {
    let active = true;

    async function loadUser() {
      if (!token) {
        if (active) {
          setUser(null);
          setLoading(false);
        }
        return;
      }

      try {
        const currentUser = await apiRequest("/auth/me/", {
          token,
        });

        if (active) {
          setUser(currentUser);
        }
      } catch {
        if (active) {
          localStorage.removeItem(TOKEN_KEY);
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    setLoading(true);
    loadUser();

    return () => {
      active = false;
    };
  }, [token]);

  const value = {
    user,
    token,
    loading,
    isAuthenticated: Boolean(token && user),
    login,
    register,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }

  return context;
}
