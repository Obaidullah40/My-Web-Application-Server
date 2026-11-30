const { AppError } = require('../middleware/errorHandler');

const MIN_LENGTH = 8;
// bcrypt only looks at the first 72 bytes, so anything longer would be silently cut.
const MAX_BYTES = 72;

// Checks the body of PUT /api/auth/password. Returns { currentPassword, newPassword }.
function parseChangePasswordInput(body) {
  const { currentPassword, newPassword } = body || {};

  if (typeof currentPassword !== 'string' || !currentPassword) {
    throw new AppError('Current password is required', 400);
  }
  if (typeof newPassword !== 'string' || !newPassword) {
    throw new AppError('New password is required', 400);
  }
  if (newPassword.length < MIN_LENGTH) {
    throw new AppError(`New password must be at least ${MIN_LENGTH} characters`, 400);
  }
  if (Buffer.byteLength(newPassword, 'utf8') > MAX_BYTES) {
    throw new AppError(`New password is too long (at most ${MAX_BYTES} bytes)`, 400);
  }
  if (newPassword.trim() !== newPassword) {
    throw new AppError('New password must not start or end with a space', 400);
  }
  if (newPassword === currentPassword) {
    throw new AppError('New password must be different from the current one', 400);
  }

  return { currentPassword, newPassword };
}

module.exports = { parseChangePasswordInput, MIN_LENGTH, MAX_BYTES };
