const Invoice = require('../models/Invoice');
const Client = require('../models/Client');
const Project = require('../models/Project');
const Payment = require('../models/Payment');
const Settings = require('../models/Settings');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { parseInvoiceInput, checkInvoiceDates } = require('../validators/invoiceInput');
const { calculateInvoiceTotals, calculatePaymentSummary } = require('../services/invoiceCalc');
const { generateInvoiceNumber } = require('../services/invoiceNumber');
const { buildInvoiceViews, buildPaymentViews } = require('../services/invoiceReport');
const { normalizeItemProjects, getInvoiceProjectIds, sameIds } = require('../services/invoiceProjects');
const { withInvoiceLock } = require('../services/invoiceLock');

const ALL_STATUSES = ['draft', 'sent', 'unpaid', 'partially_paid', 'paid', 'overdue', 'cancelled'];
const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The calculation helper throws a plain Error for bad money values
// (for example a discount bigger than the invoice). Turn it into a 400.
function safeTotals(values) {
  try {
    return calculateInvoiceTotals(values);
  } catch (err) {
    throw new AppError(err.message, 400);
  }
}

// An invoice for 0 would show as "paid" with nothing received, so it is not allowed.
function assertPositiveTotal(total) {
  if (!(total > 0)) {
    throw new AppError('The invoice total must be more than 0', 400);
  }
}

const plainItems = (items) =>
  items.map((i) => ({
    description: i.description,
    details: i.details,
    itemType: i.itemType,
    projectId: i.projectId,
    quantity: i.quantity,
    rate: i.rate,
    usdAmount: i.usdAmount,
    exchangeRate: i.exchangeRate,
    extraChargeUsd: i.extraChargeUsd,
  }));

// The client must exist, and every project must exist and belong to that client.
async function ensureClientAndProjects(clientId, projectIds) {
  const [client, projects] = await Promise.all([
    Client.exists({ _id: clientId }),
    Project.find({ _id: { $in: projectIds } })
      .select('clientId')
      .lean(),
  ]);
  if (!client) throw new AppError('Client not found', 404);
  if (projects.length !== projectIds.length) throw new AppError('Project not found', 404);
  if (projects.some((p) => String(p.clientId) !== String(clientId))) {
    throw new AppError('A selected project does not belong to the selected client', 400);
  }
}

// What the admin is allowed to do with an invoice right now.
// paymentCount = every payment record ever added (reversed ones included).
// netPaid = money actually received after reversals.
function getPermissions(invoice, paymentCount, netPaid) {
  const cancelled = invoice.status === 'cancelled';
  return {
    canEdit: !cancelled,
    canMarkSent: invoice.status === 'draft',
    canCancel: !cancelled && netPaid === 0,
    canDelete: invoice.status === 'draft' && paymentCount === 0,
  };
}

// GET /api/invoices?search=&status=&clientId=&projectId=&page=&limit=
// Status can be a calculated one (paid, overdue ...), so the status filter and
// paging are done after the amounts are calculated. Fine for one person's data.
const listInvoices = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

  const filter = {};
  if (typeof req.query.clientId === 'string' && OBJECT_ID_RE.test(req.query.clientId)) {
    filter.clientId = req.query.clientId;
  }
  if (typeof req.query.projectId === 'string' && OBJECT_ID_RE.test(req.query.projectId)) {
    // an invoice can cover several projects
    filter.$or = [{ projectId: req.query.projectId }, { projectIds: req.query.projectId }];
  }
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    filter.invoiceNumber = new RegExp(escapeRegex(req.query.search.trim()), 'i');
  }

  const rawInvoices = await Invoice.find(filter).sort({ issueDate: -1, createdAt: -1 }).lean();

  const invoiceIds = rawInvoices.map((i) => i._id);
  const clientIds = [...new Set(rawInvoices.map((i) => String(i.clientId)))];
  const projectIds = [...new Set(rawInvoices.flatMap(getInvoiceProjectIds))];

  const [payments, clients, projects] = await Promise.all([
    Payment.find({ invoiceId: { $in: invoiceIds } })
      .select('invoiceId amount')
      .lean(),
    Client.find({ _id: { $in: clientIds } })
      .select('name')
      .lean(),
    Project.find({ _id: { $in: projectIds } })
      .select('name')
      .lean(),
  ]);

  const clientNameById = new Map(clients.map((c) => [String(c._id), c.name]));
  const projectNameById = new Map(projects.map((p) => [String(p._id), p.name]));

  let rows = buildInvoiceViews({ invoices: rawInvoices, payments, projectNameById }).map((view, index) => ({
    ...view,
    clientId: rawInvoices[index].clientId,
    clientName: clientNameById.get(String(rawInvoices[index].clientId)) || '',
  }));

  if (typeof req.query.status === 'string' && ALL_STATUSES.includes(req.query.status)) {
    rows = rows.filter((row) => row.status === req.query.status);
  }

  const total = rows.length;
  res.json({
    success: true,
    data: rows.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

// GET /api/invoices/:id
const getInvoice = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id).lean();
  if (!invoice) throw new AppError('Invoice not found', 404);

  const projectIds = getInvoiceProjectIds(invoice);

  const [rawPayments, client, projectDocs] = await Promise.all([
    Payment.find({ invoiceId: invoice._id }).sort({ paymentDate: 1 }).lean(),
    Client.findById(invoice.clientId).select('name company email phone address').lean(),
    Project.find({ _id: { $in: projectIds } })
      .select('name')
      .lean(),
  ]);

  // keep the order of the invoice (main project first)
  const projects = projectIds
    .map((id) => projectDocs.find((p) => String(p._id) === id))
    .filter(Boolean)
    .map((p) => ({ _id: p._id, name: p.name }));

  const [view] = buildInvoiceViews({ invoices: [invoice], payments: rawPayments });
  const payments = buildPaymentViews({ payments: rawPayments, invoices: [invoice] });

  res.json({
    success: true,
    invoice: { ...invoice, projectIds },
    client,
    project: projects[0] || null,
    projects,
    payments,
    totalPaid: view.totalPaid,
    balanceDue: view.balanceDue,
    status: view.status,
    permissions: getPermissions(invoice, rawPayments.length, view.totalPaid),
  });
});

// POST /api/invoices
const createInvoice = asyncHandler(async (req, res) => {
  const data = parseInvoiceInput(req.body, { partial: false });
  checkInvoiceDates(data.issueDate, data.dueDate);
  await ensureClientAndProjects(data.clientId, data.projectIds);

  // Every item belongs to one of the invoice's projects.
  data.items = normalizeItemProjects(data.items, data.projectIds);

  // Check the amounts first so a bad request never uses up an invoice number.
  assertPositiveTotal(safeTotals(data).total);

  // Number prefix and default currency come from Settings.
  const settings = await Settings.findOne({ key: 'main' }).select('invoicePrefix defaultCurrency').lean();
  if (!data.currency && settings && settings.defaultCurrency) data.currency = settings.defaultCurrency;

  const invoiceNumber = await generateInvoiceNumber({
    prefix: settings && settings.invoicePrefix,
    date: data.issueDate || new Date(),
  });
  const invoice = await Invoice.create({ ...data, invoiceNumber });

  res.status(201).json({ success: true, invoice });
});

// PUT /api/invoices/:id
const updateInvoice = asyncHandler(async (req, res) => {
  const data = parseInvoiceInput(req.body, { partial: true });

  // One change per invoice at a time, so a payment saved at the same moment cannot slip
  // past the "total is not lower than the amount paid" check below.
  const invoice = await withInvoiceLock(req.params.id, async (invoice) => {
    if (invoice.status === 'cancelled') {
      throw new AppError('A cancelled invoice cannot be changed', 409);
    }

    const payments = await Payment.find({ invoiceId: invoice._id }).select('amount').lean();
    const hasPayments = payments.length > 0;

    if (hasPayments && data.status === 'draft') {
      throw new AppError('An invoice with payments cannot go back to draft', 409);
    }
    const { totalPaid: currentPaid } = calculatePaymentSummary(invoice.total, payments);
    if (data.status === 'cancelled' && currentPaid > 0) {
      throw new AppError('An invoice with money received cannot be cancelled. Reverse the payments first.', 409);
    }

    const currentProjectIds = getInvoiceProjectIds(invoice);
    const nextProjectIds = data.projectIds || currentProjectIds;
    const clientChanged = data.clientId && String(invoice.clientId) !== data.clientId;
    const projectsChanged = !sameIds(nextProjectIds, currentProjectIds);

    if (clientChanged || projectsChanged) {
      if (hasPayments) {
        throw new AppError('An invoice with payments cannot be moved to another client or project', 409);
      }
      await ensureClientAndProjects(data.clientId || invoice.clientId, nextProjectIds);
    }

    // Keep the project list and the item-to-project links consistent.
    // (This also upgrades older single-project invoices.)
    data.projectIds = nextProjectIds;
    data.projectId = nextProjectIds[0];
    data.items = normalizeItemProjects(data.items || plainItems(invoice.items), nextProjectIds);

    invoice.set(data);
    checkInvoiceDates(invoice.issueDate, invoice.dueDate);

    // Never let the total drop below what has already been paid.
    const totals = safeTotals({
      items: plainItems(invoice.items),
      discount: invoice.discount,
      discountPercent: invoice.discountPercent,
      additionalCharge: invoice.additionalCharge,
      tax: invoice.tax,
    });
    const { totalPaid } = calculatePaymentSummary(totals.total, payments);
    assertPositiveTotal(totals.total);
    if (totals.total < totalPaid) {
      throw new AppError(
        `The total (${totals.total}) cannot be lower than the amount already paid (${totalPaid})`,
        409
      );
    }

    await invoice.save();
    return invoice;
  });
  res.json({ success: true, invoice });
});

// DELETE /api/invoices/:id — only drafts that have no payments
const deleteInvoice = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new AppError('Invoice not found', 404);

  const paymentCount = await Payment.countDocuments({ invoiceId: invoice._id });
  if (invoice.status !== 'draft' || paymentCount > 0) {
    throw new AppError('Only a draft invoice without payments can be deleted. Cancel it instead.', 409);
  }

  await invoice.deleteOne();
  res.json({ success: true, message: 'Invoice deleted' });
});

module.exports = { listInvoices, getInvoice, createInvoice, updateInvoice, deleteInvoice };
