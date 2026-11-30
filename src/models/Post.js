const mongoose = require('mongoose');

// A blog post. The text is written in Markdown (headings, lists, links, code ...) and turned
// into a page by the website. A post is only public when status is "published" AND its
// publishedAt time has come, so a future date means "publish automatically at that time".
const postSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 150 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 100 },
    excerpt: { type: String, trim: true, default: '', maxlength: 300 },
    content: { type: String, default: '', maxlength: 100000 },
    coverImage: { type: String, trim: true, default: '' },
    coverAlt: { type: String, trim: true, default: '', maxlength: 160 },
    tags: { type: [String], default: [] },
    status: { type: String, enum: ['draft', 'published'], default: 'draft' },
    publishedAt: { type: Date, default: null },
    seoTitle: { type: String, trim: true, default: '', maxlength: 70 },
    seoDescription: { type: String, trim: true, default: '', maxlength: 160 },
  },
  { timestamps: true }
);

// The website asks for "published posts whose time has come, newest first".
postSchema.index({ status: 1, publishedAt: -1 });
postSchema.index({ tags: 1 });

module.exports = mongoose.model('Post', postSchema);
