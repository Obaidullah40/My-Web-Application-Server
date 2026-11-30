const express = require('express');
const rateLimit = require('express-rate-limit');
const { createInquiry } = require('../controllers/inquiry.controller');
const { getPublicProfile } = require('../controllers/profile.controller');
const { listPublicProjects } = require('../controllers/portfolioProject.controller');
const { listPublicPosts, getPublicPost } = require('../controllers/post.controller');
const { getPublicContent } = require('../controllers/publicContent.controller');

const router = express.Router();

// Anyone can send a message, but only 5 per 15 minutes from one address (stops spam floods).
const inquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many messages. Please try again in a few minutes.' },
});

router.post('/inquiries', inquiryLimiter, createInquiry);
router.get('/profile', getPublicProfile);
router.get('/portfolio-projects', listPublicProjects);
router.get('/content', getPublicContent);
router.get('/posts', listPublicPosts);
router.get('/posts/:slug', getPublicPost);

module.exports = router;
