import { useEffect, useState } from 'react';
import { Fingerprint } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function LockScreen() {
  const { unlock, logout } = useAuth();
  const [failed, setFailed] = useState(false);

  const tryUnlock = async () => setFailed(!(await unlock()));

  useEffect(() => {
    tryUnlock();
    // ask once when the app opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="login-page">
      <div className="login-card lock-card">
        <Fingerprint size={56} />
        <h1>MediOne is locked</h1>
        <p className="muted-text">Use your fingerprint or phone PIN to open it.</p>
        {failed && <p className="login-error">That didn't work. Please try again.</p>}
        <button className="primary-button big" onClick={tryUnlock}>
          Unlock
        </button>
        <button className="link-button" onClick={logout}>
          Sign in with password instead
        </button>
      </div>
    </div>
  );
}
