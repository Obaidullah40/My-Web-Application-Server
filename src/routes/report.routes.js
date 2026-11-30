const express = require('express');
const { protect } = require('../middleware/auth');
const { getReports } = require('../controllers/report.controller');

const router = express.Router();

// Reports are admin-only.
router.use(protect);

router.get('/', getReports);

module.exports = router;
