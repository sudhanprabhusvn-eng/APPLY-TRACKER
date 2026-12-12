import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { subscribeToUnauthorized } from '../services/api.js';
import authService from '../services/authService.js';
import { applyThemePreference } from '../utils/theme.js';

export const AuthContext = createContext(null);

/**
 * Provides HTTP-only cookie authentication state and actions across the application.
 * On mount, verifies session state once via `GET /api/auth/me` (deduplicated across StrictMode).
 * Never stores JWTs or credentials in localStorage/sessionStorage.
 */
export function AuthProvider({ children, api = authService }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const apiRef = useRef(api);
  apiRef.current = api;

  const userRef = useRef(user);
  userRef.current = user;

  const isMountedRef = useRef(false);
  const requestEpochRef = useRef(0);
  const inFlightBootstrapRef = useRef(null);

  useEffect(() => {
    isMountedRef.current = true;
    let effectCanceled = false;

    if (!inFlightBootstrapRef.current) {
      const epoch = requestEpochRef.current;
      const promise = Promise.resolve()
        .then(() => apiRef.current.getCurrentUser())
        .then((loadedUser) => ({ ok: true, user: loadedUser ?? null }))
        .catch((error) => ({ ok: false, error }));

      inFlightBootstrapRef.current = { promise, epoch };
    }

    const bootstrap = inFlightBootstrapRef.current;

    bootstrap.promise.then((outcome) => {
      if (effectCanceled || !isMountedRef.current) {
        return;
      }

      if (requestEpochRef.current === bootstrap.epoch) {
        if (outcome.ok) {
          setUser(outcome.user);
          setAuthError(null);
        } else {
          setUser(null);
          // Initial 401 simply means no active session cookie yet.
          setAuthError(outcome.error?.status === 401 ? null : outcome.error);
        }
      }

      setIsLoading(false);
    });

    return () => {
      effectCanceled = true;
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToUnauthorized((error) => {
      if (!isMountedRef.current || !userRef.current) {
        return;
      }
      requestEpochRef.current += 1;
      setUser(null);
      setAuthError(error);
    });

    return unsubscribe;
  }, []);

  const refreshSession = useCallback(async ({ signal } = {}) => {
    const epoch = ++requestEpochRef.current;
    try {
      const loadedUser = await apiRef.current.getCurrentUser({ signal });
      if (isMountedRef.current && requestEpochRef.current === epoch) {
        setUser(loadedUser ?? null);
        setAuthError(null);
        setIsLoading(false);
      }
      return loadedUser ?? null;
    } catch (error) {
      if (error?.isCanceled || error?.code === 'ERR_CANCELED') {
        throw error;
      }
      if (isMountedRef.current && requestEpochRef.current === epoch) {
        setUser(null);
        setAuthError(error?.status === 401 ? null : error);
        setIsLoading(false);
      }
      return null;
    }
  }, []);

  const login = useCallback(async (credentials) => {
    const epoch = ++requestEpochRef.current;
    try {
      const result = await apiRef.current.login(credentials);
      const authenticatedUser = result?.user ?? null;

      if (!authenticatedUser) {
        throw new Error('Authentication response did not include a user profile.');
      }

      if (isMountedRef.current && requestEpochRef.current === epoch) {
        setUser(authenticatedUser);
        setAuthError(null);
        setIsLoading(false);
      }

      return {
        user: authenticatedUser,
        message: result?.message || 'Login successful',
      };
    } catch (error) {
      if (isMountedRef.current && requestEpochRef.current === epoch) {
        setAuthError(error);
      }
      throw error;
    }
  }, []);

  /**
   * Registers an account via `POST /api/auth/register`.
   * Because the backend does not issue an auth cookie on registration, `user` remains null
   * and `isAuthenticated` remains false until the user signs in via `login()`.
   */
  const register = useCallback(async (payload) => {
    const epoch = ++requestEpochRef.current;
    try {
      const result = await apiRef.current.register(payload);
      if (isMountedRef.current && requestEpochRef.current === epoch) {
        setUser(null);
        setAuthError(null);
        setIsLoading(false);
      }
      return {
        user: result?.user ?? null,
        message: result?.message || 'User registered successfully',
        authenticated: false,
      };
    } catch (error) {
      if (isMountedRef.current && requestEpochRef.current === epoch) {
        setAuthError(error);
      }
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    const epoch = ++requestEpochRef.current;
    try {
      return await apiRef.current.logout();
    } finally {
      if (isMountedRef.current && requestEpochRef.current === epoch) {
        setUser(null);
        setAuthError(null);
        setIsLoading(false);
      }
    }
  }, []);

  const clearError = useCallback(() => {
    setAuthError(null);
  }, []);

  const updateUser = useCallback((nextUser) => {
    if (!nextUser) return;
    setUser((prev) => ({ ...(prev || {}), ...nextUser }));
  }, []);

  useEffect(() => {
    const preference = user?.themePreference || 'system';
    applyThemePreference(preference);

    if (
      preference !== 'system' ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return undefined;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => applyThemePreference('system');

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    return undefined;
  }, [user?.themePreference]);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      authError,
      login,
      register,
      logout,
      refreshSession,
      updateUser,
      clearError,
    }),
    [user, isLoading, authError, login, register, logout, refreshSession, updateUser, clearError]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
