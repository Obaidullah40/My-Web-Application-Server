// Checks messages from the public contact form (anyone on the internet can send these,
// so everything is checked strictly) and the changes the admin makes to an inquiry.
const { AppError } = require('../middleware/errorHandler');

const STATUSES = ['new', 'contacted', 'in_discussion', 'converted', 'closed'];
const EMAIL_RE = /^\S+@\S+\.\S+$/;
const PHONE_RE = /^[0-9+()\-\s]{6,30}$/;

function text(value, label, { max, required = false, min = 0 }) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new AppError(`${label} is required`, 400);
    return '';
  }
  if (typeof value !== 'string') {
    throw new AppError(`Invalid value for ${label}`, 400);
  }
  const clean = value.trim();
  if (required && !clean) throw new AppError(`${label} is required`, 400);
  if (clean && clean.length < min) throw new AppError(`${label} is too short`, 400);
  if (clean.length > max) throw new AppError(`${label} is too long (maximum ${max} characters)`, 400);
  return clean;
}

// Signals that a bot (not a person) sent the form:
// 1) a hidden field was filled (older copies of the form had one),
// 2) the form did not say how long it was open (the website's form always does, so the
//    message was posted straight to the API by a script),
// 3) the form was sent less than 2 seconds after it was opened.
// All are only flags: the message is still kept, in the Spam list, and can be marked not spam.
const MIN_FILL_MS = 2000;

function spamReason(body = {}) {
  if (['trap', 'website'].some((field) => typeof body[field] === 'string' && body[field].trim() !== '')) {
    return 'hidden field was filled';
  }
  const elapsed = body.elapsedMs;
  if (typeof elapsed !== 'number' || !Number.isFinite(elapsed) || elapsed < 0) {
    return 'no form timing';
  }
  if (elapsed < MIN_FILL_MS) {
    return 'sent too fast';
  }
  return '';
}

function isSpam(body = {}) {
  return spamReason(body) !== '';
}

function parseInquiryInput(body = {}) {
  const name = text(body.name, 'Name', { max: 100, required: true });
  const email = text(body.email, 'Email', { max: 150 });
  const phone = text(body.phone, 'Phone', { max: 30 });
  const message = text(body.message, 'Message', { max: 3000, required: true, min: 5 });

  if (email && !EMAIL_RE.test(email)) {
    throw new AppError('Email address is not valid', 400);
  }
  if (phone && !PHONE_RE.test(phone)) {
    throw new AppError('Phone number is not valid', 400);
  }
  if (!email && !phone) {
    throw new AppError('Please give an email address or a phone number so I can reply', 400);
  }

  const data = { name, message };
  if (email) data.email = email;
  if (phone) data.phone = phone;

  const subject = text(body.subject, 'Subject', { max: 150 });
  const service = text(body.service, 'Service', { max: 100 });
  const budget = text(body.budget, 'Budget', { max: 50 });
  const timeline = text(body.timeline, 'Timeline', { max: 50 });
  if (subject) data.subject = subject;
  if (service) data.service = service;
  if (budget) data.budget = budget;
  if (timeline) data.timeline = timeline;

  return data;
}

// Which form the message came from. Only known names are accepted; anything else is the
// normal contact form, so a visitor can never write their own value here.
const SOURCES = { contact: 'website', quote: 'quote page' };

function inquirySource(body = {}) {
  const form = body.form;
  return typeof form === 'string' && Object.prototype.hasOwnProperty.call(SOURCES, form) ? SOURCES[form] : SOURCES.contact;
}

// The admin can change the status and the read and important flags only.
function parseInquiryUpdate(body = {}) {
  const data = {};

  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) {
      throw new AppError('Status is not valid', 400);
    }
    data.status = body.status;
  }
  for (const field of ['isRead', 'isImportant', 'isSpam']) {
    if (body[field] !== undefined) {
      if (typeof body[field] !== 'boolean') {
        throw new AppError(`${field} must be true or false`, 400);
      }
      data[field] = body[field];
    }
  }
  return data;
}

module.exports = { parseInquiryInput, inquirySource, parseInquiryUpdate, isSpam, spamReason, INQUIRY_STATUSES: STATUSES };
