const Payment = require('../models/Payment');
const Invoice = require('../models/Invoice');
const Client = require('../models/Client');
const Project = require('../models/Project');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { round2 } = require('../services/invoiceCalc');
const { parsePaymentInput, parseReverseInput, METHODS } = require('../validators/paymentInput');
const { assertCanAddPayment, getPaymentType, buildReversalData } = require('../services/paymentRules');
const { withInvoiceLock } = require('../services/invoiceLock');

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

// Adds invoice number, client and project names to payment records for the screens.
async function buildRows(payments) {
  const unique = (values) => [...new Set(values.map(String))];
  const projectIdsOf = (invoice) =>
    invoice.projectIds && invoice.projectIds.length > 0 ? invoice.projectIds : [invoice.projectId];

  const [invoices, clients] = await Promise.all([
    Invoice.find({ _id: { $in: unique(payments.map((p) => p.invoiceId)) } })
      .select('invoiceNumber currency projectId projectIds')
      .lean(),
    Client.find({ _id: { $in: unique(payments.map((p) => p.clientId)) } })
      .select('name')
      .lean(),
  ]);

  const projects = await Project.find({
    _id: { $in: unique([...payments.map((p) => p.projectId), ...invoices.flatMap(projectIdsOf)]) },
  })
    .select('name')
    .lean();

  const invoiceById = new Map(invoices.map((i) => [String(i._id), i]));
  const clientNameById = new Map(clients.map((c) => [String(c._id), c.name]));
  const projectNameById = new Map(projects.map((p) => [String(p._id), p.name]));

  return payments.map((payment) => {
    const invoice = invoiceById.get(String(payment.invoiceId));
    // An invoice can cover several projects: show all their names.
    const projectName = invoice
      ? projectIdsOf(invoice)
          .map((id) => projectNameById.get(String(id)))
          .filter(Boolean)
          .join(', ')
      : projectNameById.get(String(payment.projectId)) || '';
    return {
      _id: payment._id,
      invoiceId: payment.invoiceId,
      invoiceNumber: invoice ? invoice.invoiceNumber : '',
      currency: invoice ? invoice.currency : 'BDT',
      clientId: payment.clientId,
      clientName: clientNameById.get(String(payment.clientId)) || '',
      projectName,
      amount: payment.amount,
      paymentDate: payment.paymentDate,
      method: payment.method,
      reference: payment.reference,
      note: payment.note,
      reversalOf: payment.reversalOf || null,
      reversedAt: payment.reversedAt || null,
      type: getPaymentType(payment),
      createdAt: payment.createdAt,
    };
  });
}

// GET /api/payments?invoiceId=&clientId=&projectId=&method=&from=&to=&page=&limit=
const listPayments = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

  const filter = {};
  for (const field of ['invoiceId', 'clientId', 'projectId']) {
    if (typeof req.query[field] === 'string' && OBJECT_ID_RE.test(req.query[field])) {
      filter[field] = req.query[field];
    }
  }
  if (typeof req.query.method === 'string' && METHODS.includes(req.query.method)) {
    filter.method = req.query.method;
  }

  const dateRange = {};
  if (typeof req.query.from === 'string' && DATE_RE.test(req.query.from)) {
    dateRange.$gte = new Date(req.query.from);
  }
  if (typeof req.query.to === 'string' && DATE_RE.test(req.query.to)) {
    dateRange.$lte = new Date(new Date(req.query.to).getTime() + DAY_MS - 1); // whole last day
  }
  if (Object.keys(dateRange).length > 0) filter.paymentDate = dateRange;

  const [payments, total, amounts] = await Promise.all([
    Payment.find(filter)
      .sort({ paymentDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Payment.countDocuments(filter),
    Payment.find(filter).select('amount').lean(),
  ]);

  // Reversal entries are negative, so this is the net money received.
  const netTotal = round2(amounts.reduce((sum, p) => sum + p.amount, 0));

  res.json({
    success: true,
    data: await buildRows(payments),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    summary: { netTotal },
  });
});

// GET /api/payments/:id
const getPayment = asyncHandler(async (req, res) => {
  const payment = await Payment.findById(req.params.id).lean();
  if (!payment) throw new AppError('Payment not found', 404);
  const [row] = await buildRows([payment]);
  res.json({ success: true, payment: row });
});

// POST /api/payments
const createPayment = asyncHandler(async (req, res) => {
  const data = parsePaymentInput(req.body, { mode: 'create' });

  // Only one payment or edit per invoice at a time, so the balance check below stays true
  // until the payment is saved (a double click cannot record the money twice).
  const payment = await withInvoiceLock(data.invoiceId, async (invoice) => {
    const existing = await Payment.find({ invoiceId: invoice._id }).select('amount').lean();
    assertCanAddPayment({
      invoiceStatus: invoice.status,
      total: invoice.total,
      payments: existing,
      amount: data.amount,
    });

    // Client and project always come from the invoice, never from the browser.
    return Payment.create({
      ...data,
      invoiceId: invoice._id,
      clientId: invoice.clientId,
      projectId: invoice.projectId,
    });
  });

  res.status(201).json({ success: true, payment });
});

// PUT /api/payments/:id — date, method, reference and note only
const updatePayment = asyncHandler(async (req, res) => {
  const data = parsePaymentInput(req.body, { mode: 'update' });

  const payment = await Payment.findById(req.params.id);
  if (!payment) throw new AppError('Payment not found', 404);
  if (payment.reversalOf) throw new AppError('A reversal entry cannot be edited', 409);
  if (payment.reversedAt) throw new AppError('A reversed payment cannot be edited', 409);

  payment.set(data);
  await payment.save();
  res.json({ success: true, payment });
});

// POST /api/payments/:id/reverse
// Cancels a payment by adding a negative entry. Nothing is deleted.
const reversePayment = asyncHandler(async (req, res) => {
  const { note } = parseReverseInput(req.body);

  // Claim the payment in one step so it cannot be reversed twice.
  const original = await Payment.findOneAndUpdate(
    { _id: req.params.id, reversedAt: null, reversalOf: null, amount: { $gt: 0 } },
    { $set: { reversedAt: new Date() } },
    { new: true }
  );

  if (!original) {
    const found = await Payment.findById(req.params.id).lean();
    if (!found) throw new AppError('Payment not found', 404);
    if (found.reversalOf) throw new AppError('A reversal entry cannot be reversed', 409);
    throw new AppError('This payment has already been reversed', 409);
  }

  try {
    const reversal = await Payment.create(buildReversalData(original, { note }));
    res.status(201).json({ success: true, payment: original, reversal });
  } catch (err) {
    // Could not save the reversal entry: undo the claim so nothing is left half done.
    await Payment.updateOne({ _id: original._id }, { $set: { reversedAt: null } });
    throw err;
  }
});

module.exports = { listPayments, getPayment, createPayment, updatePayment, reversePayment };
