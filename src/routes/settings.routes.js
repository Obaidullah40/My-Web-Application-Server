const express = require('express');
const { protect } = require('../middleware/auth');
const { getSettings, updateSettings } = require('../controllers/settings.controller');

const router = express.Router();

// Settings are admin-only.
router.use(protect);

router.route('/').get(getSettings).put(updateSettings);

module.exports = router;
