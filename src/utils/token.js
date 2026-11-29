const jwt = require('jsonwebtoken');
const { jwtSecret, jwtExpiresIn, cookieName, nodeEnv } = require('../config/env');

// httpOnly: JavaScript in the browser can never read this cookie.
// secure: only sent over HTTPS in production.
const cookieOptions = {
  httpOnly: true,
  secure: nodeEnv === 'production',
  sameSite: 'lax',
  path: '/',
};

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

// tv = the user's tokenVersion when the token was made (see models/User.js).
function signToken(user) {
  if (!jwtSecret) {
    throw new Error('JWT_SECRET is not set in server/.env');
  }
  return jwt.sign({ id: user._id, tv: user.tokenVersion || 0 }, jwtSecret, { expiresIn: jwtExpiresIn });
}

function setAuthCookie(res, token) {
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: SEVEN_DAYS_MS });
}

function clearAuthCookie(res) {
  res.clearCookie(cookieName, cookieOptions);
}

module.exports = { signToken, setAuthCookie, clearAuthCookie };
