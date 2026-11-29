const express = require('express');
const { protect } = require('../middleware/auth');
const {
  listProjects,
  listTechnologies,
  getProject,
  createProject,
  updateProject,
  deleteProject,
} = require('../controllers/project.controller');

const router = express.Router();

// Every project route is admin-only.
router.use(protect);

router.route('/').get(listProjects).post(createProject);
// Before '/:id' so "technologies" is not read as a project id.
router.get('/technologies', listTechnologies);
router.route('/:id').get(getProject).put(updateProject).delete(deleteProject);

module.exports = router;
