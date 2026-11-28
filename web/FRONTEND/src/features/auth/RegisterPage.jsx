import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HeartPulse } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ displayName: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      await register({ ...form, timezone });
      navigate('/elder/medicines/new', { replace: true });
    } catch (err) {
      setError(err?.message || 'Could not create the account.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <HeartPulse size={28} />
          <h1>Create your account</h1>
        </div>
        <p className="muted-text">It takes a minute. Next, you'll add your first medicine.</p>

        <form onSubmit={handleSubmit} className="login-form">
          {error && <p className="login-error" role="alert">{error}</p>}
          <label>
            Your name
            <input value={form.displayName} onChange={set('displayName')} required autoComplete="name" />
          </label>
          <label>
            Email
            <input type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
          </label>
          <label>
            Password <span className="optional">(at least 8 characters)</span>
            <input type="password" value={form.password} onChange={set('password')} required minLength={8} autoComplete="new-password" />
          </label>
          <button className="primary-button" type="submit" disabled={loading}>
            {loading ? 'Creating…' : 'Create account'}
          </button>
        </form>

        <p className="login-footer">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
