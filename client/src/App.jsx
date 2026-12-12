import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/common/ErrorBoundary.jsx';
import { GuestRoute } from './components/auth/GuestRoute.jsx';
import { ProtectedRoute } from './components/auth/ProtectedRoute.jsx';
import { AppLayout } from './layouts/AppLayout.jsx';
import { AuthLayout } from './layouts/AuthLayout.jsx';
import { AnalyticsPage } from './pages/analytics/AnalyticsPage.jsx';
import { ApplicationDetailPage } from './pages/applications/ApplicationDetailPage.jsx';
import { ApplicationsPage } from './pages/applications/ApplicationsPage.jsx';
import { EditApplicationPage } from './pages/applications/EditApplicationPage.jsx';
import { NewApplicationPage } from './pages/applications/NewApplicationPage.jsx';
import { LoginPage } from './pages/auth/LoginPage.jsx';
import { RegisterPage } from './pages/auth/RegisterPage.jsx';
import { DashboardPage } from './pages/dashboard/DashboardPage.jsx';
import { InterviewsPage } from './pages/interviews/InterviewsPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { ProfilePage } from './pages/profile/ProfilePage.jsx';
import { SettingsPage } from './pages/profile/SettingsPage.jsx';
import { SystemStatusPage } from './pages/SystemStatusPage.jsx';
import { ROUTES } from './utils/routes.js';

/**
 * Complete ApplyTrack frontend route table combining public status, guest auth routes,
 * protected core application pages, and fallback 404 handling.
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route element={<AuthLayout />}>
          <Route path={ROUTES.LOGIN} element={<LoginPage />} />
          <Route path={ROUTES.REGISTER} element={<RegisterPage />} />
        </Route>
      </Route>

      <Route element={<AppLayout />}>
        <Route path={ROUTES.HOME} element={<SystemStatusPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path={ROUTES.DASHBOARD} element={<DashboardPage />} />
          <Route path={ROUTES.APPLICATIONS}>
            <Route index element={<ApplicationsPage />} />
            <Route path="new" element={<NewApplicationPage />} />
            <Route path=":id" element={<ApplicationDetailPage />} />
            <Route path=":id/edit" element={<EditApplicationPage />} />
          </Route>
          <Route path={ROUTES.INTERVIEWS} element={<InterviewsPage />} />
          <Route path={ROUTES.ANALYTICS} element={<AnalyticsPage />} />
          <Route path={ROUTES.PROFILE} element={<ProfilePage />} />
          <Route path={ROUTES.SETTINGS} element={<SettingsPage />} />
        </Route>
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ErrorBoundary>
  );
}
