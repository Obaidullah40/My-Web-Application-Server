const express = require('express');
const { protect } = require('../middleware/auth');
const {
  listPortfolioProjects,
  getPortfolioProject,
  createPortfolioProject,
  updatePortfolioProject,
  deletePortfolioProject,
} = require('../controllers/portfolioProject.controller');

const asyncHandler = require('../utils/asyncHandler');
const PortfolioProject = require('../models/PortfolioProject');
const { importProjects } = require('../services/importDefaults');

const router = express.Router();

// Managing the portfolio is admin-only.
router.use(protect);

router.route('/').get(listPortfolioProjects).post(createPortfolioProject);
// POST /api/portfolio-projects/import-defaults: adds the website's built-in projects that are not saved yet
router.post(
  '/import-defaults',
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await importProjects(PortfolioProject)) });
  })
);
router.route('/:id').get(getPortfolioProject).put(updatePortfolioProject).delete(deletePortfolioProject);

module.exports = router;
