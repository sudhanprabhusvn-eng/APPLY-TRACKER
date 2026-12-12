import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import profileService from '../../services/profileService.js';
import { extractApiFormErrors } from '../../utils/authValidation.js';
import { formatDateTimeParts } from '../../utils/dateUtils.js';
import { validateProfileForm } from '../../utils/profileValidation.js';
import { FormAlert } from '../auth/FormAlert.jsx';
import { Button, Card, CardContent, CardHeader, Input } from '../common/index.js';
import { ThemeSelector } from './ThemeSelector.jsx';

/**
 * Editable profile card updating `name` and `themePreference` and syncing AuthContext.
 */
export function ProfileFormCard() {
  const { user, updateUser } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [themePreference, setThemePreference] = useState(
    user?.themePreference || 'system'
  );
  const [fieldErrors, setFieldErrors] = useState({});
  const [statusMessage, setStatusMessage] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setThemePreference(user.themePreference || 'system');
    }
  }, [user]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSaving) return;

    setStatusMessage(null);
    const validation = validateProfileForm({ name, themePreference });
    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setIsSaving(true);

    try {
      const result = await profileService.updateProfile(validation.payload);
      if (result.user) {
        updateUser(result.user);
      }
      setStatusMessage({
        tone: 'success',
        message: result.message || 'Profile updated successfully.',
      });
    } catch (err) {
      const parsed = extractApiFormErrors(
        err,
        'Unable to update profile. Please try again.'
      );
      setFieldErrors(parsed.fieldErrors);
      setStatusMessage({ tone: 'error', message: parsed.formError });
    } finally {
      setIsSaving(false);
    }
  };

  const createdParts = formatDateTimeParts(user?.createdAt);

  return (
    <Card>
      <CardHeader
        title="Profile Information"
        description="Update your display name and preferred interface theme."
      />
      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {statusMessage && (
            <FormAlert tone={statusMessage.tone} message={statusMessage.message} />
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="profile-name"
              name="name"
              label="Full name *"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (fieldErrors.name) {
                  setFieldErrors((prev) => ({ ...prev, name: undefined }));
                }
                if (statusMessage) setStatusMessage(null);
              }}
              error={fieldErrors.name}
              maxLength={80}
              disabled={isSaving}
              required
            />

            <Input
              id="profile-email"
              name="email"
              type="email"
              label="Email address"
              value={user?.email || ''}
              readOnly
              disabled
              hint="Account email is read-only."
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink-primary">
              Theme preference
            </label>
            <ThemeSelector
              value={themePreference}
              onChange={(nextTheme) => {
                setThemePreference(nextTheme);
                if (fieldErrors.themePreference) {
                  setFieldErrors((prev) => ({ ...prev, themePreference: undefined }));
                }
                if (statusMessage) setStatusMessage(null);
              }}
              error={fieldErrors.themePreference}
              disabled={isSaving}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-surface-border pt-4">
            <p className="text-xs text-ink-muted">
              Member since {createdParts.date}
            </p>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Saving profile...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default ProfileFormCard;
