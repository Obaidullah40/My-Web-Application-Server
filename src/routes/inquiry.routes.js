const express = require('express');
const { protect } = require('../middleware/auth');
const {
  listInquiries,
  getInquiry,
  updateInquiry,
  deleteInquiry,
} = require('../controllers/inquiry.controller');

const router = express.Router();

// The inquiry inbox is admin-only.
router.use(protect);

router.get('/', listInquiries);
router.route('/:id').get(getInquiry).put(updateInquiry).delete(deleteInquiry);

module.exports = router;
