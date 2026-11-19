const Counter = require('../models/Counter');

// Generates numbers like INV-2026-001, INV-2026-002 ...
// The database increments the counter atomically, so two requests
// at the same time can never get the same number.
async function generateInvoiceNumber({ prefix = 'INV', date = new Date() } = {}) {
  const year = date.getFullYear();
  const counter = await Counter.findOneAndUpdate(
    { _id: `${prefix}-${year}` },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `${prefix}-${year}-${String(counter.seq).padStart(3, '0')}`;
}

module.exports = { generateInvoiceNumber };
