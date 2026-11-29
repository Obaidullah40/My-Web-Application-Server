// Checks and cleans invoice data coming from the browser.
// Only the fields listed here are ever read. Money totals (subtotal, total),
// invoiceNumber and anything else sent by the client are ignored on purpose:
// the server calculates totals and generates the number itself.
const { AppError } = require('../middleware/errorHandler');
const { round2 } = require('../services/invoiceCalc');

// Stored (manual) statuses. paid / partially_paid / overdue are calculated
// from payments, so they can never be set directly.
const MANUAL_STATUSES = ['draft', 'sent', 'cancelled'];
const ITEM_TYPES = ['project', 'domain', 'hosting', 'other'];
const OBJECT_ID_RE = /^[a-f\d]{24}$/i;
const MAX_ITEMS = 100;
const MAX_PROJECTS = 20;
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

const isGiven = (value) => value !== undefined && value !== null && value !== '';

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

// One or more projects. The first one is the main project of the invoice.
// "projectId" (a single project) is still accepted.
function parseProjectIds(body) {
  let ids;
  if (body.projectIds !== undefined) {
    if (!Array.isArray(body.projectIds) || body.projectIds.length === 0) {
      throw new AppError('Select at least one project', 400);
    }
    ids = body.projectIds;
  } else if (body.projectId !== undefined) {
    ids = [body.projectId];
  } else {
    return undefined;
  }

  if (ids.length > MAX_PROJECTS) {
    throw new AppError(`An invoice can cover at most ${MAX_PROJECTS} projects`, 400);
  }

  const clean = [];
  for (const id of ids) {
    if (typeof id !== 'string' || !OBJECT_ID_RE.test(id)) {
      throw new AppError('Project is not valid', 400);
    }
    if (!clean.some((existing) => existing.toLowerCase() === id.toLowerCase())) clean.push(id);
  }
  return clean;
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

    let itemType = 'other';
    if (item.itemType !== undefined) {
      if (!ITEM_TYPES.includes(item.itemType)) {
        throw new AppError(`${row} type is not valid`, 400);
      }
      itemType = item.itemType;
    }

    let projectId;
    if (isGiven(item.projectId)) {
      if (typeof item.projectId !== 'string' || !OBJECT_ID_RE.test(item.projectId)) {
        throw new AppError(`${row} project is not valid`, 400);
      }
      projectId = item.projectId;
    }

    const result = { description, itemType, quantity };
    if (projectId) result.projectId = projectId;

    // Optional extra text under the description (for example the project's technologies).
    if (isGiven(item.details)) {
      const details = toText(item.details, `${row} details`, 500);
      if (details) result.details = details;
    }

    // Priced in US dollars: the taka rate is calculated from
    // (dollar price + optional extra charge) x exchange rate.
    if (isGiven(item.usdAmount)) {
      const usdAmount = toNumber(item.usdAmount, `${row} USD price`, { min: 0, exclusiveMin: true });
      const exchangeRate = toNumber(item.exchangeRate, `${row} exchange rate`, { min: 0, exclusiveMin: true });
      if (tooManyDecimals(usdAmount, 2)) {
        throw new AppError(`${row} USD price can have at most 2 decimal places`, 400);
      }
      if (tooManyDecimals(exchangeRate, 4)) {
        throw new AppError(`${row} exchange rate can have at most 4 decimal places`, 400);
      }

      let extraChargeUsd = 0;
      if (isGiven(item.extraChargeUsd)) {
        extraChargeUsd = toNumber(item.extraChargeUsd, `${row} extra charge`, { min: 0 });
        if (tooManyDecimals(extraChargeUsd, 2)) {
          throw new AppError(`${row} extra charge can have at most 2 decimal places`, 400);
        }
      }

      result.usdAmount = usdAmount;
      result.exchangeRate = exchangeRate;
      if (extraChargeUsd > 0) result.extraChargeUsd = extraChargeUsd;
      result.rate = round2((usdAmount + extraChargeUsd) * exchangeRate);
      return result;
    }

    if (isGiven(item.extraChargeUsd)) {
      throw new AppError(`${row} extra charge needs a USD price`, 400);
    }

    result.rate = toNumber(item.rate, `${row} rate`, { min: 0 });
    return result;
  });
}

// partial = false for create (required fields enforced), true for update.
function parseInvoiceInput(body = {}, { partial = false } = {}) {
  const data = {};

  if (body.clientId !== undefined) {
    if (typeof body.clientId !== 'string' || !OBJECT_ID_RE.test(body.clientId)) {
      throw new AppError('Client is not valid', 400);
    }
    data.clientId = body.clientId;
  }

  const projectIds = parseProjectIds(body);
  if (projectIds) {
    data.projectIds = projectIds;
    data.projectId = projectIds[0]; // the main project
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
      data[field] = toMoneyField(
        body[field],
        field === 'additionalCharge' ? 'Additional charge' : field[0].toUpperCase() + field.slice(1)
      );
    }
  }

  // Discount in percent. It applies to the project price only.
  if (body.discountPercent !== undefined) {
    const percent = isGiven(body.discountPercent) ? toNumber(body.discountPercent, 'Discount percentage') : 0;
    if (percent > 100) {
      throw new AppError('Discount percentage cannot be more than 100', 400);
    }
    if (tooManyDecimals(percent, 2)) {
      throw new AppError('Discount percentage can have at most 2 decimal places', 400);
    }
    data.discountPercent = percent;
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
    if (!data.projectIds) throw new AppError('Project is required', 400);
    if (!data.items) throw new AppError('Add at least one invoice item', 400);
  }

  return data;
}

function checkInvoiceDates(issueDate, dueDate) {
  if (issueDate && dueDate && dueDate < issueDate) {
    throw new AppError('Due date cannot be before the issue date', 400);
  }
}

module.exports = { parseInvoiceInput, checkInvoiceDates, MANUAL_STATUSES, ITEM_TYPES };
