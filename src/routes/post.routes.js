const express = require('express');
const { protect } = require('../middleware/auth');
const { listPosts, getPost, createPost, updatePost, deletePost } = require('../controllers/post.controller');

const router = express.Router();

// Writing and managing posts is admin-only. The website reads them through /api/public/posts.
router.use(protect);

router.route('/').get(listPosts).post(createPost);
router.route('/:id').get(getPost).put(updatePost).delete(deletePost);

module.exports = router;
