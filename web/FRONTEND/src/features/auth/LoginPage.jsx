import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { HeartPulse, UserCheck, ShieldCheck } from 'lucide-react';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const next = new URLSearchParams(location.search).get('next');

  async function performLogin(targetEmail, targetPassword) {
    setError('');
    setLoading(true);
    try {
      const role = await login(targetEmail, targetPassword);
      if (next) return navigate(next, { replace: true });
      navigate(
        role === 'ELDER' ? '/elder/today' : '/caregiver/dashboard',
        { replace: true }
      );
    } catch (err) {
      setError(err?.message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    await performLogin(email, password);
  }

  const handleQuickElder = () => {
    setEmail('elder.demo@medicinecompanion.local');
    setPassword('demo123');
    performLogin('elder.demo@medicinecompanion.local', 'demo123');
  };

  const handleQuickCaregiver = () => {
    setEmail('caregiver.demo@medicinecompanion.local');
    setPassword('demo123');
    performLogin('caregiver.demo@medicinecompanion.local', 'demo123');
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <HeartPulse size={28} />
          <h1>Medicine Companion</h1>
        </div>
        <p className="muted-text">Sign in to manage your medications</p>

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
              placeholder="e.g. elder.demo@medicinecompanion.local"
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
              placeholder="••••••••"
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

        <div className="demo-login-divider">
          <span>OR QUICK ACCESS</span>
        </div>

        <div className="demo-quick-buttons">
          <button
            type="button"
            className="demo-pill-btn elder"
            onClick={handleQuickElder}
            disabled={loading}
          >
            <UserCheck size={16} />
            <span>Sign In as Senior (Elder)</span>
          </button>

          <button
            type="button"
            className="demo-pill-btn caregiver"
            onClick={handleQuickCaregiver}
            disabled={loading}
          >
            <ShieldCheck size={16} />
            <span>Sign In as Caregiver</span>
          </button>
        </div>
      </div>
    </div>
  );
}
