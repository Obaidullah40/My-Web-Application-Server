const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { signToken, setAuthCookie, clearAuthCookie } = require('../utils/token');
const { jwtSecret, cookieName } = require('../config/env');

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

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
  const passwordOk = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);

  if (!user || !passwordOk) {
    throw new AppError('Invalid email or password', 401);
  }

  setAuthCookie(res, signToken(user));
  res.json({ success: true, user: publicUser(user) });
});

// Logging out also ends every other session (other browsers, a copied cookie): the token
// version goes up, so all tokens made before now stop working.
const logout = asyncHandler(async (req, res) => {
  const token = req.cookies && req.cookies[cookieName];
  if (token && jwtSecret) {
    try {
      const decoded = jwt.verify(token, jwtSecret);
      // Only a still-valid token can end the sessions (an old one changes nothing).
      await User.updateOne({ _id: decoded.id, tokenVersion: decoded.tv || 0 }, { $inc: { tokenVersion: 1 } });
    } catch (err) {
      // expired or invalid token: just clear the cookie
    }
  }
  clearAuthCookie(res);
  res.json({ success: true, message: 'Logged out' });
});

const me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
});

const MIN_PASSWORD = 8;
// bcrypt only reads the first 72 bytes of a password, so longer ones are refused.
const MAX_PASSWORD_BYTES = 72;

// POST /api/auth/change-password  (admin)
// Needs the current password. Afterwards every other session is logged out,
// and this browser gets a fresh login.
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
    throw new AppError('Current password and new password are required', 400);
  }
  if (newPassword.length < MIN_PASSWORD) {
    throw new AppError(`The new password must be at least ${MIN_PASSWORD} characters`, 400);
  }
  if (Buffer.byteLength(newPassword, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new AppError('The new password is too long (maximum 72 characters)', 400);
  }
  if (newPassword === currentPassword) {
    throw new AppError('The new password must be different from the current one', 400);
  }

  const user = await User.findById(req.user._id).select('+password');
  if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
    throw new AppError('The current password is not correct', 400);
  }

  user.password = newPassword; // hashed by the model before saving
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  setAuthCookie(res, signToken(user));
  res.json({ success: true, message: 'Password changed. Other devices have been logged out.' });
});

module.exports = { login, logout, me, changePassword };
