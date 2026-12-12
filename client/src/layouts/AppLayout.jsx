import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Briefcase,
  BriefcaseBusiness,
  Calendar,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  User,
  X,
} from 'lucide-react';
import { Badge, Button } from '../components/common/index.js';
import { useAuth } from '../hooks/useAuth.js';
import { cn } from '../utils/cn.js';
import { APP_NAV_ITEMS, ROUTES } from '../utils/routes.js';

const NAV_ICONS = {
  dashboard: LayoutDashboard,
  applications: Briefcase,
  interviews: Calendar,
  analytics: BarChart3,
  profile: User,
  settings: Settings,
};

function getHeaderTitle(pathname = '/') {
  if (pathname === ROUTES.DASHBOARD) return 'Dashboard';
  if (pathname === ROUTES.APPLICATIONS) return 'Applications';
  if (pathname === ROUTES.APPLICATIONS_NEW) return 'New Application';
  if (/^\/applications\/[^/]+\/edit$/.test(pathname)) return 'Edit Application';
  if (/^\/applications\/[^/]+$/.test(pathname)) return 'Application Details';
  if (pathname === ROUTES.INTERVIEWS) return 'Interviews';
  if (pathname === ROUTES.ANALYTICS) return 'Analytics';
  if (pathname === ROUTES.PROFILE) return 'Profile';
  if (pathname === ROUTES.SETTINGS) return 'Settings';
  if (pathname === ROUTES.HOME) return 'System Status';
  return 'ApplyTrack Workspace';
}

function getUserInitials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'U';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function SidebarNav({ onNavigate }) {
  return (
    <nav aria-label="Primary Navigation" className="flex-1 space-y-1 px-3 py-4">
      {APP_NAV_ITEMS.map((item) => {
        const Icon = NAV_ICONS[item.icon] || LayoutDashboard;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary'
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

function SidebarFooter({ user, isAuthenticated, isLoggingOut, onLogout, onNavigate }) {
  return (
    <div className="border-t border-surface-border p-3 space-y-2">
      <NavLink
        to={ROUTES.HOME}
        end
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            'flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors',
            isActive
              ? 'bg-brand-50 text-brand-700'
              : 'text-ink-muted hover:bg-surface-muted hover:text-ink-primary'
          )
        }
      >
        <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>System Health</span>
      </NavLink>

      {isAuthenticated && user ? (
        <div className="rounded-lg border border-surface-border bg-surface-muted/60 p-2.5 space-y-2">
          <Link
            to={ROUTES.PROFILE}
            onClick={onNavigate}
            className="flex items-center gap-2.5 min-w-0 rounded-md hover:opacity-90"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
              {getUserInitials(user.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-ink-primary">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-ink-muted">
                {user.email}
              </p>
            </div>
          </Link>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onLogout}
            disabled={isLoggingOut}
            className="w-full justify-center"
          >
            {isLoggingOut ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Signing out...
              </>
            ) : (
              <>
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </>
            )}
          </Button>
        </div>
      ) : (
        <Link
          to={ROUTES.LOGIN}
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
        >
          <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Sign In</span>
        </Link>
      )}
    </div>
  );
}

/**
 * Primary responsive SaaS application shell with persistent sidebar on desktop,
 * mobile navigation drawer, active route header, theme shortcut, and logout control.
 */
export function AppLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const closeMobileMenu = () => setMobileMenuOpen(false);
  const currentPageTitle = getHeaderTitle(location.pathname);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setMobileMenuOpen(false);

    try {
      const result = await logout();
      navigate(ROUTES.LOGIN, {
        replace: true,
        state: {
          successMessage: result?.message || 'Logged out successfully.',
        },
      });
    } catch (err) {
      const detail =
        err?.message && typeof err.message === 'string'
          ? err.message
          : 'Unable to reach the server.';
      navigate(ROUTES.LOGIN, {
        replace: true,
        state: {
          errorMessage: `Signed out of this browser, but server-side logout failed (${detail}). Your session cookie may still be active until it expires.`,
        },
      });
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-canvas text-ink-primary flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-brand-600 focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to content
      </a>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-surface-border lg:bg-surface-card">
        <div className="flex h-16 items-center gap-2.5 border-b border-surface-border px-5">
          <Link to={isAuthenticated ? ROUTES.DASHBOARD : ROUTES.HOME} className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white shadow-2xs">
              <BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base font-semibold tracking-tight text-ink-primary">
              ApplyTrack
            </span>
          </Link>
        </div>

        <SidebarNav />

        <SidebarFooter
          user={user}
          isAuthenticated={isAuthenticated}
          isLoggingOut={isLoggingOut}
          onLogout={handleLogout}
        />
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
        >
          <div
            className="fixed inset-0 bg-stone-950/40 backdrop-blur-2xs"
            onClick={closeMobileMenu}
          />
          <aside className="relative z-10 flex w-72 max-w-[80vw] flex-col border-r border-surface-border bg-surface-card shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-surface-border px-5">
              <Link
                to={isAuthenticated ? ROUTES.DASHBOARD : ROUTES.HOME}
                onClick={closeMobileMenu}
                className="flex items-center gap-2.5"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
                  <BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-base font-semibold tracking-tight text-ink-primary">
                  ApplyTrack
                </span>
              </Link>
              <button
                type="button"
                onClick={closeMobileMenu}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <SidebarNav onNavigate={closeMobileMenu} />

            <SidebarFooter
              user={user}
              isAuthenticated={isAuthenticated}
              isLoggingOut={isLoggingOut}
              onLogout={handleLogout}
              onNavigate={closeMobileMenu}
            />
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-surface-border bg-surface-card/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-surface-border bg-surface-card p-2 text-ink-secondary hover:bg-surface-muted hover:text-ink-primary lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <span className="block truncate text-sm font-semibold text-ink-primary">
                {currentPageTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isAuthenticated && user ? (
              <>
                <Link
                  to={ROUTES.SETTINGS}
                  aria-label="Appearance and theme settings"
                  title={`Theme: ${user.themePreference || 'system'}`}
                  className="rounded-lg border border-surface-border bg-surface-card p-2 text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
                >
                  {user.themePreference === 'dark' ? (
                    <Moon className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Sun className="h-4 w-4" aria-hidden="true" />
                  )}
                </Link>

                <Link
                  to={ROUTES.PROFILE}
                  className="hidden sm:flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-surface-muted transition-colors"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
                    {getUserInitials(user.name)}
                  </span>
                  <div className="flex flex-col items-start leading-tight">
                    <span className="text-xs font-semibold text-ink-primary">
                      {user.name}
                    </span>
                    <span className="text-[11px] text-ink-muted">{user.email}</span>
                  </div>
                </Link>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  aria-label="Sign out"
                >
                  {isLoggingOut ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {isLoggingOut ? 'Signing out...' : 'Sign out'}
                  </span>
                </Button>
              </>
            ) : (
              <Badge tone="brand">Public Status</Badge>
            )}
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default AppLayout;
