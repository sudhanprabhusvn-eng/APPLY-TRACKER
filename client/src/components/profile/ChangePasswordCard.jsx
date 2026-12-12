import { useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.js';
import profileService from '../../services/profileService.js';
import { extractApiFormErrors } from '../../utils/authValidation.js';
import { validatePasswordChangeForm } from '../../utils/profileValidation.js';
import { FormAlert } from '../auth/FormAlert.jsx';
import { PasswordInput } from '../auth/PasswordInput.jsx';
import { Button, Card, CardContent, CardHeader } from '../common/index.js';

/**
 * Password update form backed by `PATCH /api/auth/password`.
 * Clears password fields immediately after success and syncs AuthContext with the rotated user profile.
 */
export function ChangePasswordCard() {
  const { updateUser } = useAuth();

  const [values, setValues] = useState({
    currentPassword: '',
    newPassword: '',
    confirmNewPassword: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [statusMessage, setStatusMessage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (field) => (event) => {
    const nextValue = event.target.value;
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (statusMessage) setStatusMessage(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    setStatusMessage(null);
    const validation = validatePasswordChangeForm(values);
    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = await profileService.changePassword(validation.payload);
      if (result.user) {
        updateUser(result.user);
      }
      setValues({
        currentPassword: '',
        newPassword: '',
        confirmNewPassword: '',
      });
      setStatusMessage({
        tone: 'success',
        message: `${
          result.message || 'Password updated successfully'
        }. Your active session cookie has been refreshed and prior tokens revoked.`,
      });
    } catch (err) {
      const parsed = extractApiFormErrors(
        err,
        'Unable to update password. Please verify your entries.'
      );
      setFieldErrors(parsed.fieldErrors);
      setStatusMessage({ tone: 'error', message: parsed.formError });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Password & Security"
        description="Update your password. Rotating your password revokes older sessions automatically."
      />
      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {statusMessage && (
            <FormAlert tone={statusMessage.tone} message={statusMessage.message} />
          )}

          <PasswordInput
            id="password-current"
            name="currentPassword"
            label="Current password *"
            placeholder="Enter current password"
            autoComplete="current-password"
            value={values.currentPassword}
            onChange={handleChange('currentPassword')}
            error={fieldErrors.currentPassword}
            disabled={isSubmitting}
            required
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <PasswordInput
              id="password-new"
              name="newPassword"
              label="New password *"
              placeholder="At least 8 characters"
              hint="8–72 UTF-8 bytes; must differ from current password."
              autoComplete="new-password"
              value={values.newPassword}
              onChange={handleChange('newPassword')}
              error={fieldErrors.newPassword}
              disabled={isSubmitting}
              required
            />

            <PasswordInput
              id="password-confirm"
              name="confirmNewPassword"
              label="Confirm new password *"
              placeholder="Re-enter new password"
              autoComplete="new-password"
              value={values.confirmNewPassword}
              onChange={handleChange('confirmNewPassword')}
              error={fieldErrors.confirmNewPassword}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="flex justify-end border-t border-surface-border pt-4">
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Updating password...
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  Update Password
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default ChangePasswordCard;
