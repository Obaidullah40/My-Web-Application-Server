const Client = require('../models/Client');
const Project = require('../models/Project');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const Inquiry = require('../models/Inquiry');
const asyncHandler = require('../utils/asyncHandler');
const { buildDashboardStats } = require('../services/dashboardStats');

// GET /api/dashboard
// Loads everything and lets the stats service do the counting and the money maths.
// This is fine for one person's business; it can be optimised later if the data grows large.
const getDashboard = asyncHandler(async (req, res) => {
  const [clients, projects, invoices, payments, inquiries] = await Promise.all([
    Client.find().select('name company status createdAt').lean(),
    Project.find().select('name clientId status createdAt').lean(),
    Invoice.find().lean(),
    Payment.find().lean(),
    Inquiry.find().select('name service message status isRead isImportant isSpam createdAt').lean(),
  ]);

  res.json({ success: true, stats: buildDashboardStats({ clients, projects, invoices, payments, inquiries }) });
});

module.exports = { getDashboard };
