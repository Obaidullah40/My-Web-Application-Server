// Run: NODE_ENV=test node scripts/testChangePassword.js
// Tests password-change input rules and that old login tokens stop working
// after a password change. No database needed.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-change-password-0123456789';

const assert = require('assert');
const jwt = require('jsonwebtoken');
const { parseChangePasswordInput } = require('../src/validators/passwordInput');

// --- Input rules ---
assert.deepStrictEqual(
  parseChangePasswordInput({ currentPassword: 'old-password', newPassword: 'new-password-1', extra: 1 }),
  { currentPassword: 'old-password', newPassword: 'new-password-1' }
);
console.log('PASS  valid input accepted, unknown fields ignored');

const rejects = (body, pattern, label) => {
  assert.throws(() => parseChangePasswordInput(body), pattern, label);
  console.log(`PASS  rejected: ${label}`);
};
rejects(undefined, /Current password is required/, 'empty body');
rejects({ newPassword: 'new-password-1' }, /Current password is required/, 'missing current');
rejects({ currentPassword: ['x'], newPassword: 'new-password-1' }, /Current password is required/, 'current not text');
rejects({ currentPassword: 'old-password' }, /New password is required/, 'missing new');
rejects({ currentPassword: 'old-password', newPassword: { $ne: 1 } }, /New password is required/, 'new is an object');
rejects({ currentPassword: 'old-password', newPassword: 'short' }, /at least 8/, 'too short');
rejects({ currentPassword: 'old-password', newPassword: 'x'.repeat(73) }, /too long/, 'over 72 bytes');
rejects({ currentPassword: 'old-password', newPassword: 'অ'.repeat(25) }, /too long/, 'over 72 bytes (Bengali, 3 bytes each)');
rejects({ currentPassword: 'old-password', newPassword: ' new-password ' }, /space/, 'leading/trailing space');
rejects({ currentPassword: 'same-password', newPassword: 'same-password' }, /different/, 'same as current');

// --- Old tokens are refused after a change ---
// Stub User.findById so the real protect middleware runs without MongoDB.
const User = require('../src/models/User');
const { protect } = require('../src/middleware/auth');
const { signToken } = require('../src/utils/token');
const { cookieName } = require('../src/config/env');

let stored = { _id: 'u1', tokenVersion: 0 };
User.findById = () => ({ select: async () => stored });

const runProtect = (token) =>
  new Promise((resolve) => {
    const req = { cookies: { [cookieName]: token } };
    protect(req, {}, (err) => resolve(err || null));
  });

(async () => {
  const oldToken = signToken('u1', 0);
  assert.strictEqual(await runProtect(oldToken), null);
  console.log('PASS  token works before password change');

  const legacy = jwt.sign({ id: 'u1' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  assert.strictEqual(await runProtect(legacy), null);
  console.log('PASS  token from before this feature (no version) still works until a change');

  stored = { _id: 'u1', tokenVersion: 1 }; // password changed
  const err = await runProtect(oldToken);
  assert.ok(err && err.statusCode === 401 && /password was changed/.test(err.message));
  console.log('PASS  old token refused after password change');

  const legacyErr = await runProtect(legacy);
  assert.ok(legacyErr && legacyErr.statusCode === 401);
  console.log('PASS  token without version refused after password change');

  assert.strictEqual(await runProtect(signToken('u1', 1)), null);
  console.log('PASS  new token (from the change) works');

  console.log('\nAll change-password tests passed.');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
