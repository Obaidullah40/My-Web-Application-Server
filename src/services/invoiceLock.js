// Stops two changes to the same invoice from running at the same time (for example a
// double-clicked "Save payment", or two browser tabs). Without it both requests could read
// the same balance and together record more money than the invoice is worth.
//
// Works on any MongoDB (no replica set or transaction needed): the invoice is "claimed" in
// one atomic step, and the claim expires by itself if the server stops half way.
const Invoice = require('../models/Invoice');
const { AppError } = require('../middleware/errorHandler');

const LOCK_MS = 15 * 1000;

async function withInvoiceLock(invoiceId, work) {
  const now = new Date();
  const claimed = await Invoice.findOneAndUpdate(
    // null also matches older invoices that do not have the field yet
    { _id: invoiceId, $or: [{ paymentLockUntil: null }, { paymentLockUntil: { $lt: now } }] },
    { $set: { paymentLockUntil: new Date(now.getTime() + LOCK_MS) } },
    { new: true, timestamps: false }
  );

  if (!claimed) {
    if (!(await Invoice.exists({ _id: invoiceId }))) throw new AppError('Invoice not found', 404);
    throw new AppError('Another change to this invoice is being saved. Please try again in a moment.', 409);
  }

  try {
    return await work(claimed);
  } finally {
    await Invoice.updateOne({ _id: invoiceId }, { $set: { paymentLockUntil: null } }, { timestamps: false });
  }
}

module.exports = { withInvoiceLock, LOCK_MS };
