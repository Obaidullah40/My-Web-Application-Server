const express = require('express');
const { protect } = require('../middleware/auth');
const {
  listPayments,
  getPayment,
  createPayment,
  updatePayment,
  reversePayment,
} = require('../controllers/payment.controller');

const router = express.Router();

// Every payment route is admin-only. There is no delete route on purpose:
// payments are reversed, never erased.
router.use(protect);

router.route('/').get(listPayments).post(createPayment);
router.route('/:id').get(getPayment).put(updatePayment);
router.post('/:id/reverse', reversePayment);

module.exports = router;
