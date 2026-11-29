const express = require('express');
const { protect } = require('../middleware/auth');
const {
  listPortfolioProjects,
  getPortfolioProject,
  createPortfolioProject,
  updatePortfolioProject,
  deletePortfolioProject,
} = require('../controllers/portfolioProject.controller');

const router = express.Router();

// Managing the portfolio is admin-only.
router.use(protect);

router.route('/').get(listPortfolioProjects).post(createPortfolioProject);
router.route('/:id').get(getPortfolioProject).put(updatePortfolioProject).delete(deletePortfolioProject);

module.exports = router;
