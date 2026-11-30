const Client = require('../models/Client');
const Project = require('../models/Project');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { buildReports } = require('../services/reports');
const { DHAKA_OFFSET_MS } = require('../utils/dhakaTime');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_YEARS = 20;

// "2026-01-31" -> the start (or end, 23:59:59.999) of that day in Bangladesh time.
function parseDay(value, label, endOfDay = false) {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string' || !DATE_RE.test(value)) {
    throw new AppError(`${label} must be a date like 2026-01-31`, 400);
  }
  const utc = new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);
  if (Number.isNaN(utc.getTime()) || utc.toISOString().slice(0, 10) !== value) {
    throw new AppError(`${label} is not a valid date`, 400);
  }
  return new Date(utc.getTime() - DHAKA_OFFSET_MS);
}

// GET /api/reports?from=2026-01-01&to=2026-12-31  (both optional)
// Loads everything and lets the reports service do the maths, like the dashboard.
// Fine for one person's business; it can be optimised later if the data grows large.
const getReports = asyncHandler(async (req, res) => {
  const from = parseDay(req.query.from, 'From date');
  const to = parseDay(req.query.to, 'To date', true);
  if (from && to && from > to) throw new AppError('From date must be before To date', 400);
  if (from && to && to.getUTCFullYear() - from.getUTCFullYear() > MAX_YEARS) {
    throw new AppError(`The period can be at most ${MAX_YEARS} years`, 400);
  }

  const [clients, projects, invoices, payments] = await Promise.all([
    Client.find().select('name').lean(),
    Project.find().select('name clientId').lean(),
    Invoice.find().lean(),
    Payment.find().select('invoiceId clientId projectId amount paymentDate').lean(),
  ]);

  res.json({ success: true, report: buildReports({ clients, projects, invoices, payments, from, to }) });
});

module.exports = { getReports };
