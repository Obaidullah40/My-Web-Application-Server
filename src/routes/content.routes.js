const express = require('express');
const { protect } = require('../middleware/auth');
const { createCrudController } = require('../controllers/contentFactory');
const { parseSkill, parseService, parseExperience, parseTestimonial } = require('../validators/contentInput');
const Skill = require('../models/Skill');
const Service = require('../models/Service');
const Experience = require('../models/Experience');
const Testimonial = require('../models/Testimonial');

// One admin-only router per kind of content, all built the same way.
function crudRouter(options) {
  const controller = createCrudController(options);
  const router = express.Router();
  router.use(protect);
  router.route('/').get(controller.list).post(controller.create);
  router.route('/:id').get(controller.get).put(controller.update).delete(controller.remove);
  return router;
}

module.exports = {
  skillRoutes: crudRouter({ Model: Skill, parse: parseSkill, label: 'Skill' }),
  serviceRoutes: crudRouter({ Model: Service, parse: parseService, label: 'Service' }),
  experienceRoutes: crudRouter({ Model: Experience, parse: parseExperience, label: 'Experience' }),
  testimonialRoutes: crudRouter({ Model: Testimonial, parse: parseTestimonial, label: 'Testimonial' }),
};
