import { loginUser, registerUser } from '../services/authService.js';
import {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  getAuthCookieSetOptions,
} from '../utils/cookies.js';

/**
 * Builds authentication HTTP handlers with optional service injection for testing.
 * @param {{ registerFn?: typeof registerUser, loginFn?: typeof loginUser }} [deps]
 */
export function createAuthController(deps = {}) {
  const registerFn = deps.registerFn ?? registerUser;
  const loginFn = deps.loginFn ?? loginUser;

  async function register(req, res, next) {
    try {
      const result = await registerFn(req.validatedBody);
      return res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  async function login(req, res, next) {
    try {
      const { token, user } = await loginFn(req.validatedBody);
      res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieSetOptions());

      return res.status(200).json({
        success: true,
        message: 'Login successful',
        data: { user },
      });
    } catch (error) {
      return next(error);
    }
  }

  function getCurrentUser(req, res) {
    return res.status(200).json({
      success: true,
      data: {
        user: req.user,
      },
    });
  }

  function logout(_req, res) {
    res.clearCookie(AUTH_COOKIE_NAME, getAuthCookieOptions());

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  }

  return {
    register,
    login,
    getCurrentUser,
    logout,
  };
}

const defaultController = createAuthController();

export const { register, login, getCurrentUser, logout } = defaultController;
