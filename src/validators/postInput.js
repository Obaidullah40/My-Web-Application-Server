// Checks a blog post sent from the admin panel. Only the listed fields are read.
const { AppError } = require('../middleware/errorHandler');
const { isCloudinaryImageUrl } = require('../services/cloudinary');
const { slugify } = require('./portfolioProjectInput');

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const STATUSES = ['draft', 'published'];

function text(value, label, max, { required = false, trim = true } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new AppError(`${label} is required`, 400);
    return '';
  }
  if (typeof value !== 'string') throw new AppError(`Invalid value for ${label}`, 400);
  const clean = trim ? value.trim() : value;
  if (required && !clean.trim()) throw new AppError(`${label} is required`, 400);
  if (clean.length > max) throw new AppError(`${label} is too long (maximum ${max} characters)`, 400);
  return clean;
}

// "Next.js", "next.js " and "" -> one "Next.js". At most 10 tags of 30 characters.
function parseTags(value) {
  if (!Array.isArray(value)) throw new AppError('Tags must be a list', 400);
  const tags = [];
  for (const entry of value) {
    const clean = text(entry, 'Tag', 30).replace(/\s+/g, ' ');
    if (!clean) continue;
    if (/[/?#<>]/.test(clean)) throw new AppError('A tag cannot contain / ? # < or >', 400);
    if (tags.some((t) => t.toLowerCase() === clean.toLowerCase())) continue;
    tags.push(clean);
  }
  if (tags.length > 10) throw new AppError('Tags: at most 10', 400);
  return tags;
}

function parseDate(value) {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' && !(value instanceof Date)) throw new AppError('Publish date is not valid', 400);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new AppError('Publish date is not valid', 400);
  const year = date.getUTCFullYear();
  if (year < 2000 || year > 2100) throw new AppError('Publish date must be between 2000 and 2100', 400);
  return date;
}

// existing: the saved post when updating, so the rules can see the final status and date.
// now: injectable for tests.
function parsePostInput(body = {}, { partial = false, cloudName = '', existing = null, now = new Date() } = {}) {
  const data = {};

  if (body.title !== undefined || !partial) {
    data.title = text(body.title, 'Title', 150, { required: true });
  }

  if (body.slug !== undefined && String(body.slug).trim() !== '') {
    const slug = text(body.slug, 'Slug', 100).toLowerCase();
    if (!SLUG_RE.test(slug)) {
      throw new AppError('Slug can only have English letters, numbers and dashes (for example my-first-post)', 400);
    }
    data.slug = slug;
  } else if (!partial) {
    // A title in Bangla has no English letters, so it gets a short unique address instead.
    data.slug = slugify(data.title) || `post-${now.getTime().toString(36)}`;
  }

  if (body.excerpt !== undefined) data.excerpt = text(body.excerpt, 'Summary', 300);
  if (body.content !== undefined) data.content = text(body.content, 'Post text', 100000, { trim: false }).replace(/\s+$/, '');
  if (body.coverAlt !== undefined) data.coverAlt = text(body.coverAlt, 'Cover description', 160);
  if (body.seoTitle !== undefined) data.seoTitle = text(body.seoTitle, 'SEO title', 70);
  if (body.seoDescription !== undefined) data.seoDescription = text(body.seoDescription, 'SEO description', 160);

  if (body.coverImage !== undefined) {
    const url = text(body.coverImage, 'Cover picture', 500);
    if (url && !isCloudinaryImageUrl(url, cloudName)) {
      throw new AppError('The cover picture must be uploaded from the admin panel (it is stored in Cloudinary)', 400);
    }
    data.coverImage = url;
  }

  if (body.tags !== undefined) data.tags = parseTags(body.tags);

  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) throw new AppError('Status must be draft or published', 400);
    data.status = body.status;
  }
  if (body.publishedAt !== undefined) data.publishedAt = parseDate(body.publishedAt);

  // Publishing without a date means "now". The date is kept when a post goes back to draft,
  // so publishing it again keeps its original date unless a new one is given.
  const finalStatus = data.status ?? existing?.status ?? 'draft';
  const finalDate = data.publishedAt !== undefined ? data.publishedAt : existing?.publishedAt ?? null;
  if (finalStatus === 'published' && !finalDate) data.publishedAt = now;

  return data;
}

module.exports = { parsePostInput, parseTags };
