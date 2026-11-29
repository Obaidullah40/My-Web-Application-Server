// Checks a portfolio project sent from the admin panel. Only the listed fields are read.
const { AppError } = require('../middleware/errorHandler');
const { isCloudinaryImageUrl } = require('../services/cloudinary');

const ACCENTS = ['teal', 'indigo', 'rose'];
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const WEB_RE = /^https?:\/\/\S+$/;

// "Corporate Website 2026!" -> "corporate-website-2026"
function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function text(value, label, max, { required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new AppError(`${label} is required`, 400);
    return '';
  }
  if (typeof value !== 'string') throw new AppError(`Invalid value for ${label}`, 400);
  const clean = value.trim();
  if (required && !clean) throw new AppError(`${label} is required`, 400);
  if (clean.length > max) throw new AppError(`${label} is too long (maximum ${max} characters)`, 400);
  return clean;
}

function textList(value, label, { maxItems, maxLength, dedupe = false }) {
  if (!Array.isArray(value)) throw new AppError(`${label} must be a list`, 400);
  const items = [];
  for (const entry of value) {
    const clean = text(entry, label, maxLength).replace(/\s+/g, ' ');
    if (!clean) continue;
    if (dedupe && items.some((existing) => existing.toLowerCase() === clean.toLowerCase())) continue;
    items.push(clean);
  }
  if (items.length > maxItems) throw new AppError(`${label}: at most ${maxItems} items`, 400);
  return items;
}

// cloudName: the Cloudinary account name. Pictures must come from that account.
function parsePortfolioProjectInput(body = {}, { partial = false, cloudName = '' } = {}) {
  const data = {};

  if (body.title !== undefined || !partial) {
    data.title = text(body.title, 'Title', 120, { required: true });
  }

  if (body.slug !== undefined && String(body.slug).trim() !== '') {
    const slug = text(body.slug, 'Slug', 80).toLowerCase();
    if (!SLUG_RE.test(slug)) {
      throw new AppError('Slug can only have English letters, numbers and dashes (for example my-project)', 400);
    }
    data.slug = slug;
  } else if (!partial) {
    data.slug = slugify(data.title);
    if (!data.slug) {
      throw new AppError('Please give a slug with English letters (for example my-project)', 400);
    }
  }

  const simple = [
    ['tagline', 'Tagline', 160],
    ['year', 'Year', 10],
    ['description', 'Description', 3000],
    ['clientName', 'Client name', 120],
    ['icon', 'Icon', 8],
    ['seoTitle', 'SEO title', 70],
    ['seoDescription', 'SEO description', 160],
  ];
  for (const [field, label, max] of simple) {
    if (body[field] !== undefined) data[field] = text(body[field], label, max);
  }

  for (const [field, label] of [
    ['liveUrl', 'Live link'],
    ['codeUrl', 'Code link'],
  ]) {
    if (body[field] !== undefined) {
      const link = text(body[field], label, 300);
      if (link && !WEB_RE.test(link)) throw new AppError(`${label} must start with https://`, 400);
      data[field] = link;
    }
  }

  if (body.accent !== undefined) {
    if (!ACCENTS.includes(body.accent)) throw new AppError('Colour must be teal, indigo or rose', 400);
    data.accent = body.accent;
  }

  if (body.features !== undefined) {
    data.features = textList(body.features, 'Features', { maxItems: 12, maxLength: 200 });
  }
  if (body.technologies !== undefined) {
    data.technologies = textList(body.technologies, 'Technologies', { maxItems: 30, maxLength: 50, dedupe: true });
  }

  if (body.screenshots !== undefined) {
    if (!Array.isArray(body.screenshots) || body.screenshots.length > 12) {
      throw new AppError('Screenshots must be a list of at most 12 pictures', 400);
    }
    data.screenshots = body.screenshots.map((shot) => {
      if (!shot || typeof shot !== 'object') throw new AppError('A screenshot is not valid', 400);
      if (!isCloudinaryImageUrl(shot.url, cloudName)) {
        throw new AppError('Pictures must be uploaded from the admin panel (they are stored in Cloudinary)', 400);
      }
      return { url: shot.url, caption: shot.caption === undefined ? '' : text(shot.caption, 'Caption', 120) };
    });
  }

  if (body.sortOrder !== undefined) {
    const order = Number(body.sortOrder);
    if (!Number.isInteger(order) || order < -1000 || order > 1000) {
      throw new AppError('Order must be a whole number between -1000 and 1000', 400);
    }
    data.sortOrder = order;
  }

  if (body.isPublished !== undefined) {
    if (typeof body.isPublished !== 'boolean') throw new AppError('Published must be true or false', 400);
    data.isPublished = body.isPublished;
  }

  return data;
}

module.exports = { parsePortfolioProjectInput, slugify };
