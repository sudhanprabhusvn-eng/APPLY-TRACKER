import mongoose from 'mongoose';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const THEME_PREFERENCES = ['system', 'light', 'dark'];

function sanitizeUserTransform(_doc, ret) {
  delete ret.passwordHash;
  delete ret.tokenVersion;
  delete ret.__v;
  return ret;
}

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name must be at most 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [254, 'Email must be at most 254 characters'],
      match: [EMAIL_PATTERN, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
    themePreference: {
      type: String,
      enum: {
        values: THEME_PREFERENCES,
        message: `Theme preference must be one of: ${THEME_PREFERENCES.join(', ')}`,
      },
      required: true,
      default: 'system',
    },
    tokenVersion: {
      type: Number,
      required: true,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { transform: sanitizeUserTransform },
    toObject: { transform: sanitizeUserTransform },
  }
);

const User = mongoose.model('User', userSchema);

export default User;
