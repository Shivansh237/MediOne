import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function RequireRole({ role, children }) {
  const { user } = useAuth();

  if (user?.role !== role) {
    const fallback =
      user?.role === 'ELDER' ? '/elder/today' : '/caregiver/dashboard';
    return <Navigate to={fallback} replace />;
  }

  return children;
}
