import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setAuthToken } from '../services/api';
import { clearCache } from '../services/offline';
import { isNative } from '../services/native/platform';
import { confirmIdentity, forgetToken, readToken, saveToken } from '../services/native/biometric';
import { stopAllReminders } from '../services/native/notifications';

const AuthContext = createContext(null);
const LOCK_KEY = 'medione-fingerprint-lock';

export function AuthProvider({ children }) {
  // undefined = still checking, null = signed out
  const [user, setUser] = useState(undefined);
  const [locked, setLocked] = useState(false);

  const loadMe = useCallback(async () => {
    try {
      setUser(await api.get('/api/auth/me', { cache: true }));
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      if (isNative) {
        const token = await readToken();
        if (!token) return setUser(null);
        setAuthToken(token);
        if (localStorage.getItem(LOCK_KEY) === 'on') {
          setLocked(true);
          return;
        }
      }
      await loadMe();
    })();
  }, [loadMe]);

  useEffect(() => {
    const onSignedOut = () => setUser(null);
    window.addEventListener('medione:signed-out', onSignedOut);
    return () => window.removeEventListener('medione:signed-out', onSignedOut);
  }, []);

  const unlock = useCallback(async () => {
    const ok = await confirmIdentity('Unlock MediOne');
    if (ok) {
      setLocked(false);
      await loadMe();
    }
    return ok;
  }, [loadMe]);

  const finishSignIn = useCallback(async (result, email) => {
    if (isNative && result.token) {
      setAuthToken(result.token);
      await saveToken(email, result.token);
    }
    setUser(result.user);
    return result.role;
  }, []);

  const login = useCallback(
    async (email, password) => finishSignIn(await api.post('/api/auth/login', { email, password }), email),
    [finishSignIn]
  );

  const register = useCallback(
    async (details) => finishSignIn(await api.post('/api/auth/register', details), details.email),
    [finishSignIn]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout', {});
    } catch {
      // signing out locally is what matters
    }
    setAuthToken(null);
    await forgetToken();
    await stopAllReminders();
    await clearCache();
    localStorage.removeItem(LOCK_KEY);
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (changes) => {
    const updated = await api.patch('/api/auth/me', changes);
    setUser(updated);
    if (changes.settings?.biometricLock !== undefined) {
      localStorage.setItem(LOCK_KEY, changes.settings.biometricLock ? 'on' : 'off');
    }
    return updated;
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, login, register, logout, updateProfile, locked, unlock, isLoading: user === undefined && !locked }}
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
