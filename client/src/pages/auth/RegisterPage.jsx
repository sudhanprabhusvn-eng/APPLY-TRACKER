import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Loader2, UserPlus } from 'lucide-react';
import { FormAlert } from '../../components/auth/FormAlert.jsx';
import { PasswordInput } from '../../components/auth/PasswordInput.jsx';
import { Button, Card, CardContent, Input } from '../../components/common/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { extractApiFormErrors, validateRegisterForm } from '../../utils/authValidation.js';
import { ROUTES } from '../../utils/routes.js';

/**
 * Registration page integrated with AuthContext.
 * Backend does not auto-login on registration, so success navigates to /login with a message.
 */
export function RegisterPage() {
  useDocumentTitle('Create Account');

  const navigate = useNavigate();
  const { isAuthenticated, isLoading, register, clearError } = useAuth();

  const [formValues, setFormValues] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isLoading && isAuthenticated) {
    return <Navigate to={ROUTES.DASHBOARD} replace />;
  }

  const handleFieldChange = (field) => (event) => {
    const nextValue = event.target.value;
    setFormValues((prev) => ({ ...prev, [field]: nextValue }));

    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const updated = { ...prev };
        delete updated[field];
        return updated;
      });
    }
    if (submitError) {
      setSubmitError('');
      clearError();
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    setSubmitError('');
    clearError();

    const validation = validateRegisterForm(formValues);
    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = await register(validation.values);
      navigate(ROUTES.LOGIN, {
        replace: true,
        state: {
          registeredEmail: validation.values.email,
          successMessage:
            result?.message
              ? `${result.message}. Please sign in with your credentials.`
              : 'Account created successfully. Please sign in to continue.',
        },
      });
    } catch (err) {
      const parsed = extractApiFormErrors(err, 'Unable to create account. Please try again.');
      setFieldErrors(parsed.fieldErrors);
      setSubmitError(parsed.formError);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isBusy = isSubmitting || isLoading;

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-surface-border bg-surface-card px-5 py-5 sm:px-6">
        <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
          Create your ApplyTrack account
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Organize applications, interviews, deadlines, and progress notes.
        </p>
      </div>

      <CardContent className="space-y-5 px-5 py-5 sm:px-6 sm:py-6">
        {submitError && <FormAlert tone="error" message={submitError} />}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            id="register-name"
            name="name"
            type="text"
            label="Full name"
            placeholder="Alex Rivera"
            autoComplete="name"
            value={formValues.name}
            onChange={handleFieldChange('name')}
            error={fieldErrors.name}
            disabled={isSubmitting}
            required
          />

          <Input
            id="register-email"
            name="email"
            type="email"
            label="Email address"
            placeholder="you@example.com"
            autoComplete="email"
            value={formValues.email}
            onChange={handleFieldChange('email')}
            error={fieldErrors.email}
            disabled={isSubmitting}
            required
          />

          <PasswordInput
            id="register-password"
            name="password"
            label="Password"
            placeholder="Create a strong password"
            hint="Use 8–72 UTF-8 bytes."
            autoComplete="new-password"
            value={formValues.password}
            onChange={handleFieldChange('password')}
            error={fieldErrors.password}
            disabled={isSubmitting}
            required
          />

          <PasswordInput
            id="register-confirm-password"
            name="confirmPassword"
            label="Confirm password"
            placeholder="Re-enter your password"
            autoComplete="new-password"
            value={formValues.confirmPassword}
            onChange={handleFieldChange('confirmPassword')}
            error={fieldErrors.confirmPassword}
            disabled={isSubmitting}
            required
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={isBusy}
            className="w-full"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Creating account...
              </>
            ) : (
              <>
                Create account
                <UserPlus className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </form>

        <div className="border-t border-surface-border pt-4 text-center text-sm text-ink-secondary">
          Already have an account?{' '}
          <Link
            to={ROUTES.LOGIN}
            className="font-semibold text-brand-600 hover:text-brand-700 hover:underline"
          >
            Sign in
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default RegisterPage;
