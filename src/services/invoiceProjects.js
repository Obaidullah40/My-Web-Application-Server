// Rules for invoices that cover more than one project. No database code here.
const { AppError } = require('../middleware/errorHandler');

// Every item must belong to one of the invoice's projects.
// An item without a project goes to the first (main) project.
function normalizeItemProjects(items, projectIds) {
  const allowed = new Set(projectIds.map(String));
  return items.map((item) => {
    const projectId = item.projectId ? String(item.projectId) : String(projectIds[0]);
    if (!allowed.has(projectId)) {
      throw new AppError('An item belongs to a project that is not on this invoice', 400);
    }
    return { ...item, projectId };
  });
}

// Old invoices only have projectId. New ones also have projectIds.
function getInvoiceProjectIds(invoice) {
  const ids = invoice.projectIds && invoice.projectIds.length > 0 ? invoice.projectIds : [invoice.projectId];
  return ids.map(String);
}

function sameIds(a, b) {
  const first = new Set(a.map(String));
  const second = new Set(b.map(String));
  return first.size === second.size && [...first].every((id) => second.has(id));
}

module.exports = { normalizeItemProjects, getInvoiceProjectIds, sameIds };
