import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { getSafeRedirectTarget } from '../../utils/authNavigation.js';
import { ROUTES } from '../../utils/routes.js';
import { RouteLoadingScreen } from './RouteLoadingScreen.jsx';

/**
 * Route guard for guest-only authentication screens (/login, /register).
 * Redirects already-authenticated users to their preserved destination or /dashboard.
 */
export function GuestRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <RouteLoadingScreen message="Loading authentication..." />;
  }

  if (isAuthenticated) {
    const target = getSafeRedirectTarget(location.state?.from, ROUTES.DASHBOARD);
    return <Navigate to={target} replace />;
  }

  return children ?? <Outlet />;
}

export default GuestRoute;
