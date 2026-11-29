const Counter = require('../models/Counter');
const { dhakaParts } = require('../utils/dhakaTime');

// Generates numbers like INV-2026-001, INV-2026-002 ...
// The database increments the counter atomically, so two requests
// at the same time can never get the same number.
async function generateInvoiceNumber({ prefix = 'INV', date = new Date() } = {}) {
  // The year in Bangladesh, so an invoice made just after midnight on 1 January gets the new year.
  const { year } = dhakaParts(date);
  const counter = await Counter.findOneAndUpdate(
    { _id: `${prefix}-${year}` },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `${prefix}-${year}-${String(counter.seq).padStart(3, '0')}`;
}

module.exports = { generateInvoiceNumber };
