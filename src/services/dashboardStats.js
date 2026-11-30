// Everything the dashboard shows, calculated from plain data.
// No database code here, so it can be tested on its own.
// Money assumes one currency for now (multiple currencies come later).
const { round2 } = require('./invoiceCalc');
const { dhakaParts } = require('../utils/dhakaTime');
const { buildInvoiceViews, buildSummary } = require('./invoiceReport');
const { getPaymentType } = require('./paymentRules');

const RECENT_LIMIT = 5;
const MONTHS_SHOWN = 12;

// "2026-07", the month in Bangladesh time. A typed date (midnight UTC) stays on its own day.
const monthKey = (date) => {
  const { year, month } = dhakaParts(date);
  return `${year}-${String(month).padStart(2, '0')}`;
};

// The last `count` months ending with the current month in Bangladesh, oldest first.
function lastMonths(now, count) {
  const { year, month } = dhakaParts(now);
  const months = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(year, month - 1 - i, 1));
    months.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}

const newest = (getDate) => (a, b) => new Date(getDate(b)) - new Date(getDate(a));

function buildDashboardStats({ clients, projects, invoices, payments, inquiries: allInquiries = [], now = new Date() }) {
  // Messages flagged as spam are not counted or listed.
  const inquiries = allInquiries.filter((i) => !i.isSpam);
  const clientNameById = new Map(clients.map((c) => [String(c._id), c.name]));
  const projectNameById = new Map(projects.map((p) => [String(p._id), p.name]));
  const invoiceNumberById = new Map(invoices.map((i) => [String(i._id), i.invoiceNumber]));

  // Paid, balance and status are always calculated from the payments.
  const views = buildInvoiceViews({ invoices, payments, projectNameById, now });
  const money = buildSummary(views);

  const countInvoices = (...statuses) => views.filter((v) => statuses.includes(v.status)).length;
  const countProjects = (...statuses) => projects.filter((p) => statuses.includes(p.status)).length;

  // Revenue = money received in each month. Reversal entries are negative, so they reduce it.
  const months = lastMonths(now, MONTHS_SHOWN);
  const received = new Map(months.map((m) => [m, 0]));
  for (const payment of payments) {
    const key = monthKey(payment.paymentDate);
    if (received.has(key)) received.set(key, received.get(key) + payment.amount);
  }
  const monthlyRevenue = months.map((month) => ({ month, amount: round2(received.get(month)) }));

  const recentInvoices = invoices
    .map((raw, index) => ({ raw, view: views[index] }))
    .sort(newest((x) => x.raw.createdAt || x.raw.issueDate))
    .slice(0, RECENT_LIMIT)
    .map(({ raw, view }) => ({
      _id: raw._id,
      invoiceNumber: view.invoiceNumber,
      clientName: clientNameById.get(String(raw.clientId)) || '',
      projectName: view.projectName,
      currency: view.currency,
      total: view.total,
      balanceDue: view.balanceDue,
      status: view.status,
      issueDate: view.issueDate,
    }));

  const recentPayments = [...payments]
    .sort((a, b) => newest((x) => x.paymentDate)(a, b) || newest((x) => x.createdAt || x.paymentDate)(a, b))
    .slice(0, RECENT_LIMIT)
    .map((payment) => ({
      _id: payment._id,
      invoiceId: payment.invoiceId,
      invoiceNumber: invoiceNumberById.get(String(payment.invoiceId)) || '',
      clientName: clientNameById.get(String(payment.clientId)) || '',
      amount: payment.amount,
      paymentDate: payment.paymentDate,
      method: payment.method,
      type: getPaymentType(payment),
    }));

  const recentProjects = [...projects]
    .sort(newest((p) => p.createdAt))
    .slice(0, RECENT_LIMIT)
    .map((p) => ({
      _id: p._id,
      name: p.name,
      clientName: clientNameById.get(String(p.clientId)) || '',
      status: p.status,
      createdAt: p.createdAt,
    }));

  const recentClients = [...clients]
    .sort(newest((c) => c.createdAt))
    .slice(0, RECENT_LIMIT)
    .map((c) => ({ _id: c._id, name: c.name, company: c.company || '', status: c.status, createdAt: c.createdAt }));

  const recentInquiries = [...inquiries]
    .sort(newest((i) => i.createdAt))
    .slice(0, RECENT_LIMIT)
    .map((i) => ({
      _id: i._id,
      name: i.name,
      service: i.service || '',
      message: String(i.message || '').slice(0, 120),
      status: i.status,
      isRead: Boolean(i.isRead),
      isImportant: Boolean(i.isImportant),
      createdAt: i.createdAt,
    }));

  return {
    inquiries: {
      total: inquiries.length,
      new: inquiries.filter((i) => i.status === 'new').length,
      unread: inquiries.filter((i) => !i.isRead).length,
    },
    clients: {
      total: clients.length,
      active: clients.filter((c) => c.status === 'active').length,
      inactive: clients.filter((c) => c.status === 'inactive').length,
    },
    projects: {
      total: projects.length,
      // active = not finished yet: planning or in progress
      active: countProjects('planning', 'in_progress'),
      planning: countProjects('planning'),
      inProgress: countProjects('in_progress'),
      completed: countProjects('completed'),
      onHold: countProjects('on_hold'),
      cancelled: countProjects('cancelled'),
    },
    invoices: {
      total: views.length,
      draft: countInvoices('draft'),
      unpaid: countInvoices('sent', 'unpaid'),
      partiallyPaid: countInvoices('partially_paid'),
      paid: countInvoices('paid'),
      overdue: countInvoices('overdue'),
      cancelled: countInvoices('cancelled'),
    },
    financial: {
      currency: money.currency,
      totalInvoiced: money.totalInvoiced,
      totalPaid: money.totalPaid,
      totalOutstanding: money.totalOutstanding,
      thisMonthRevenue: monthlyRevenue[MONTHS_SHOWN - 1].amount,
      lastMonthRevenue: monthlyRevenue[MONTHS_SHOWN - 2].amount,
      monthlyRevenue,
    },
    recent: {
      clients: recentClients,
      projects: recentProjects,
      invoices: recentInvoices,
      payments: recentPayments,
      inquiries: recentInquiries,
    },
  };
}

module.exports = { buildDashboardStats };
