// Checks settings sent from the browser. Only the listed fields are read.
const { AppError } = require('../middleware/errorHandler');

const FIELDS = {
  businessName: { label: 'Business name', max: 150 },
  address: { label: 'Address', max: 500 },
  phone: { label: 'Phone', max: 50 },
  email: { label: 'Email', max: 150 },
  website: { label: 'Website', max: 200 },
  paymentInstructions: { label: 'Payment instructions', max: 1000 },
  footerText: { label: 'Footer text', max: 300 },
  logo: { label: 'Logo', max: 600000 },
  brandColor: { label: 'Colour', max: 7 },
};

const EMAIL_RE = /^\S+@\S+\.\S+$/;
// Only small PNG, JPG or WebP pictures. SVG is not allowed on purpose.
const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function parseSettingsInput(body = {}) {
  const data = {};

  for (const [field, { label, max }] of Object.entries(FIELDS)) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== 'string') {
      throw new AppError(`Invalid value for ${label}`, 400);
    }
    const value = body[field].trim();
    if (value.length > max) {
      throw new AppError(`${label} is too long (maximum ${max} characters)`, 400);
    }
    data[field] = value;
  }

  if (data.email && !EMAIL_RE.test(data.email)) {
    throw new AppError('Email address is not valid', 400);
  }
  if (data.logo && !LOGO_RE.test(data.logo)) {
    throw new AppError('Logo must be a PNG, JPG or WebP image', 400);
  }
  if (data.brandColor && !COLOR_RE.test(data.brandColor)) {
    throw new AppError('Colour must look like #1e40af', 400);
  }

  return data;
}

module.exports = { parseSettingsInput, SETTINGS_FIELDS: Object.keys(FIELDS) };
