// Turns raw invoices + payments into what the screens show.
// Paid amount, balance and status are always calculated here from the
// stored payments, so every page (client, project, invoice) agrees.
const { round2, calculatePaymentSummary, deriveInvoiceStatus } = require('./invoiceCalc');

function buildInvoiceViews({ invoices, payments, projectNameById = new Map(), now = new Date() }) {
  const paymentsByInvoice = new Map();
  for (const payment of payments) {
    const key = String(payment.invoiceId);
    if (!paymentsByInvoice.has(key)) paymentsByInvoice.set(key, []);
    paymentsByInvoice.get(key).push(payment);
  }

  return invoices.map((invoice) => {
    // Reversal entries have a negative amount, so the sum is already the net paid.
    const { totalPaid, balanceDue } = calculatePaymentSummary(
      invoice.total,
      paymentsByInvoice.get(String(invoice._id)) || []
    );
    return {
      _id: invoice._id,
      invoiceNumber: invoice.invoiceNumber,
      projectId: invoice.projectId,
      // An invoice can cover several projects: show all their names.
      projectName: (invoice.projectIds && invoice.projectIds.length > 0 ? invoice.projectIds : [invoice.projectId])
        .map((id) => projectNameById.get(String(id)))
        .filter(Boolean)
        .join(', '),
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      currency: invoice.currency,
      total: invoice.total,
      totalPaid,
      balanceDue,
      status: deriveInvoiceStatus({
        status: invoice.status,
        total: invoice.total,
        totalPaid,
        dueDate: invoice.dueDate,
        now,
      }),
    };
  });
}

function buildPaymentViews({ payments, invoices }) {
  const invoiceNumberById = new Map(invoices.map((i) => [String(i._id), i.invoiceNumber]));
  return payments.map((payment) => ({
    _id: payment._id,
    invoiceId: payment.invoiceId,
    invoiceNumber: invoiceNumberById.get(String(payment.invoiceId)) || '',
    amount: payment.amount,
    paymentDate: payment.paymentDate,
    method: payment.method,
    reference: payment.reference,
    reversalOf: payment.reversalOf || null,
    reversedAt: payment.reversedAt || null,
  }));
}

// Drafts and cancelled invoices are not counted as billed money.
// (Assumes one currency for now; multiple currencies come later.)
function buildSummary(invoiceViews) {
  const billable = invoiceViews.filter((i) => i.status !== 'draft' && i.status !== 'cancelled');
  return {
    currency: invoiceViews[0] ? invoiceViews[0].currency : 'BDT',
    totalInvoiced: round2(billable.reduce((sum, i) => sum + i.total, 0)),
    totalPaid: round2(billable.reduce((sum, i) => sum + i.totalPaid, 0)),
    totalOutstanding: round2(billable.reduce((sum, i) => sum + i.balanceDue, 0)),
  };
}

module.exports = { buildInvoiceViews, buildPaymentViews, buildSummary };
