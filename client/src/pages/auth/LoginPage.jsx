import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Loader2 } from 'lucide-react';
import { FormAlert } from '../../components/auth/FormAlert.jsx';
import { PasswordInput } from '../../components/auth/PasswordInput.jsx';
import { Button, Card, CardContent, Input } from '../../components/common/index.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { getSafeRedirectTarget } from '../../utils/authNavigation.js';
import { extractApiFormErrors, validateLoginForm } from '../../utils/authValidation.js';
import { ROUTES } from '../../utils/routes.js';

/**
 * Login page integrated with AuthContext HTTP-only cookie authentication.
 * Restores preserved protected destination (`location.state.from`) or defaults to /dashboard.
 */
export function LoginPage() {
  useDocumentTitle('Sign In');

  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isLoading, login, authError, clearError } = useAuth();

  const redirectState = location.state || {};
  const destination = getSafeRedirectTarget(redirectState.from, ROUTES.DASHBOARD);

  const [formValues, setFormValues] = useState({
    email: redirectState.registeredEmail || '',
    password: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(redirectState.errorMessage || '');
  const [successBanner, setSuccessBanner] = useState(redirectState.successMessage || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (redirectState.successMessage) {
      setSuccessBanner(redirectState.successMessage);
    }
    if (redirectState.errorMessage) {
      setSubmitError(redirectState.errorMessage);
    }
    if (redirectState.registeredEmail) {
      setFormValues((prev) => ({
        ...prev,
        email: prev.email || redirectState.registeredEmail,
      }));
    }
  }, [
    redirectState.errorMessage,
    redirectState.registeredEmail,
    redirectState.successMessage,
  ]);

  if (!isLoading && isAuthenticated) {
    return <Navigate to={destination} replace />;
  }

  const displayedError =
    submitError || (authError?.status === 401 && authError?.message ? authError.message : '');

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
    setSuccessBanner('');
    clearError();

    const validation = validateLoginForm(formValues);
    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      await login(validation.values);
      navigate(destination, { replace: true });
    } catch (err) {
      const parsed = extractApiFormErrors(err, 'Unable to sign in. Please try again.');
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
          Sign in to ApplyTrack
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Track your internship and job applications in one workspace.
        </p>
      </div>

      <CardContent className="space-y-5 px-5 py-5 sm:px-6 sm:py-6">
        {successBanner && <FormAlert tone="success" message={successBanner} />}
        {displayedError && <FormAlert tone="error" message={displayedError} />}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            id="login-email"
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
            id="login-password"
            name="password"
            label="Password"
            placeholder="Enter your password"
            autoComplete="current-password"
            value={formValues.password}
            onChange={handleFieldChange('password')}
            error={fieldErrors.password}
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
                Signing in...
              </>
            ) : (
              <>
                Sign in
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </form>

        <div className="border-t border-surface-border pt-4 text-center text-sm text-ink-secondary">
          Don&apos;t have an account?{' '}
          <Link
            to={ROUTES.REGISTER}
            className="font-semibold text-brand-600 hover:text-brand-700 hover:underline"
          >
            Create an account
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default LoginPage;
