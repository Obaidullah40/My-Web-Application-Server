const express = require('express');
const { protect } = require('../middleware/auth');
const {
  listProjects,
  getProject,
  createProject,
  updateProject,
  deleteProject,
} = require('../controllers/project.controller');

const router = express.Router();

// Every project route is admin-only.
router.use(protect);

router.route('/').get(listProjects).post(createProject);
router.route('/:id').get(getProject).put(updateProject).delete(deleteProject);

module.exports = router;
