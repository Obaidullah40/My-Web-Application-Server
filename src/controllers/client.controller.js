const Client = require('../models/Client');
const Project = require('../models/Project');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { buildInvoiceViews, buildPaymentViews, buildSummary } = require('../services/invoiceReport');

// Only these fields can ever be set from the outside.
const ALLOWED_FIELDS = ['name', 'company', 'email', 'phone', 'address', 'website', 'notes', 'status'];
const STATUSES = ['active', 'inactive'];
const EMAIL_RE = /^\S+@\S+\.\S+$/;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function pickFields(body = {}) {
  const data = {};
  for (const field of ALLOWED_FIELDS) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== 'string') {
      throw new AppError(`Invalid value for ${field}`, 400);
    }
    data[field] = body[field].trim();
  }
  return data;
}

function validateClientData(data, { partial }) {
  if ((!partial && !data.name) || (data.name !== undefined && !data.name)) {
    throw new AppError('Client name is required', 400);
  }
  if (data.email && !EMAIL_RE.test(data.email)) {
    throw new AppError('Email address is not valid', 400);
  }
  if (data.status && !STATUSES.includes(data.status)) {
    throw new AppError('Status must be active or inactive', 400);
  }
}

// GET /api/clients?search=&status=&page=&limit=
const listClients = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

  const filter = {};
  if (typeof req.query.status === 'string' && STATUSES.includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
    filter.$or = [{ name: regex }, { company: regex }, { email: regex }];
  }

  const [clients, total] = await Promise.all([
    Client.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Client.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: clients,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

// GET /api/clients/:id  — client + their projects, invoices, payments and totals
const getClient = asyncHandler(async (req, res) => {
  const client = await Client.findById(req.params.id);
  if (!client) throw new AppError('Client not found', 404);

  const [projects, rawInvoices, rawPayments] = await Promise.all([
    Project.find({ clientId: client._id }).sort({ createdAt: -1 }).lean(),
    Invoice.find({ clientId: client._id }).sort({ issueDate: -1 }).lean(),
    Payment.find({ clientId: client._id }).sort({ paymentDate: -1 }).lean(),
  ]);

  const projectNameById = new Map(projects.map((p) => [String(p._id), p.name]));
  const invoices = buildInvoiceViews({ invoices: rawInvoices, payments: rawPayments, projectNameById });
  const payments = buildPaymentViews({ payments: rawPayments, invoices: rawInvoices });
  const summary = buildSummary(invoices);

  res.json({ success: true, client, projects, invoices, payments, summary });
});

// POST /api/clients
const createClient = asyncHandler(async (req, res) => {
  const data = pickFields(req.body);
  validateClientData(data, { partial: false });
  const client = await Client.create(data);
  res.status(201).json({ success: true, client });
});

// PUT /api/clients/:id
const updateClient = asyncHandler(async (req, res) => {
  const data = pickFields(req.body);
  validateClientData(data, { partial: true });
  const client = await Client.findByIdAndUpdate(req.params.id, data, {
    new: true,
    runValidators: true,
  });
  if (!client) throw new AppError('Client not found', 404);
  res.json({ success: true, client });
});

// DELETE /api/clients/:id
// A client with projects or invoices cannot be deleted, so financial records
// are never left without an owner.
const deleteClient = asyncHandler(async (req, res) => {
  const client = await Client.findById(req.params.id);
  if (!client) throw new AppError('Client not found', 404);

  const [projectCount, invoiceCount] = await Promise.all([
    Project.countDocuments({ clientId: client._id }),
    Invoice.countDocuments({ clientId: client._id }),
  ]);
  if (projectCount > 0 || invoiceCount > 0) {
    throw new AppError(
      'This client has projects or invoices and cannot be deleted. Mark the client as inactive instead.',
      409
    );
  }

  await client.deleteOne();
  res.json({ success: true, message: 'Client deleted' });
});

module.exports = { listClients, getClient, createClient, updateClient, deleteClient };
