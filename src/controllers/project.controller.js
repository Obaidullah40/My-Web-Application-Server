const Project = require('../models/Project');
const Client = require('../models/Client');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { buildInvoiceViews, buildPaymentViews } = require('../services/invoiceReport');
const { buildProjectSummary } = require('../services/projectAllocation');
const { normalizeTechnologies } = require('../utils/technologies');

const STATUSES = ['planning', 'in_progress', 'completed', 'on_hold', 'cancelled'];
const STRING_FIELDS = ['name', 'description', 'notes', 'status', 'clientId'];
const DATE_FIELDS = ['startDate', 'deadline', 'completionDate'];
const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Invoices that include this project (as the main project or as one of several).
const invoicesOfProject = (projectId) => ({ $or: [{ projectId }, { projectIds: projectId }] });

// Reads only the allowed fields and checks their types.
function pickFields(body = {}) {
  const data = {};

  for (const field of STRING_FIELDS) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== 'string') {
      throw new AppError(`Invalid value for ${field}`, 400);
    }
    data[field] = body[field].trim();
  }

  for (const field of DATE_FIELDS) {
    if (body[field] === undefined) continue;
    if (body[field] === '' || body[field] === null) {
      data[field] = null; // empty = clear the date
      continue;
    }
    const date = new Date(body[field]);
    if (typeof body[field] !== 'string' || Number.isNaN(date.getTime())) {
      throw new AppError(`Invalid date for ${field}`, 400);
    }
    data[field] = date;
  }

  if (body.budget !== undefined) {
    const budget = body.budget === '' ? 0 : Number(body.budget);
    if (Number.isNaN(budget) || budget < 0) {
      throw new AppError('Budget must be a number, zero or more', 400);
    }
    data.budget = budget;
  }

  if (body.technologies !== undefined) {
    data.technologies = normalizeTechnologies(body.technologies);
  }

  return data;
}

function validateProjectData(data, { partial }) {
  if ((!partial && !data.name) || (data.name !== undefined && !data.name)) {
    throw new AppError('Project name is required', 400);
  }
  if (!partial && !data.clientId) {
    throw new AppError('Client is required', 400);
  }
  if (data.clientId !== undefined && !OBJECT_ID_RE.test(data.clientId)) {
    throw new AppError('Client is not valid', 400);
  }
  if (data.status && !STATUSES.includes(data.status)) {
    throw new AppError('Status is not valid', 400);
  }
}

function checkDates(startDate, deadline) {
  if (startDate && deadline && deadline < startDate) {
    throw new AppError('Deadline cannot be before the start date', 400);
  }
}

async function ensureClientExists(clientId) {
  if (!(await Client.exists({ _id: clientId }))) {
    throw new AppError('Client not found', 404);
  }
}

const withClient = (project) => ({
  ...project,
  clientId: project.clientId ? project.clientId._id : null,
  client: project.clientId
    ? { _id: project.clientId._id, name: project.clientId.name, company: project.clientId.company }
    : null,
});

// GET /api/projects?search=&status=&clientId=&page=&limit=
const listProjects = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

  const filter = {};
  if (typeof req.query.status === 'string' && STATUSES.includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (typeof req.query.clientId === 'string' && OBJECT_ID_RE.test(req.query.clientId)) {
    filter.clientId = req.query.clientId;
  }
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    filter.name = new RegExp(escapeRegex(req.query.search.trim()), 'i');
  }

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('clientId', 'name company')
      .lean(),
    Project.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: projects.map(withClient),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

// GET /api/projects/technologies — every technology used by any project, for the admin picker
const listTechnologies = asyncHandler(async (req, res) => {
  const used = await Project.distinct('technologies');

  const seen = new Set();
  const technologies = [];
  for (const item of used) {
    if (typeof item !== 'string') continue;
    const name = item.trim();
    const key = name.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    technologies.push(name);
  }

  technologies.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));

  res.json({ success: true, technologies });
});

// GET /api/projects/:id — project + its client, invoices, payments and totals
const getProject = asyncHandler(async (req, res) => {
  const found = await Project.findById(req.params.id).populate('clientId', 'name company').lean();
  if (!found) throw new AppError('Project not found', 404);

  const project = withClient(found);

  const rawInvoices = await Invoice.find(invoicesOfProject(project._id)).sort({ issueDate: -1 }).lean();

  // An invoice can cover other projects too: load their names and all payments of these invoices.
  const projectIdsOnInvoices = [
    ...new Set(
      rawInvoices.flatMap((i) => (i.projectIds && i.projectIds.length > 0 ? i.projectIds : [i.projectId]).map(String))
    ),
  ];
  const [rawPayments, projectsOnInvoices] = await Promise.all([
    Payment.find({ invoiceId: { $in: rawInvoices.map((i) => i._id) } })
      .sort({ paymentDate: -1 })
      .lean(),
    Project.find({ _id: { $in: projectIdsOnInvoices } })
      .select('name')
      .lean(),
  ]);

  const projectNameById = new Map(projectsOnInvoices.map((p) => [String(p._id), p.name]));
  const views = buildInvoiceViews({ invoices: rawInvoices, payments: rawPayments, projectNameById });
  // For invoices shared with other projects, the totals show only this project's part.
  const { invoices, summary } = buildProjectSummary({ rawInvoices, views, projectId: project._id });
  const payments = buildPaymentViews({ payments: rawPayments, invoices: rawInvoices });

  res.json({ success: true, project, client: project.client, invoices, payments, summary });
});

// POST /api/projects
const createProject = asyncHandler(async (req, res) => {
  const data = pickFields(req.body);
  validateProjectData(data, { partial: false });
  checkDates(data.startDate, data.deadline);
  await ensureClientExists(data.clientId);

  const project = await Project.create(data);
  res.status(201).json({ success: true, project });
});

// PUT /api/projects/:id
const updateProject = asyncHandler(async (req, res) => {
  const data = pickFields(req.body);
  validateProjectData(data, { partial: true });

  const project = await Project.findById(req.params.id);
  if (!project) throw new AppError('Project not found', 404);

  // Moving a project to another client is blocked once it has invoices,
  // because the invoices and payments belong to the original client.
  if (data.clientId && String(project.clientId) !== data.clientId) {
    await ensureClientExists(data.clientId);
    if ((await Invoice.countDocuments(invoicesOfProject(project._id))) > 0) {
      throw new AppError('This project has invoices, so its client cannot be changed.', 409);
    }
  }

  project.set(data);
  checkDates(project.startDate, project.deadline);
  await project.save();

  res.json({ success: true, project });
});

// DELETE /api/projects/:id
// A project with invoices cannot be deleted, so financial records stay intact.
const deleteProject = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id);
  if (!project) throw new AppError('Project not found', 404);

  if ((await Invoice.countDocuments(invoicesOfProject(project._id))) > 0) {
    throw new AppError(
      'This project has invoices and cannot be deleted. Mark it as cancelled instead.',
      409
    );
  }

  await project.deleteOne();
  res.json({ success: true, message: 'Project deleted' });
});

module.exports = {
  listProjects,
  listTechnologies,
  getProject,
  createProject,
  updateProject,
  deleteProject,
};
