const Counter = require('../models/Counter');
const Invoice = require('../models/Invoice');
const { AppError } = require('../middleware/errorHandler');
const { dhakaParts } = require('../utils/dhakaTime');

// Invoice numbers are "<prefix><number>", for example INV-2026-001.
// The prefix comes from Settings. "{YYYY}" in the prefix is replaced by the year
// of the invoice date in Bangladesh time, so "INV-{YYYY}-" starts again at 001 every new year.
//
// Every resolved prefix has its own counter (e.g. _id "invoice:INV-2026-").
// The database increments it atomically, so two requests at the same time can
// never get the same number.

const DEFAULT_PREFIX = 'INV-{YYYY}-';
const NUMBER_DIGITS = 3; // 1 -> "001". Bigger numbers simply get longer.
// Skip at most this many numbers that are already taken (e.g. after "next number" was set lower).
const MAX_SKIPS = 1000;

// ---------- Pure helpers (no database, tested in scripts/testInvoiceNumber.js) ----------

function resolvePrefix(template, date = new Date()) {
  const prefix = template || DEFAULT_PREFIX;
  return prefix.replace(/\{YYYY\}/g, String(dhakaParts(date).year));
}

function formatInvoiceNumber(resolvedPrefix, seq) {
  return `${resolvedPrefix}${String(seq).padStart(NUMBER_DIGITS, '0')}`;
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// "INV-2026-012" with prefix "INV-2026-" -> 12. Anything else -> 0.
function sequenceOf(invoiceNumber, resolvedPrefix) {
  const match = new RegExp(`^${escapeRegex(resolvedPrefix)}(\\d+)$`).exec(String(invoiceNumber));
  return match ? Number(match[1]) : 0;
}

const counterId = (resolvedPrefix) => `invoice:${resolvedPrefix}`;

// ---------- Database helpers ----------

// The highest number already used with this prefix (0 if none).
async function highestUsed(resolvedPrefix) {
  const rows = await Invoice.find({ invoiceNumber: new RegExp(`^${escapeRegex(resolvedPrefix)}\\d+$`) })
    .select('invoiceNumber')
    .lean();
  return rows.reduce((max, row) => Math.max(max, sequenceOf(row.invoiceNumber, resolvedPrefix)), 0);
}

// A new prefix starts after the highest invoice that already uses it, so switching
// back to an old prefix (or the first run after this update) never repeats a number.
async function ensureCounter(resolvedPrefix) {
  const _id = counterId(resolvedPrefix);
  if (await Counter.exists({ _id })) return;
  const seq = await highestUsed(resolvedPrefix);
  try {
    await Counter.updateOne({ _id }, { $setOnInsert: { seq } }, { upsert: true });
  } catch (err) {
    // Another request created it at the same moment: that is fine.
    if (err.code !== 11000) throw err;
  }
}

// The number the next invoice with this prefix will get (without using it up).
async function peekNextSequence(resolvedPrefix) {
  await ensureCounter(resolvedPrefix);
  const counter = await Counter.findById(counterId(resolvedPrefix)).lean();
  return (counter ? counter.seq : 0) + 1;
}

// Admin sets "next number". Refuses a number that is already on an invoice.
async function setNextSequence(resolvedPrefix, next) {
  const number = formatInvoiceNumber(resolvedPrefix, next);
  if (await Invoice.exists({ invoiceNumber: number })) {
    throw new AppError(`Invoice ${number} already exists. Choose a higher next number.`, 409);
  }
  await Counter.updateOne({ _id: counterId(resolvedPrefix) }, { $set: { seq: next - 1 } }, { upsert: true });
}

async function generateInvoiceNumber({ prefix = DEFAULT_PREFIX, date = new Date() } = {}) {
  const resolved = resolvePrefix(prefix, date);
  await ensureCounter(resolved);

  for (let i = 0; i < MAX_SKIPS; i += 1) {
    const counter = await Counter.findOneAndUpdate(
      { _id: counterId(resolved) },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    const number = formatInvoiceNumber(resolved, counter.seq);
    if (!(await Invoice.exists({ invoiceNumber: number }))) return number;
  }
  throw new Error('Could not find a free invoice number. Check the invoice number settings.');
}

module.exports = {
  DEFAULT_PREFIX,
  resolvePrefix,
  formatInvoiceNumber,
  sequenceOf,
  peekNextSequence,
  setNextSequence,
  generateInvoiceNumber,
};
