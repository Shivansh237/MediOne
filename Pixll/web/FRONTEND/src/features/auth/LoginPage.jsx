import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { HeartPulse, UserRound, HeartHandshake } from 'lucide-react';

// One-tap demo sign-in (idea from Chinmay's quick login). Only shown when the
// demo passwords are set at build time, so normal builds never include them.
// These are the synthetic seed accounts, never real users.
const DEMO_ACCOUNTS = [
  { label: 'Try as Lakshmi', hint: 'elder', email: 'elder@medione.demo', password: import.meta.env.VITE_DEMO_ELDER_PASSWORD, icon: UserRound },
  { label: 'Try as Arjun', hint: 'family', email: 'caregiver@medione.demo', password: import.meta.env.VITE_DEMO_CAREGIVER_PASSWORD, icon: HeartHandshake },
].filter((a) => a.password);

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const next = new URLSearchParams(location.search).get('next');

  async function signIn(emailToUse, passwordToUse) {
    setError('');
    setLoading(true);
    try {
      const role = await login(emailToUse, passwordToUse);
      if (next) return navigate(next, { replace: true });
      navigate(role === 'ELDER' ? '/elder/today' : '/caregiver/dashboard', { replace: true });
    } catch (err) {
      setError(err?.offline ? "You're offline. Connect to the internet to sign in." : err?.message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    signIn(email, password);
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <HeartPulse size={28} />
          <h1>MediOne</h1>
        </div>
        <p className="muted-text">Your medicines, on time, every day.</p>

        <form onSubmit={handleSubmit} className="login-form">
          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </label>

          <button className="primary-button" type="submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {DEMO_ACCOUNTS.length > 0 && (
          <div className="demo-logins">
            <p className="muted-text">Or try the demo in one tap</p>
            {DEMO_ACCOUNTS.map(({ label, hint, email: demoEmail, password: demoPassword, icon: Icon }) => (
              <button
                key={demoEmail}
                type="button"
                className="secondary-button"
                disabled={loading}
                onClick={() => signIn(demoEmail, demoPassword)}
              >
                <Icon size={18} /> {label} <span className="muted-text">({hint})</span>
              </button>
            ))}
          </div>
        )}

        <p className="login-footer">
          New here? <Link to="/register">Create an account</Link>
        </p>
        <p className="login-demo muted-text">
          Demo: elder@medione.demo or caregiver@medione.demo
        </p>
      </div>
    </div>
  );
}
