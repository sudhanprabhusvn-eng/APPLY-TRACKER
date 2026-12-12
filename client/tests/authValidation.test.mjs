import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractApiFormErrors,
  getUtf8ByteLength,
  validateLoginForm,
  validateRegisterForm,
} from '../src/utils/authValidation.js';
import { ApiError } from '../src/utils/apiError.js';

test('validateLoginForm rejects empty submission and invalid email while normalizing valid inputs', () => {
  const empty = validateLoginForm({ email: '   ', password: '' });
  assert.equal(empty.isValid, false);
  assert.equal(empty.errors.email, 'Email is required');
  assert.equal(empty.errors.password, 'Password is required');

  const badEmail = validateLoginForm({ email: 'not-an-email', password: 'secret' });
  assert.equal(badEmail.isValid, false);
  assert.equal(badEmail.errors.email, 'Please provide a valid email address');
  assert.equal(badEmail.errors.password, undefined);

  const valid = validateLoginForm({ email: '  Sudhan@Example.COM  ', password: 'Password123!' });
  assert.equal(valid.isValid, true);
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.values, {
    email: 'sudhan@example.com',
    password: 'Password123!',
  });
});

test('validateRegisterForm validates required fields, password confirmation, and 72-byte UTF-8 bcrypt bound', () => {
  const empty = validateRegisterForm({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  assert.equal(empty.isValid, false);
  assert.equal(empty.errors.name, 'Full name is required');
  assert.equal(empty.errors.email, 'Email is required');
  assert.equal(empty.errors.password, 'Password is required');
  assert.equal(empty.errors.confirmPassword, 'Please confirm your password');

  const shortAndMismatch = validateRegisterForm({
    name: 'A',
    email: 'bad',
    password: 'short',
    confirmPassword: 'different-password',
  });
  assert.equal(shortAndMismatch.isValid, false);
  assert.equal(shortAndMismatch.errors.name, 'Name must be at least 2 characters');
  assert.equal(shortAndMismatch.errors.email, 'Please provide a valid email address');
  assert.equal(shortAndMismatch.errors.password, 'Password must be at least 8 characters');
  assert.equal(shortAndMismatch.errors.confirmPassword, 'Passwords do not match');

  const multibyteOverLimit = '😀'.repeat(19); // 19 chars but 76 UTF-8 bytes
  assert.equal(getUtf8ByteLength(multibyteOverLimit), 76);
  const byteCheck = validateRegisterForm({
    name: 'Sudhan Prabhu',
    email: 'sudhan@example.com',
    password: multibyteOverLimit,
    confirmPassword: multibyteOverLimit,
  });
  assert.equal(byteCheck.isValid, false);
  assert.equal(byteCheck.errors.password, 'Password must not exceed 72 UTF-8 bytes');

  const valid = validateRegisterForm({
    name: '  Sudhan Prabhu  ',
    email: '  SUDHAN@example.com ',
    password: 'StrongPassword123!',
    confirmPassword: 'StrongPassword123!',
  });
  assert.equal(valid.isValid, true);
  assert.deepEqual(valid.errors, {});
  assert.deepEqual(valid.values, {
    name: 'Sudhan Prabhu',
    email: 'sudhan@example.com',
    password: 'StrongPassword123!',
  });
});

test('extractApiFormErrors maps backend validation details cleanly onto form fields', () => {
  const err = new ApiError('Validation failed', {
    status: 400,
    details: [
      { field: 'email', message: 'Please provide a valid email address' },
      { field: 'password', message: 'Password must be at least 8 characters' },
      { field: 'body', message: 'Ignored generic body key' },
    ],
  });

  const parsed = extractApiFormErrors(err);
  assert.equal(parsed.formError, 'Validation failed');
  assert.deepEqual(parsed.fieldErrors, {
    email: 'Please provide a valid email address',
    password: 'Password must be at least 8 characters',
  });
});
