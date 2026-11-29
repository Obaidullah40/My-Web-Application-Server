const { endOfDhakaDay } = require('../utils/dhakaTime');

// Pure money logic — no database access. All invoice/payment math lives here
// so it can be tested on its own and reused everywhere.

// Round to 2 decimal places (avoids 0.1 + 0.2 style floating point errors)
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function calculateInvoiceTotals({ items = [], discount = 0, discountPercent = 0, additionalCharge = 0, tax = 0 }) {
  const lineItems = items.map((item) => {
    const quantity = Number(item.quantity);
    const usdAmount = item.usdAmount ? Number(item.usdAmount) : 0;
    const exchangeRate = item.exchangeRate ? Number(item.exchangeRate) : 0;
    const extraChargeUsd = item.extraChargeUsd ? Number(item.extraChargeUsd) : 0;
    const inUsd = usdAmount > 0 && exchangeRate > 0;

    // Items priced in dollars: the taka rate is always calculated here.
    // (dollar price + optional extra charge such as a domain charge) x exchange rate
    const rate = inUsd ? round2((usdAmount + extraChargeUsd) * exchangeRate) : Number(item.rate);

    const line = {
      description: item.description,
      itemType: item.itemType || 'other',
      quantity,
      rate,
      amount: round2(quantity * rate),
    };
    if (item.projectId) line.projectId = item.projectId;
    if (item.details) line.details = String(item.details);
    if (inUsd) {
      line.usdAmount = usdAmount;
      line.exchangeRate = exchangeRate;
      if (extraChargeUsd > 0) line.extraChargeUsd = extraChargeUsd;
    }
    return line;
  });

  const subtotal = round2(lineItems.reduce((sum, item) => sum + item.amount, 0));
  const projectSubtotal = round2(
    lineItems.filter((item) => item.itemType === 'project').reduce((sum, item) => sum + item.amount, 0)
  );

  // A percentage discount applies to the project price only (not domain, hosting or other items).
  const percent = Number(discountPercent) || 0;
  if (percent < 0 || percent > 100) {
    throw new Error('Discount percentage must be between 0 and 100');
  }
  let discountValue;
  if (percent > 0) {
    if (projectSubtotal <= 0) {
      throw new Error('A percentage discount applies to the project price. Add a project item first');
    }
    discountValue = round2((projectSubtotal * percent) / 100);
  } else {
    discountValue = round2(discount || 0);
  }

  const additionalValue = round2(additionalCharge || 0);
  const taxValue = round2(tax || 0);
  const total = round2(subtotal - discountValue + additionalValue + taxValue);

  if (total < 0) {
    throw new Error('Discount cannot be greater than the invoice amount');
  }

  return {
    items: lineItems,
    subtotal,
    projectSubtotal,
    discountPercent: percent,
    discount: discountValue,
    additionalCharge: additionalValue,
    tax: taxValue,
    total,
  };
}

// Total paid always comes from the stored payment transactions.
function calculatePaymentSummary(total, payments = []) {
  const totalPaid = round2(payments.reduce((sum, p) => sum + Number(p.amount), 0));
  const balanceDue = round2(Math.max(total - totalPaid, 0));
  return { totalPaid, balanceDue };
}

// Draft and cancelled are manual states and are never overridden.
// Everything else follows the rules from the spec.
function deriveInvoiceStatus({ status, total, totalPaid, dueDate, now = new Date() }) {
  if (status === 'draft' || status === 'cancelled') return status;

  // A total of 0 is never "paid" on its own (nothing was received). New invoices cannot
  // have a 0 total any more, but older saved ones may.
  if (total > 0 && totalPaid >= total) return 'paid';

  // Overdue once the due day has ended in Bangladesh time (not the server's time zone).
  if (dueDate && endOfDhakaDay(dueDate) < now) return 'overdue';

  if (totalPaid > 0) return 'partially_paid';

  return status === 'sent' ? 'sent' : 'unpaid';
}

module.exports = { round2, calculateInvoiceTotals, calculatePaymentSummary, deriveInvoiceStatus };
