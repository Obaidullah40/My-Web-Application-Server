const bcrypt = require('bcryptjs');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { signToken, setAuthCookie, clearAuthCookie } = require('../utils/token');
const { parseChangePasswordInput } = require('../validators/passwordInput');

// Used when the email is not found, so the response time looks the same
// as for a wrong password (makes guessing which emails exist harder).
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 12);

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};

  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    throw new AppError('Email and password are required', 400);
  }

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password +tokenVersion');
  const passwordOk = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);

  if (!user || !passwordOk) {
    throw new AppError('Invalid email or password', 401);
  }

  setAuthCookie(res, signToken(user._id, user.tokenVersion));
  res.json({ success: true, user: publicUser(user) });
});

// PUT /api/auth/password  { currentPassword, newPassword }
// Checks the current password, saves the new one (hashed by the User model),
// logs out every other device, and gives this browser a fresh login cookie.
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = parseChangePasswordInput(req.body);

  const user = await User.findById(req.user._id).select('+password +tokenVersion');
  if (!user) {
    throw new AppError('This user no longer exists', 401);
  }

  const currentOk = await bcrypt.compare(currentPassword, user.password);
  if (!currentOk) {
    // 400, not 401: the person is logged in, only the typed password is wrong.
    throw new AppError('Current password is incorrect', 400);
  }

  user.password = newPassword;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  setAuthCookie(res, signToken(user._id, user.tokenVersion));
  res.json({ success: true, message: 'Password changed. Other devices have been logged out.' });
});

const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res);
  res.json({ success: true, message: 'Logged out' });
});

const me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
});

module.exports = { login, logout, me, changePassword };
