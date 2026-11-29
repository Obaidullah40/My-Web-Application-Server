const express = require('express');
const { protect } = require('../middleware/auth');
const { getDashboard } = require('../controllers/dashboard.controller');

const router = express.Router();

// The dashboard is admin-only.
router.get('/', protect, getDashboard);

module.exports = router;
