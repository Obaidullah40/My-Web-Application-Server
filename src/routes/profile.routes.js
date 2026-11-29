const express = require('express');
const { protect } = require('../middleware/auth');
const { getProfile, updateProfile } = require('../controllers/profile.controller');

const router = express.Router();

// Editing the website profile is admin-only.
router.use(protect);

router.route('/').get(getProfile).put(updateProfile);

module.exports = router;
