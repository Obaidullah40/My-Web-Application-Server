// Checks the website profile sent from the admin panel. Only the listed fields are read.
const { AppError } = require('../middleware/errorHandler');

const TEXT_FIELDS = {
  name: { label: 'Name', max: 100 },
  fullName: { label: 'Full name', max: 100 },
  role: { label: 'Role', max: 150 },
  headline: { label: 'Headline', max: 200 },
  intro: { label: 'Intro', max: 600 },
  availability: { label: 'Availability', max: 150 },
  location: { label: 'Location', max: 150 },
  email: { label: 'Email', max: 150 },
  phone: { label: 'Phone', max: 30 },
};

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const WHATSAPP_RE = /^[0-9]{8,15}$/;
// A file in the website (starts with /) or a web address
const LINK_RE = /^(\/[^\s]*|https?:\/\/[^\s]+)$/;

function cleanText(value, label, max) {
  if (typeof value !== 'string') {
    throw new AppError(`Invalid value for ${label}`, 400);
  }
  const text = value.trim();
  if (text.length > max) {
    throw new AppError(`${label} is too long (maximum ${max} characters)`, 400);
  }
  return text;
}

function parseProfileInput(body = {}) {
  const data = {};

  for (const [field, { label, max }] of Object.entries(TEXT_FIELDS)) {
    if (body[field] !== undefined) data[field] = cleanText(body[field], label, max);
  }
  if (data.email && !EMAIL_RE.test(data.email)) {
    throw new AppError('Email address is not valid', 400);
  }

  if (body.whatsapp !== undefined) {
    const digits = cleanText(body.whatsapp, 'WhatsApp number', 20);
    if (digits && !WHATSAPP_RE.test(digits)) {
      throw new AppError('WhatsApp number must be digits only, with the country code (for example 8801838113030)', 400);
    }
    data.whatsapp = digits;
  }

  for (const [field, label] of [
    ['resumeUrl', 'Resume link'],
    ['photo', 'Photo link'],
  ]) {
    if (body[field] !== undefined) {
      const link = cleanText(body[field], label, 300);
      if (link && !LINK_RE.test(link)) {
        throw new AppError(`${label} must start with / or https://`, 400);
      }
      data[field] = link;
    }
  }

  if (body.socials !== undefined) {
    if (!Array.isArray(body.socials) || body.socials.length > 10) {
      throw new AppError('Social links must be a list of at most 10', 400);
    }
    data.socials = body.socials
      .map((item) => {
        if (!item || typeof item !== 'object') throw new AppError('A social link is not valid', 400);
        return {
          label: cleanText(item.label, 'Social link name', 30),
          href: cleanText(item.href, 'Social link address', 300),
        };
      })
      .filter((item) => item.label || item.href);
    for (const item of data.socials) {
      if (!item.label || !/^https?:\/\/\S+$/.test(item.href)) {
        throw new AppError('Each social link needs a name and an address starting with https://', 400);
      }
    }
  }

  if (body.about !== undefined) {
    if (!Array.isArray(body.about) || body.about.length > 6) {
      throw new AppError('About must be a list of at most 6 paragraphs', 400);
    }
    data.about = body.about.map((paragraph) => cleanText(paragraph, 'About paragraph', 1500)).filter(Boolean);
  }

  if (body.stats !== undefined) {
    if (!Array.isArray(body.stats) || body.stats.length > 4) {
      throw new AppError('Stats must be a list of at most 4', 400);
    }
    data.stats = body.stats
      .map((item) => {
        if (!item || typeof item !== 'object') throw new AppError('A stat is not valid', 400);
        return {
          value: cleanText(item.value, 'Stat value', 20),
          label: cleanText(item.label, 'Stat label', 50),
          hint: item.hint === undefined ? '' : cleanText(item.hint, 'Stat hint', 100),
        };
      })
      .filter((item) => item.value || item.label);
    for (const item of data.stats) {
      if (!item.value || !item.label) {
        throw new AppError('Each stat needs a value and a label', 400);
      }
    }
  }

  return data;
}

module.exports = { parseProfileInput, PROFILE_TEXT_FIELDS: Object.keys(TEXT_FIELDS) };
