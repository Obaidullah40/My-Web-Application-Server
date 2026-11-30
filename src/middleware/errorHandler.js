// Custom error class so services/controllers can throw with a status code attached.
class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
  }
}

// 404 handler — placed after all routes in app.js
function notFound(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

// Convert common Mongoose/JWT errors into clean AppErrors
function normalizeError(err) {
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return new AppError(messages.join(', '), 400);
  }
  if (err.name === 'CastError') {
    return new AppError(`Invalid ${err.path}: ${err.value}`, 400);
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return new AppError(`Duplicate value for ${field}`, 409);
  }
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return new AppError('Invalid or expired token. Please log in again.', 401);
  }
  return err;
}

// Final error handler — placed last in app.js
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const error = normalizeError(err);
  const statusCode = error.statusCode || 500;
  // Required here (not at the top) so this file still loads in scripts without a .env
  const { isProduction: isProd } = require('../config/env');

  if (!error.isOperational && !isProd) {
    // eslint-disable-next-line no-console
    console.error(err);
  }

  res.status(statusCode).json({
    success: false,
    message: error.isOperational || !isProd ? error.message : 'Internal server error',
    ...(isProd ? {} : { stack: error.stack }),
  });
}

module.exports = { AppError, notFound, errorHandler };