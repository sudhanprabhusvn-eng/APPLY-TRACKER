import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { buildLoginRedirectState } from '../../utils/authNavigation.js';
import { ROUTES } from '../../utils/routes.js';
import { RouteLoadingScreen } from './RouteLoadingScreen.jsx';

/**
 * Route guard for authenticated workspace routes.
 * Waits for initial AuthContext verification, prevents rendering protected content early,
 * and redirects unauthenticated users to /login with the original URL preserved.
 */
export function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <RouteLoadingScreen message="Verifying your session..." />;
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to={ROUTES.LOGIN}
        replace
        state={buildLoginRedirectState(location)}
      />
    );
  }

  return children ?? <Outlet />;
}

export default ProtectedRoute;
