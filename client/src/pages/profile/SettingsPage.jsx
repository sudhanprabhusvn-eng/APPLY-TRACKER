import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { FormAlert } from '../../components/auth/FormAlert.jsx';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
} from '../../components/common/index.js';
import { ThemeSelector } from '../../components/profile/ThemeSelector.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import profileService from '../../services/profileService.js';
import { ROUTES } from '../../utils/routes.js';

/**
 * Appearance and session security settings page (`/settings`).
 */
export function SettingsPage() {
  useDocumentTitle('Settings');

  const navigate = useNavigate();
  const { user, updateUser, logout } = useAuth();

  const [isSavingTheme, setIsSavingTheme] = useState(false);
  const [themeFeedback, setThemeFeedback] = useState(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const currentTheme = user?.themePreference || 'system';

  const handleThemeSelect = async (nextTheme) => {
    if (isSavingTheme || nextTheme === currentTheme) return;

    setIsSavingTheme(true);
    setThemeFeedback(null);

    try {
      const result = await profileService.updateProfile({
        themePreference: nextTheme,
      });
      if (result.user) {
        updateUser(result.user);
      }
      setThemeFeedback({
        tone: 'success',
        message: `Theme preference saved as "${nextTheme}".`,
      });
    } catch (err) {
      setThemeFeedback({
        tone: 'error',
        message: err?.message || 'Unable to save theme preference.',
      });
    } finally {
      setIsSavingTheme(false);
    }
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      const result = await logout();
      navigate(ROUTES.LOGIN, {
        replace: true,
        state: { successMessage: result?.message || 'Logged out successfully.' },
      });
    } catch (err) {
      const detail = err?.message || 'Unable to reach server.';
      navigate(ROUTES.LOGIN, {
        replace: true,
        state: {
          errorMessage: `Signed out of this browser, but server-side logout failed (${detail}). Your previous session cookie may remain active until expiry.`,
        },
      });
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Settings
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Configure workspace appearance and review account security controls.
        </p>
      </div>

      {/* Appearance Settings */}
      <Card>
        <CardHeader
          title="Appearance"
          description="Choose how ApplyTrack looks. Your choice syncs to your account profile."
        />
        <CardContent className="space-y-4">
          {themeFeedback && (
            <FormAlert tone={themeFeedback.tone} message={themeFeedback.message} />
          )}
          <ThemeSelector
            value={currentTheme}
            onChange={handleThemeSelect}
            disabled={isSavingTheme}
          />
          {isSavingTheme && (
            <p className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Saving preference...
            </p>
          )}
        </CardContent>
      </Card>

      {/* Session & Security */}
      <Card>
        <CardHeader
          title="Session & Security"
          description="Manage active authentication and password security."
        />
        <CardContent className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg border border-surface-border bg-surface-muted/50 p-4">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <div className="space-y-1 text-sm">
              <p className="font-medium text-ink-primary">
                HTTP-Only Cookie Session Active
              </p>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Signed in as <strong>{user?.email}</strong>. Sessions use HTTP-only cookies with origin-verified CSRF checks and global token-version revocation on logout or password rotation.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Link
              to={ROUTES.PROFILE}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-3.5 text-sm font-medium text-ink-primary shadow-2xs hover:bg-surface-muted"
            >
              <KeyRound className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
              Change Password on Profile
            </Link>

            <Button
              type="button"
              variant="danger"
              onClick={handleLogout}
              disabled={isLoggingOut}
            >
              {isLoggingOut ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Signing out...
                </>
              ) : (
                <>
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out of ApplyTrack
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default SettingsPage;
