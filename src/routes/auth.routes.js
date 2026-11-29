const express = require('express');
const rateLimit = require('express-rate-limit');
const { login, logout, me, changePassword } = require('../controllers/auth.controller');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Strict limit on login attempts: 10 per 15 minutes per IP.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Try again in 15 minutes.' },
});

router.post('/login', loginLimiter, login);
router.post('/logout', logout);
router.get('/me', protect, me);
// Same strict limit as login, so the current password cannot be guessed here either.
router.post('/change-password', loginLimiter, protect, changePassword);

module.exports = router;
