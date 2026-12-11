import bcryptjs from 'bcryptjs';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { signAccessToken } from '../utils/jwt.js';

export const BCRYPT_SALT_ROUNDS = 12;

// Precomputed valid bcrypt hash used to normalize timing when an email is not found.
const DUMMY_PASSWORD_HASH = bcryptjs.hashSync('applytrack-dummy-password', BCRYPT_SALT_ROUNDS);

/**
 * Formats a user document into a safe API response object without passwordHash.
 * @param {{ _id?: unknown, id?: string, name: string, email: string, createdAt?: Date, updatedAt?: Date }} user
 */
export function formatUser(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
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
  });

  return {
    token,
    user: formatUser(user),
  };
}
