import { Link, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import EmptyState from './EmptyState.jsx';

/**
 * Role guard (use inside a ProtectedRoute): renders the nested routes only for users with `role`.
 * UI-level only, like ProtectedRoute: real access control must be enforced by a server.
 */
export default function RoleRoute({ role = 'admin' }) {
  const { user } = useAuth();
  if (user?.role === role) return <Outlet />;
  return (
    <EmptyState title="Admins only" message="You don't have permission to open this page.">
      <Link to="/seller/dashboard" className="button button-outline">Back to dashboard</Link>
    </EmptyState>
  );
}
