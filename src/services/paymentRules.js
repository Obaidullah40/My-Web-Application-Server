// Payment business rules, kept free of database code so they can be tested alone.
const { AppError } = require('../middleware/errorHandler');
const { round2, calculatePaymentSummary } = require('./invoiceCalc');
const { dhakaToday } = require('../utils/dhakaTime');

// A payment can only be added to an invoice that was sent, and never above the balance.
function assertCanAddPayment({ invoiceStatus, total, payments, amount }) {
  if (invoiceStatus === 'draft') {
    throw new AppError('Mark the invoice as sent before adding payments', 409);
  }
  if (invoiceStatus === 'cancelled') {
    throw new AppError('Payments cannot be added to a cancelled invoice', 409);
  }
  const { balanceDue } = calculatePaymentSummary(total, payments);
  if (round2(amount) > balanceDue) {
    throw new AppError(`Payment (${amount}) is more than the balance due (${balanceDue})`, 409);
  }
}

// payment: a normal payment | reversed: it was cancelled | reversal: the cancelling entry
function getPaymentType(payment) {
  if (payment.reversalOf) return 'reversal';
  if (payment.reversedAt) return 'reversed';
  return 'payment';
}

// The extra record that cancels a payment out (same size, negative sign).
function buildReversalData(original, { note = '', now = new Date() } = {}) {
  return {
    invoiceId: original.invoiceId,
    clientId: original.clientId,
    projectId: original.projectId,
    amount: -original.amount,
    // Today's date in Bangladesh, stored like a typed date, so it lands in the right day and month.
    paymentDate: dhakaToday(now),
    method: original.method,
    reference: original.reference,
    note: note || 'Payment reversed',
    reversalOf: original._id,
  };
}

module.exports = { assertCanAddPayment, getPaymentType, buildReversalData };
