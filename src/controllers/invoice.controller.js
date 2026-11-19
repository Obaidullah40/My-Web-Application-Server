const Invoice = require('../models/Invoice');
const Client = require('../models/Client');
const Project = require('../models/Project');
const Payment = require('../models/Payment');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { parseInvoiceInput, checkInvoiceDates } = require('../validators/invoiceInput');
const { calculateInvoiceTotals, calculatePaymentSummary } = require('../services/invoiceCalc');
const { generateInvoiceNumber } = require('../services/invoiceNumber');
const { buildInvoiceViews, buildPaymentViews } = require('../services/invoiceReport');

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

const plainItems = (items) =>
  items.map((i) => ({
    description: i.description,
    quantity: i.quantity,
    rate: i.rate,
    usdAmount: i.usdAmount,
    exchangeRate: i.exchangeRate,
  }));

// The project must exist and belong to the chosen client.
async function ensureClientAndProject(clientId, projectId) {
  const [client, project] = await Promise.all([
    Client.exists({ _id: clientId }),
    Project.findById(projectId).select('clientId'),
  ]);
  if (!client) throw new AppError('Client not found', 404);
  if (!project) throw new AppError('Project not found', 404);
  if (String(project.clientId) !== String(clientId)) {
    throw new AppError('This project does not belong to the selected client', 400);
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
    filter.projectId = req.query.projectId;
  }
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    filter.invoiceNumber = new RegExp(escapeRegex(req.query.search.trim()), 'i');
  }

  const rawInvoices = await Invoice.find(filter).sort({ issueDate: -1, createdAt: -1 }).lean();

  const invoiceIds = rawInvoices.map((i) => i._id);
  const clientIds = [...new Set(rawInvoices.map((i) => String(i.clientId)))];
  const projectIds = [...new Set(rawInvoices.map((i) => String(i.projectId)))];

  const [payments, clients, projects] = await Promise.all([
    Payment.find({ invoiceId: { $in: invoiceIds } }).select('invoiceId amount').lean(),
    Client.find({ _id: { $in: clientIds } }).select('name').lean(),
    Project.find({ _id: { $in: projectIds } }).select('name').lean(),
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

  const [rawPayments, client, project] = await Promise.all([
    Payment.find({ invoiceId: invoice._id }).sort({ paymentDate: 1 }).lean(),
    Client.findById(invoice.clientId).select('name company email phone address').lean(),
    Project.findById(invoice.projectId).select('name').lean(),
  ]);

  const [view] = buildInvoiceViews({ invoices: [invoice], payments: rawPayments });
  const payments = buildPaymentViews({ payments: rawPayments, invoices: [invoice] });

  res.json({
    success: true,
    invoice,
    client,
    project,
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
  await ensureClientAndProject(data.clientId, data.projectId);

  // Check the amounts first so a bad request never uses up an invoice number.
  safeTotals(data);

  const invoiceNumber = await generateInvoiceNumber({ date: data.issueDate || new Date() });
  const invoice = await Invoice.create({ ...data, invoiceNumber });

  res.status(201).json({ success: true, invoice });
});

// PUT /api/invoices/:id
const updateInvoice = asyncHandler(async (req, res) => {
  const data = parseInvoiceInput(req.body, { partial: true });

  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new AppError('Invoice not found', 404);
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

  const clientChanged = data.clientId && String(invoice.clientId) !== data.clientId;
  const projectChanged = data.projectId && String(invoice.projectId) !== data.projectId;
  if (clientChanged || projectChanged) {
    if (hasPayments) {
      throw new AppError('An invoice with payments cannot be moved to another client or project', 409);
    }
    await ensureClientAndProject(data.clientId || invoice.clientId, data.projectId || invoice.projectId);
  }

  invoice.set(data);
  checkInvoiceDates(invoice.issueDate, invoice.dueDate);

  // Never let the total drop below what has already been paid.
  const totals = safeTotals({
    items: plainItems(invoice.items),
    discount: invoice.discount,
    additionalCharge: invoice.additionalCharge,
    tax: invoice.tax,
  });
  const { totalPaid } = calculatePaymentSummary(totals.total, payments);
  if (totals.total < totalPaid) {
    throw new AppError(
      `The total (${totals.total}) cannot be lower than the amount already paid (${totalPaid})`,
      409
    );
  }

  await invoice.save();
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
