const express = require('express');
const { protect } = require('../middleware/auth');
const {
  listClients,
  getClient,
  createClient,
  updateClient,
  deleteClient,
} = require('../controllers/client.controller');

const router = express.Router();

// Every client route is admin-only.
router.use(protect);

router.route('/').get(listClients).post(createClient);
router.route('/:id').get(getClient).put(updateClient).delete(deleteClient);

module.exports = router;
