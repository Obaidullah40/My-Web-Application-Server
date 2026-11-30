const Post = require('../models/Post');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { cloudinary } = require('../config/env');
const { parsePostInput } = require('../validators/postInput');
const { makeExcerpt, readingMinutes } = require('../services/postText');

// What the website may show: published, and the publish time has come.
// A future publishedAt is a scheduled post; it appears by itself once the time passes.
const visibleNow = (now = new Date()) => ({ status: 'published', publishedAt: { $lte: now } });

// "draft", "scheduled" or "published", for the admin list.
function stateOf(post, now = new Date()) {
  if (post.status !== 'published') return 'draft';
  return post.publishedAt && new Date(post.publishedAt) > now ? 'scheduled' : 'published';
}

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The fields a post list on the website needs (no full text).
function toPublicSummary(post) {
  return {
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt || makeExcerpt(post.content),
    coverImage: post.coverImage,
    coverAlt: post.coverAlt,
    tags: post.tags,
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt,
    readingMinutes: readingMinutes(post.content),
  };
}

// GET /api/posts  (admin) — every post, drafts and scheduled ones too
const listPosts = asyncHandler(async (req, res) => {
  const posts = await Post.find().select('-content').sort({ updatedAt: -1 }).lean();
  const now = new Date();
  res.json({ success: true, data: posts.map((p) => ({ ...p, state: stateOf(p, now) })) });
});

// GET /api/posts/:id  (admin)
const getPost = asyncHandler(async (req, res) => {
  const post = await Post.findById(req.params.id).lean();
  if (!post) throw new AppError('Post not found', 404);
  res.json({ success: true, post: { ...post, state: stateOf(post) } });
});

// POST /api/posts  (admin)
const createPost = asyncHandler(async (req, res) => {
  const data = parsePostInput(req.body, { partial: false, cloudName: cloudinary.cloudName });
  const post = await Post.create(data); // a repeated slug becomes a 409 error
  const saved = post.toObject();
  res.status(201).json({ success: true, post: { ...saved, state: stateOf(saved) } });
});

// PUT /api/posts/:id  (admin)
const updatePost = asyncHandler(async (req, res) => {
  const existing = await Post.findById(req.params.id).select('status publishedAt').lean();
  if (!existing) throw new AppError('Post not found', 404);
  const data = parsePostInput(req.body, { partial: true, cloudName: cloudinary.cloudName, existing });
  const post = await Post.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true }).lean();
  if (!post) throw new AppError('Post not found', 404);
  res.json({ success: true, post: { ...post, state: stateOf(post) } });
});

// DELETE /api/posts/:id  (admin). Pictures stay in Cloudinary.
const deletePost = asyncHandler(async (req, res) => {
  const post = await Post.findByIdAndDelete(req.params.id);
  if (!post) throw new AppError('Post not found', 404);
  res.json({ success: true, message: 'Post deleted' });
});

// GET /api/public/posts?tag=&page=&limit=  (public, used by the website)
const listPublicPosts = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 100);
  const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 1000);
  const tag = typeof req.query.tag === 'string' ? req.query.tag.trim().slice(0, 30) : '';

  const now = new Date();
  const filter = visibleNow(now);
  if (tag) filter.tags = { $regex: `^${escapeRegex(tag)}$`, $options: 'i' };

  const [total, posts, tagCounts] = await Promise.all([
    Post.countDocuments(filter),
    Post.find(filter)
      .sort({ publishedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('slug title excerpt content coverImage coverAlt tags publishedAt updatedAt')
      .lean(),
    Post.aggregate([
      { $match: visibleNow(now) },
      { $unwind: '$tags' },
      { $group: { _id: '$tags', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 50 },
    ]),
  ]);

  res.json({
    success: true,
    posts: posts.map(toPublicSummary),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    tags: tagCounts.map((t) => ({ name: t._id, count: t.count })),
  });
});

// GET /api/public/posts/:slug  (public) — one post with its full text, plus the posts before and after it
const getPublicPost = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase().slice(0, 100);
  const now = new Date();
  const post = await Post.findOne({ ...visibleNow(now), slug }).lean();
  if (!post) throw new AppError('Post not found', 404);

  const fields = 'slug title publishedAt';
  const [newer, older] = await Promise.all([
    Post.findOne({ ...visibleNow(now), publishedAt: { $gt: post.publishedAt, $lte: now } })
      .sort({ publishedAt: 1 })
      .select(fields)
      .lean(),
    Post.findOne({ ...visibleNow(now), publishedAt: { $lt: post.publishedAt } })
      .sort({ publishedAt: -1 })
      .select(fields)
      .lean(),
  ]);

  res.json({
    success: true,
    post: {
      ...toPublicSummary(post),
      content: post.content,
      seoTitle: post.seoTitle,
      seoDescription: post.seoDescription,
    },
    newer: newer ? { slug: newer.slug, title: newer.title } : null,
    older: older ? { slug: older.slug, title: older.title } : null,
  });
});

module.exports = {
  listPosts,
  getPost,
  createPost,
  updatePost,
  deletePost,
  listPublicPosts,
  getPublicPost,
  stateOf,
};
