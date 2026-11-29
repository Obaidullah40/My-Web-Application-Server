const express = require('express');
const { protect } = require('../middleware/auth');
const { createCrudController } = require('../controllers/contentFactory');
const { parseSkill, parseService, parseExperience, parseTestimonial } = require('../validators/contentInput');
const Skill = require('../models/Skill');
const Service = require('../models/Service');
const Experience = require('../models/Experience');
const Testimonial = require('../models/Testimonial');
const asyncHandler = require('../utils/asyncHandler');
const { importSkills, importServices, importExperience } = require('../services/importDefaults');

// One admin-only router per kind of content, all built the same way.
function crudRouter(options) {
  const controller = createCrudController(options);
  const router = express.Router();
  router.use(protect);
  router.route('/').get(controller.list).post(controller.create);
  // POST /import-defaults: copies the website's built-in items into an empty list
  if (options.importDefaults) {
    router.post(
      '/import-defaults',
      asyncHandler(async (req, res) => {
        res.json({ success: true, ...(await options.importDefaults(options.Model)) });
      })
    );
  }
  router.route('/:id').get(controller.get).put(controller.update).delete(controller.remove);
  return router;
}

module.exports = {
  skillRoutes: crudRouter({ Model: Skill, parse: parseSkill, label: 'Skill', importDefaults: importSkills }),
  serviceRoutes: crudRouter({ Model: Service, parse: parseService, label: 'Service', importDefaults: importServices }),
  experienceRoutes: crudRouter({ Model: Experience, parse: parseExperience, label: 'Experience', importDefaults: importExperience }),
  testimonialRoutes: crudRouter({ Model: Testimonial, parse: parseTestimonial, label: 'Testimonial' }),
};
