const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { jwtSecret, cookieName } = require('../config/env');
const { AppError } = require('./errorHandler');
const asyncHandler = require('../utils/asyncHandler');

// Put this before any route that only the admin may use:
//   router.get('/', protect, listClients)
const protect = asyncHandler(async (req, res, next) => {
  const token = req.cookies && req.cookies[cookieName];
  if (!token) {
    throw new AppError('You are not logged in', 401);
  }

  // Invalid or expired tokens throw an error that errorHandler turns into a 401.
  const decoded = jwt.verify(token, jwtSecret);

  const user = await User.findById(decoded.id).select('+tokenVersion');
  if (!user) {
    throw new AppError('This user no longer exists', 401);
  }

  // Tokens issued before the last password change are no longer accepted.
  // (Tokens from before this check existed have no "tv" and count as version 0.)
  if ((decoded.tv || 0) !== (user.tokenVersion || 0)) {
    throw new AppError('Your password was changed. Please log in again.', 401);
  }

  req.user = user;
  next();
});

module.exports = { protect };
