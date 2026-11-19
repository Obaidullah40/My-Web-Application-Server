// Pure money logic — no database access. All invoice/payment math lives here
// so it can be tested on its own and reused everywhere.

// Round to 2 decimal places (avoids 0.1 + 0.2 style floating point errors)
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function calculateInvoiceTotals({ items = [], discount = 0, additionalCharge = 0, tax = 0 }) {
  const lineItems = items.map((item) => {
    const quantity = Number(item.quantity);
    const usdAmount = item.usdAmount ? Number(item.usdAmount) : 0;
    const exchangeRate = item.exchangeRate ? Number(item.exchangeRate) : 0;
    const inUsd = usdAmount > 0 && exchangeRate > 0;

    // Items priced in dollars: the taka rate is always calculated here.
    const rate = inUsd ? round2(usdAmount * exchangeRate) : Number(item.rate);

    const line = {
      description: item.description,
      quantity,
      rate,
      amount: round2(quantity * rate),
    };
    if (inUsd) {
      line.usdAmount = usdAmount;
      line.exchangeRate = exchangeRate;
    }
    return line;
  });

  const subtotal = round2(lineItems.reduce((sum, item) => sum + item.amount, 0));
  const discountValue = round2(discount || 0);
  const additionalValue = round2(additionalCharge || 0);
  const taxValue = round2(tax || 0);
  const total = round2(subtotal - discountValue + additionalValue + taxValue);

  if (total < 0) {
    throw new Error('Discount cannot be greater than the invoice amount');
  }

  return {
    items: lineItems,
    subtotal,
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

  if (totalPaid >= total) return 'paid';

  if (dueDate) {
    const endOfDueDay = new Date(dueDate);
    endOfDueDay.setHours(23, 59, 59, 999);
    if (endOfDueDay < now) return 'overdue';
  }

  if (totalPaid > 0) return 'partially_paid';

  return status === 'sent' ? 'sent' : 'unpaid';
}

module.exports = { round2, calculateInvoiceTotals, calculatePaymentSummary, deriveInvoiceStatus };
