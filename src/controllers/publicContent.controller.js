const asyncHandler = require('../utils/asyncHandler');
const Skill = require('../models/Skill');
const Service = require('../models/Service');
const Experience = require('../models/Experience');
const Testimonial = require('../models/Testimonial');
const { buildPublicContent } = require('../services/publicContent');

// GET /api/public/content  (public, used by the website)
const getPublicContent = asyncHandler(async (req, res) => {
  const [skills, services, experiences, testimonials] = await Promise.all([
    Skill.find().lean(),
    Service.find().lean(),
    Experience.find().lean(),
    Testimonial.find().lean(),
  ]);
  res.json({ success: true, ...buildPublicContent({ skills, services, experiences, testimonials }) });
});

module.exports = { getPublicContent };
