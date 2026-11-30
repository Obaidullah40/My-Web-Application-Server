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

// Wrong current passwords count too, so a stolen session cannot be used to guess it.
const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Try again in 15 minutes.' },
});

router.post('/login', loginLimiter, login);
router.put('/password', protect, passwordLimiter, changePassword);
router.post('/logout', logout);
router.get('/me', protect, me);

module.exports = router;
