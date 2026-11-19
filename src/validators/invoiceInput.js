// Checks and cleans invoice data coming from the browser.
// Only the fields listed here are ever read. Money totals (subtotal, total),
// invoiceNumber and anything else sent by the client are ignored on purpose:
// the server calculates totals and generates the number itself.
const { AppError } = require('../middleware/errorHandler');
const { round2 } = require('../services/invoiceCalc');

// Stored (manual) statuses. paid / partially_paid / overdue are calculated
// from payments, so they can never be set directly.
const MANUAL_STATUSES = ['draft', 'sent', 'cancelled'];
const OBJECT_ID_RE = /^[a-f\d]{24}$/i;
const MAX_ITEMS = 100;
const MAX_AMOUNT = 1e9;

function toNumber(value, label, { min = 0, exclusiveMin = false } = {}) {
  if (value === '' || value === null || typeof value === 'boolean') {
    throw new AppError(`${label} must be a number`, 400);
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new AppError(`${label} must be a number`, 400);
  }
  if (number > MAX_AMOUNT) {
    throw new AppError(`${label} is too large`, 400);
  }
  if (exclusiveMin ? number <= min : number < min) {
    throw new AppError(
      exclusiveMin ? `${label} must be greater than ${min}` : `${label} cannot be less than ${min}`,
      400
    );
  }
  return number;
}

function tooManyDecimals(number, places) {
  const factor = 10 ** places;
  return Math.abs(Math.round(number * factor) - number * factor) > 1e-6;
}

function toMoneyField(value, label) {
  return value === '' || value === undefined || value === null ? 0 : toNumber(value, label);
}

function toDate(value, label) {
  const date = typeof value === 'string' ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) {
    throw new AppError(`${label} is not a valid date`, 400);
  }
  return date;
}

function toText(value, label, maxLength = 2000) {
  if (typeof value !== 'string') {
    throw new AppError(`Invalid value for ${label}`, 400);
  }
  const text = value.trim();
  if (text.length > maxLength) {
    throw new AppError(`${label} is too long`, 400);
  }
  return text;
}

function parseItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('Add at least one invoice item', 400);
  }
  if (items.length > MAX_ITEMS) {
    throw new AppError(`An invoice can have at most ${MAX_ITEMS} items`, 400);
  }
  return items.map((item, index) => {
    const row = `Item ${index + 1}`;
    if (!item || typeof item !== 'object') {
      throw new AppError(`${row} is not valid`, 400);
    }
    const description = toText(item.description, `${row} description`, 500);
    if (!description) {
      throw new AppError(`${row} needs a description`, 400);
    }
    const quantity = toNumber(item.quantity, `${row} quantity`, { min: 0, exclusiveMin: true });

    // Priced in US dollars: the taka rate is calculated from dollar price x exchange rate.
    const hasUsd = item.usdAmount !== undefined && item.usdAmount !== null && item.usdAmount !== '';
    if (hasUsd) {
      const usdAmount = toNumber(item.usdAmount, `${row} USD price`, { min: 0, exclusiveMin: true });
      const exchangeRate = toNumber(item.exchangeRate, `${row} exchange rate`, { min: 0, exclusiveMin: true });
      if (tooManyDecimals(usdAmount, 2)) {
        throw new AppError(`${row} USD price can have at most 2 decimal places`, 400);
      }
      if (tooManyDecimals(exchangeRate, 4)) {
        throw new AppError(`${row} exchange rate can have at most 4 decimal places`, 400);
      }
      return { description, quantity, usdAmount, exchangeRate, rate: round2(usdAmount * exchangeRate) };
    }

    return { description, quantity, rate: toNumber(item.rate, `${row} rate`, { min: 0 }) };
  });
}

// partial = false for create (required fields enforced), true for update.
function parseInvoiceInput(body = {}, { partial = false } = {}) {
  const data = {};

  for (const field of ['clientId', 'projectId']) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== 'string' || !OBJECT_ID_RE.test(body[field])) {
      throw new AppError(`${field === 'clientId' ? 'Client' : 'Project'} is not valid`, 400);
    }
    data[field] = body[field];
  }

  if (body.issueDate !== undefined && !(body.issueDate === '' && !partial)) {
    data.issueDate = toDate(body.issueDate, 'Issue date');
  }

  if (body.dueDate !== undefined) {
    data.dueDate = body.dueDate === '' || body.dueDate === null ? null : toDate(body.dueDate, 'Due date');
  }

  if (body.currency !== undefined) {
    if (typeof body.currency !== 'string' || !/^[A-Za-z]{3}$/.test(body.currency.trim())) {
      throw new AppError('Currency must be a 3-letter code such as BDT', 400);
    }
    data.currency = body.currency.trim().toUpperCase();
  }

  if (body.items !== undefined) {
    data.items = parseItems(body.items);
  }

  for (const field of ['discount', 'additionalCharge', 'tax']) {
    if (body[field] !== undefined) {
      data[field] = toMoneyField(body[field], field === 'additionalCharge' ? 'Additional charge' : field[0].toUpperCase() + field.slice(1));
    }
  }

  for (const field of ['notes', 'terms']) {
    if (body[field] !== undefined) {
      data[field] = toText(body[field], field === 'notes' ? 'Notes' : 'Terms');
    }
  }

  if (body.status !== undefined) {
    if (!MANUAL_STATUSES.includes(body.status)) {
      throw new AppError('Status can only be draft, sent or cancelled', 400);
    }
    data.status = body.status;
  }

  if (!partial) {
    if (!data.clientId) throw new AppError('Client is required', 400);
    if (!data.projectId) throw new AppError('Project is required', 400);
    if (!data.items) throw new AppError('Add at least one invoice item', 400);
  }

  return data;
}

function checkInvoiceDates(issueDate, dueDate) {
  if (issueDate && dueDate && dueDate < issueDate) {
    throw new AppError('Due date cannot be before the issue date', 400);
  }
}

module.exports = { parseInvoiceInput, checkInvoiceDates, MANUAL_STATUSES };
