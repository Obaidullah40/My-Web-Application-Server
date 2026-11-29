const express = require('express');
const { protect } = require('../middleware/auth');
const { signUpload } = require('../controllers/upload.controller');

const router = express.Router();

// Only the admin can upload pictures.
router.post('/sign', protect, signUpload);

module.exports = router;
