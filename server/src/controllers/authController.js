import { extractCredentials } from '../middleware/authMiddleware.js';
import {
  changePassword as changePasswordService,
  loginUser,
  logoutUser as logoutUserService,
  registerUser,
  updateProfile as updateProfileService,
} from '../services/authService.js';
import {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  getAuthCookieSetOptions,
} from '../utils/cookies.js';
import { verifyAccessToken } from '../utils/jwt.js';

/**
 * Builds authentication and profile HTTP handlers with optional service injection for testing.
 * @param {{
 *   registerFn?: typeof registerUser,
 *   loginFn?: typeof loginUser,
 *   logoutFn?: typeof logoutUserService,
 *   verifyTokenFn?: typeof verifyAccessToken,
 *   updateProfileFn?: typeof updateProfileService,
 *   changePasswordFn?: typeof changePasswordService
 * }} [deps]
 */
export function createAuthController(deps = {}) {
  const registerFn = deps.registerFn ?? registerUser;
  const loginFn = deps.loginFn ?? loginUser;
  const logoutFn = deps.logoutFn ?? logoutUserService;
  const verifyTokenFn = deps.verifyTokenFn ?? verifyAccessToken;
  const updateProfileFn = deps.updateProfileFn ?? updateProfileService;
  const changePasswordFn = deps.changePasswordFn ?? changePasswordService;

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

  async function logout(req, res, next) {
    try {
      const { token } = extractCredentials(req);
      if (token) {
        try {
          const decoded = verifyTokenFn(token);
          if (decoded?.sub) {
            await logoutFn(decoded.sub);
          }
        } catch {
          // Expired/malformed tokens or offline test runs still clear cookie idempotently
        }
      }

      res.clearCookie(AUTH_COOKIE_NAME, getAuthCookieOptions());

      return res.status(200).json({
        success: true,
        message: 'Logged out successfully',
      });
    } catch (error) {
      return next(error);
    }
  }

  async function updateProfile(req, res, next) {
    try {
      const result = await updateProfileFn(req.user.id, req.validatedBody);
      return res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        data: result,
      });
    } catch (error) {
      return next(error);
    }
  }

  async function changePassword(req, res, next) {
    try {
      const { token, user } = await changePasswordFn(req.user.id, req.validatedBody);
      const isBearerAuth =
        req.authMethod === 'bearer' ||
        (!req.cookies?.[AUTH_COOKIE_NAME] && Boolean(req.get('authorization')));

      if (isBearerAuth) {
        return res.status(200).json({
          success: true,
          message: 'Password updated successfully',
          data: { user, token },
        });
      }

      res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieSetOptions());

      return res.status(200).json({
        success: true,
        message: 'Password updated successfully',
        data: { user },
      });
    } catch (error) {
      return next(error);
    }
  }

  return {
    register,
    login,
    getCurrentUser,
    logout,
    updateProfile,
    changePassword,
  };
}

const defaultController = createAuthController();

export const {
  register,
  login,
  getCurrentUser,
  logout,
  updateProfile,
  changePassword,
} = defaultController;
