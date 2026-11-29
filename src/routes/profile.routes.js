const express = require('express');
const { protect } = require('../middleware/auth');
const { getProfile, updateProfile } = require('../controllers/profile.controller');

const asyncHandler = require('../utils/asyncHandler');
const Profile = require('../models/Profile');
const { importProfile } = require('../services/importDefaults');

const router = express.Router();

// Editing the website profile is admin-only.
router.use(protect);

router.route('/').get(getProfile).put(updateProfile);

// POST /api/profile/import-defaults: saves the website's built-in profile text, only if nothing is saved yet
router.post(
  '/import-defaults',
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await importProfile(Profile)) });
  })
);

module.exports = router;
