// How much of an invoice belongs to each project, when one invoice covers several.
// Items belong to a project. A discount is split by the project prices, and
// extra charges or tax are split by the item amounts, so the shares of all
// projects always add up to the whole invoice.
const { round2 } = require('./invoiceCalc');

const sumAmounts = (items) => items.reduce((sum, item) => sum + Number(item.amount || 0), 0);

// Returns a number from 0 to 1: the part of the invoice total that belongs to this project.
function projectShare(invoice, projectId) {
  const target = String(projectId);
  const ids =
    invoice.projectIds && invoice.projectIds.length > 0 ? invoice.projectIds.map(String) : [String(invoice.projectId)];

  if (!ids.includes(target)) return 0;
  if (ids.length === 1) return 1;

  const items = invoice.items || [];
  const owner = (item) => (item.projectId ? String(item.projectId) : ids[0]);
  const own = items.filter((item) => owner(item) === target);

  const subtotal = sumAmounts(items);
  if (subtotal <= 0 || !(invoice.total > 0)) return 1 / ids.length;

  const ownItems = sumAmounts(own);
  const projectItemsAll = sumAmounts(items.filter((item) => item.itemType === 'project'));
  const projectItemsOwn = sumAmounts(own.filter((item) => item.itemType === 'project'));

  // A discount belongs to the project prices. Without project items, split it by all items.
  const discount = invoice.discount || 0;
  const ownDiscount =
    projectItemsAll > 0 ? (discount * projectItemsOwn) / projectItemsAll : (discount * ownItems) / subtotal;
  const ownCharges = (((invoice.additionalCharge || 0) + (invoice.tax || 0)) * ownItems) / subtotal;

  const share = (ownItems - ownDiscount + ownCharges) / invoice.total;
  return Math.min(Math.max(share, 0), 1);
}

// views: invoice views (from buildInvoiceViews) in the same order as rawInvoices.
// Adds this project's own part of each invoice and a summary for the project.
function buildProjectSummary({ rawInvoices, views, projectId }) {
  const invoices = views.map((view, index) => {
    const share = projectShare(rawInvoices[index], projectId);
    return {
      ...view,
      projectAmount: round2(view.total * share),
      projectPaid: round2(view.totalPaid * share),
      projectOutstanding: round2(view.balanceDue * share),
    };
  });

  const billable = invoices.filter((i) => i.status !== 'draft' && i.status !== 'cancelled');
  const summary = {
    currency: invoices[0] ? invoices[0].currency : 'BDT',
    totalInvoiced: round2(billable.reduce((sum, i) => sum + i.projectAmount, 0)),
    totalPaid: round2(billable.reduce((sum, i) => sum + i.projectPaid, 0)),
    totalOutstanding: round2(billable.reduce((sum, i) => sum + i.projectOutstanding, 0)),
  };

  return { invoices, summary };
}

module.exports = { projectShare, buildProjectSummary };
