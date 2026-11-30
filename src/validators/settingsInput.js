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
  // Invoice defaults
  invoicePrefix: { label: 'Invoice number prefix', max: 20 },
  defaultCurrency: { label: 'Default currency', max: 3 },
  defaultTerms: { label: 'Default payment terms', max: 2000 },
  defaultNotes: { label: 'Default notes', max: 2000 },
};

const EMAIL_RE = /^\S+@\S+\.\S+$/;
// Only small PNG, JPG or WebP pictures. SVG is not allowed on purpose.
const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
// Letters, digits, - _ / . and the {YYYY} year placeholder. No spaces.
const PREFIX_RE = /^(?:[A-Za-z0-9\-_/.]|\{YYYY\})+$/;
const CURRENCY_RE = /^[A-Z]{3}$/;

const MAX_DUE_DAYS = 365;
const MAX_NEXT_NUMBER = 999999;

const isEmpty = (value) => value === '' || value === null;

function wholeNumber(value, label, min, max) {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isInteger(number) || number < min || number > max) {
    throw new AppError(`${label} must be a whole number from ${min} to ${max}`, 400);
  }
  return number;
}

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
  if (data.invoicePrefix && !PREFIX_RE.test(data.invoicePrefix)) {
    throw new AppError('Invoice number prefix can only use letters, numbers, - _ / . and {YYYY}', 400);
  }
  if (data.defaultCurrency) {
    data.defaultCurrency = data.defaultCurrency.toUpperCase();
    if (!CURRENCY_RE.test(data.defaultCurrency)) {
      throw new AppError('Default currency must be a 3-letter code such as BDT', 400);
    }
  }

  // Empty = no default due date.
  if (body.defaultDueDays !== undefined) {
    data.defaultDueDays = isEmpty(body.defaultDueDays)
      ? null
      : wholeNumber(body.defaultDueDays, 'Days until due', 0, MAX_DUE_DAYS);
  }

  return data;
}

// "Next invoice number" is not stored in Settings (it goes to the counter),
// so it is read separately. Returns undefined when not sent.
function parseNextInvoiceNumber(body = {}) {
  if (body.nextInvoiceNumber === undefined || isEmpty(body.nextInvoiceNumber)) return undefined;
  return wholeNumber(body.nextInvoiceNumber, 'Next invoice number', 1, MAX_NEXT_NUMBER);
}

module.exports = {
  parseSettingsInput,
  parseNextInvoiceNumber,
  SETTINGS_FIELDS: Object.keys(FIELDS),
};
