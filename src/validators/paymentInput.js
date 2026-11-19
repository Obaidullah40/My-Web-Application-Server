// Checks and cleans payment data coming from the browser.
// clientId, projectId and the sign of the amount are never read from the
// browser: the server takes them from the invoice.
const { AppError } = require('../middleware/errorHandler');

const METHODS = ['cash', 'bank_transfer', 'mobile_banking', 'other'];
const OBJECT_ID_RE = /^[a-f\d]{24}$/i;
const MAX_AMOUNT = 1e9;

function toAmount(value) {
  if (value === '' || value === null || typeof value === 'boolean') {
    throw new AppError('Amount must be a number', 400);
  }
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    throw new AppError('Amount must be a number', 400);
  }
  if (amount <= 0) {
    throw new AppError('Amount must be greater than 0', 400);
  }
  if (amount > MAX_AMOUNT) {
    throw new AppError('Amount is too large', 400);
  }
  if (Math.abs(Math.round(amount * 100) - amount * 100) > 1e-6) {
    throw new AppError('Amount can have at most 2 decimal places', 400);
  }
  return amount;
}

function toDate(value) {
  const date = typeof value === 'string' ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) {
    throw new AppError('Payment date is not a valid date', 400);
  }
  return date;
}

function toText(value, label, maxLength) {
  if (typeof value !== 'string') {
    throw new AppError(`Invalid value for ${label}`, 400);
  }
  const text = value.trim();
  if (text.length > maxLength) {
    throw new AppError(`${label} is too long`, 400);
  }
  return text;
}

// mode 'create': invoiceId, amount, paymentDate and method are required.
// mode 'update': only date, method, reference and note can change.
// The amount of a saved payment can never be edited. To fix a wrong amount,
// reverse the payment and add a new one, so the history stays complete.
function parsePaymentInput(body = {}, { mode = 'create' } = {}) {
  const data = {};

  if (mode === 'create') {
    if (typeof body.invoiceId !== 'string' || !OBJECT_ID_RE.test(body.invoiceId)) {
      throw new AppError('Invoice is required', 400);
    }
    data.invoiceId = body.invoiceId;
    data.amount = toAmount(body.amount);
  }

  if (body.paymentDate !== undefined) {
    data.paymentDate = toDate(body.paymentDate);
  } else if (mode === 'create') {
    throw new AppError('Payment date is required', 400);
  }

  if (body.method !== undefined) {
    if (!METHODS.includes(body.method)) {
      throw new AppError('Payment method is not valid', 400);
    }
    data.method = body.method;
  } else if (mode === 'create') {
    throw new AppError('Payment method is required', 400);
  }

  if (body.reference !== undefined) data.reference = toText(body.reference, 'Reference', 200);
  if (body.note !== undefined) data.note = toText(body.note, 'Note', 1000);

  return data;
}

function parseReverseInput(body = {}) {
  return { note: body.note === undefined ? '' : toText(body.note, 'Note', 1000) };
}

module.exports = { parsePaymentInput, parseReverseInput, METHODS };
