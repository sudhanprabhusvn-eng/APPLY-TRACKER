import bcryptjs from 'bcryptjs';
import { isDatabaseConnected } from '../config/db.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { signAccessToken } from '../utils/jwt.js';

export const BCRYPT_SALT_ROUNDS = 12;
const MAX_BCRYPT_PASSWORD_BYTES = 72;

function assertPasswordByteLength(password) {
  if (typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > MAX_BCRYPT_PASSWORD_BYTES) {
    throw new AppError('Password must not exceed 72 UTF-8 bytes', 400);
  }
}

// Precomputed valid bcrypt hash used to normalize timing when an email is not found.
const DUMMY_PASSWORD_HASH = bcryptjs.hashSync('applytrack-dummy-password', BCRYPT_SALT_ROUNDS);

/**
 * Formats a user document into a safe API response object without passwordHash or tokenVersion.
 * @param {{ _id?: unknown, id?: string, name: string, email: string, themePreference?: string, createdAt?: Date, updatedAt?: Date }} user
 */
export function formatUser(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
    themePreference: user.themePreference ?? 'system',
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/**
 * Registers a new user after checking email uniqueness and hashing the password.
 * @param {{ name: string, email: string, password: string }} input
 * @param {{ UserModel?: typeof User, bcrypt?: typeof bcryptjs }} [deps]
 */
export async function registerUser(input, deps = {}) {
  const UserModel = deps.UserModel ?? User;
  const bcrypt = deps.bcrypt ?? bcryptjs;

  assertPasswordByteLength(input.password);

  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedName = input.name.trim();

  const existingUser = await UserModel.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new AppError('An account with this email already exists', 409);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);

  try {
    const createdUser = await UserModel.create({
      name: normalizedName,
      email: normalizedEmail,
      passwordHash,
    });

    return {
      user: formatUser(createdUser),
    };
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError('An account with this email already exists', 409);
    }
    throw error;
  }
}

/**
 * Authenticates a user by email and password and issues a JWT access token.
 * @param {{ email: string, password: string }} input
 * @param {{ UserModel?: typeof User, bcrypt?: typeof bcryptjs, signToken?: typeof signAccessToken }} [deps]
 */
export async function loginUser(input, deps = {}) {
  const UserModel = deps.UserModel ?? User;
  const bcrypt = deps.bcrypt ?? bcryptjs;
  const signToken = deps.signToken ?? signAccessToken;

  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await UserModel.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    await bcrypt.compare(input.password, DUMMY_PASSWORD_HASH);
    throw new AppError('Invalid email or password', 401);
  }

  const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = signToken({
    sub: String(user._id ?? user.id),
    email: user.email,
    tokenVersion: user.tokenVersion ?? 0,
  });

  return {
    token,
    user: formatUser(user),
  };
}

const ALLOWED_PROFILE_FIELDS = ['name', 'themePreference'];

function pickProfileFields(input) {
  const sanitized = {};
  for (const field of ALLOWED_PROFILE_FIELDS) {
    if (Object.hasOwn(input, field) && input[field] !== undefined) {
      sanitized[field] =
        field === 'name' && typeof input[field] === 'string'
          ? input[field].trim()
          : input[field];
    }
  }
  return sanitized;
}

/**
 * Updates allowed profile fields (name, themePreference) strictly for the authenticated user.
 * Never alters email, passwordHash, or tokenVersion.
 * @param {string} userId
 * @param {{ name?: string, themePreference?: string }} input
 * @param {{ UserModel?: typeof User }} [deps]
 */
export async function updateProfile(userId, input, deps = {}) {
  const UserModel = deps.UserModel ?? User;
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new AppError('At least one valid profile field must be provided for update', 400);
  }

  const safeUpdates = pickProfileFields(input);
  if (Object.keys(safeUpdates).length === 0) {
    throw new AppError('At least one valid profile field must be provided for update', 400);
  }

  const updated = await UserModel.findOneAndUpdate(
    { _id: userId },
    { $set: safeUpdates },
    { returnDocument: 'after', runValidators: true }
  );

  if (!updated) {
    throw new AppError('User not found', 404);
  }

  return {
    user: formatUser(updated),
  };
}

/**
 * Verifies currentPassword, enforces 72-byte bcrypt limit on newPassword, performs an
 * atomic compare-and-swap update keyed on expected passwordHash and tokenVersion to prevent
 * concurrent password-change races, revokes all prior JWTs, and signs a fresh rotated JWT.
 * @param {string} userId
 * @param {{ currentPassword: string, newPassword: string }} input
 * @param {{ UserModel?: typeof User, bcrypt?: typeof bcryptjs, signToken?: typeof signAccessToken }} [deps]
 */
export async function changePassword(userId, input, deps = {}) {
  const UserModel = deps.UserModel ?? User;
  const bcrypt = deps.bcrypt ?? bcryptjs;
  const signToken = deps.signToken ?? signAccessToken;

  assertPasswordByteLength(input.newPassword);

  const userQuery = UserModel.findById(userId);
  const user =
    typeof userQuery?.select === 'function'
      ? await userQuery.select('+passwordHash')
      : await userQuery;

  if (!user) {
    throw new AppError('User not found', 404);
  }

  const isCurrentValid = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!isCurrentValid) {
    throw new AppError('Current password is incorrect', 401);
  }

  const expectedPasswordHash = user.passwordHash;
  const expectedTokenVersion = user.tokenVersion ?? 0;
  const versionFilter =
    expectedTokenVersion === 0
      ? { $or: [{ tokenVersion: 0 }, { tokenVersion: { $exists: false } }] }
      : { tokenVersion: expectedTokenVersion };

  const newPasswordHash = await bcrypt.hash(input.newPassword, BCRYPT_SALT_ROUNDS);

  const updated = await UserModel.findOneAndUpdate(
    {
      _id: userId,
      passwordHash: expectedPasswordHash,
      ...versionFilter,
    },
    {
      $set: { passwordHash: newPasswordHash },
      $inc: { tokenVersion: 1 },
    },
    { returnDocument: 'after', runValidators: true }
  );

  if (!updated) {
    throw new AppError(
      'Password change conflicted with another update. Please re-authenticate and retry.',
      409
    );
  }

  const token = signToken({
    sub: String(updated._id ?? updated.id),
    email: updated.email,
    tokenVersion: updated.tokenVersion ?? 0,
  });

  return {
    token,
    user: formatUser(updated),
  };
}

/**
 * Globally revokes all active JWT sessions (cookie and Bearer) for the given user
 * by incrementing `tokenVersion`. When called without an injected model and no live DB,
 * gracefully skips DB revocation so cookie-clear logout remains available offline.
 * @param {string} userId
 * @param {{ UserModel?: typeof User }} [deps]
 */
export async function logoutUser(userId, deps = {}) {
  if (!userId) {
    return { revoked: false };
  }
  const UserModel = deps.UserModel ?? User;
  if (!deps.UserModel && !isDatabaseConnected()) {
    return { revoked: false };
  }

  const updated = await UserModel.findOneAndUpdate(
    { _id: userId },
    { $inc: { tokenVersion: 1 } },
    { returnDocument: 'after' }
  );

  return {
    revoked: Boolean(updated),
  };
}
