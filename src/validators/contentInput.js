// Checks skills, services, experience and testimonials sent from the admin panel.
// Only the listed fields are read. Each function returns the cleaned fields.
const { AppError } = require('../middleware/errorHandler');

const ICONS = ['code', 'server', 'search', 'wrench'];
const MONTH_RE = /^\d{4}(-(0[1-9]|1[0-2]))?$/; // 2024 or 2024-05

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

function whole(value, label, { min, max }) {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isInteger(number) || number < min || number > max) {
    throw new AppError(`${label} must be a whole number from ${min} to ${max}`, 400);
  }
  return number;
}

function flag(value, label) {
  if (typeof value !== 'boolean') throw new AppError(`${label} must be true or false`, 400);
  return value;
}

function list(value, label, { maxItems, maxLength, dedupe = false }) {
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

// the fields every kind of content has
function common(body, data) {
  if (body.sortOrder !== undefined) data.sortOrder = whole(body.sortOrder, 'Order', { min: -1000, max: 1000 });
  if (body.isPublished !== undefined) data.isPublished = flag(body.isPublished, 'Published');
}

function parseSkill(body = {}, { partial = false } = {}) {
  const data = {};
  if (body.name !== undefined || !partial) data.name = text(body.name, 'Name', 60, { required: true });
  if (body.category !== undefined) data.category = text(body.category, 'Category', 40) || 'Other';
  if (body.level !== undefined) data.level = whole(body.level, 'Level', { min: 0, max: 100 });
  common(body, data);
  return data;
}

function parseService(body = {}, { partial = false } = {}) {
  const data = {};
  if (body.title !== undefined || !partial) data.title = text(body.title, 'Title', 80, { required: true });
  if (body.description !== undefined) data.description = text(body.description, 'Description', 400);
  if (body.points !== undefined) data.points = list(body.points, 'Points', { maxItems: 8, maxLength: 150 });
  if (body.icon !== undefined) {
    if (!ICONS.includes(body.icon)) throw new AppError('Icon must be code, server, search or wrench', 400);
    data.icon = body.icon;
  }
  common(body, data);
  return data;
}

function parseExperience(body = {}, { partial = false } = {}) {
  const data = {};
  if (body.role !== undefined || !partial) data.role = text(body.role, 'Role', 100, { required: true });
  if (body.company !== undefined || !partial) data.company = text(body.company, 'Company', 100, { required: true });

  for (const [field, label] of [
    ['startDate', 'Start date'],
    ['endDate', 'End date'],
  ]) {
    if (body[field] !== undefined) {
      const value = text(body[field], label, 30);
      if (value && !MONTH_RE.test(value)) throw new AppError(`${label} must look like 2024 or 2024-05`, 400);
      data[field] = value;
    }
  }
  if (body.isCurrent !== undefined) {
    data.isCurrent = flag(body.isCurrent, 'Current position');
    if (data.isCurrent) data.endDate = ''; // a current position has no end date
  }
  if (data.startDate && data.endDate && data.endDate < data.startDate) {
    throw new AppError('End date cannot be before the start date', 400);
  }

  if (body.description !== undefined) data.description = text(body.description, 'Description', 1000);
  if (body.technologies !== undefined) {
    data.technologies = list(body.technologies, 'Technologies', { maxItems: 30, maxLength: 50, dedupe: true });
  }
  common(body, data);
  return data;
}

function parseTestimonial(body = {}, { partial = false } = {}) {
  const data = {};
  if (body.name !== undefined || !partial) data.name = text(body.name, 'Name', 80, { required: true });
  if (body.role !== undefined) data.role = text(body.role, 'Role', 80);
  if (body.company !== undefined) data.company = text(body.company, 'Company', 80);
  if (body.text !== undefined || !partial) data.text = text(body.text, 'Testimonial text', 600, { required: true });
  if (body.rating !== undefined) data.rating = whole(body.rating, 'Rating', { min: 0, max: 5 });
  common(body, data);
  return data;
}

module.exports = { parseSkill, parseService, parseExperience, parseTestimonial };
