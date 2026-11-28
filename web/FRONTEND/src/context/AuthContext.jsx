import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    api
      .get('/api/auth/me')
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  const login = useCallback(async (email, password) => {
    const { role } = await api.post('/api/auth/login', { email, password });
    const me = await api.get('/api/auth/me');
    setUser(me);
    return role;
  }, []);

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout', {});
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, login, logout, isLoading: user === undefined }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
