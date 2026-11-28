import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);
const STORAGE_USER_KEY = 'medione_demo_user';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    api
      .get('/api/auth/me')
      .then(setUser)
      .catch(() => {
        try {
          const stored = localStorage.getItem(STORAGE_USER_KEY);
          setUser(stored ? JSON.parse(stored) : null);
        } catch {
          setUser(null);
        }
      });
  }, []);

  const login = useCallback(async (email, password) => {
    try {
      const { role } = await api.post('/api/auth/login', { email, password });
      const me = await api.get('/api/auth/me');
      setUser(me);
      localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(me));
      return role;
    } catch {
      // Offline / Demo fallback
      const isCaregiver = email.toLowerCase().includes('caregiver') || password === 'caregiver';
      const demoUser = isCaregiver
        ? {
            id: 'demo-caregiver-1',
            displayName: 'Demo Caregiver',
            email: email || 'caregiver.demo@medicinecompanion.local',
            role: 'CAREGIVER',
            timezone: 'Asia/Kolkata',
          }
        : {
            id: 'demo-elder-1',
            displayName: 'Senior Resident',
            email: email || 'elder.demo@medicinecompanion.local',
            role: 'ELDER',
            timezone: 'Asia/Kolkata',
          };

      localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(demoUser));
      setUser(demoUser);
      return demoUser.role;
    }
  }, []);

  const logout = useCallback(async () => {
    localStorage.removeItem(STORAGE_USER_KEY);
    try {
      await api.post('/api/auth/logout', {});
    } catch {
      // Ignored
    }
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
