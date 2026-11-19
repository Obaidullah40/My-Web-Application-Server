const express = require('express');
const { protect } = require('../middleware/auth');
const {
  listInvoices,
  getInvoice,
  createInvoice,
  updateInvoice,
  deleteInvoice,
} = require('../controllers/invoice.controller');

const router = express.Router();

// Every invoice route is admin-only.
router.use(protect);

router.route('/').get(listInvoices).post(createInvoice);
router.route('/:id').get(getInvoice).put(updateInvoice).delete(deleteInvoice);

module.exports = router;
