// Everything the Reports page shows, calculated from plain data.
// No database code here, so it can be tested on its own (scripts/testReports.js).
//
// Rules:
// - "Invoiced" = totals of invoices whose issue date is in the period. Drafts and
//   cancelled invoices are never counted (same as the dashboard).
// - "Received" = payments whose payment date is in the period. Reversal entries are
//   negative, so they reduce the month they happen in (same as the dashboard).
// - "Outstanding" = what is still unpaid today on the invoices issued in the period.
// - The unpaid / overdue list is always "as of today", whatever the period.
// - An invoice that covers several projects is split between them with the same
//   rule as the project page (services/projectAllocation.js).
// Money assumes one currency for now (multiple currencies come later).
const { round2 } = require('./invoiceCalc');
const { buildInvoiceViews } = require('./invoiceReport');
const { projectShare } = require('./projectAllocation');
const { getInvoiceProjectIds } = require('./invoiceProjects');
const { dhakaParts, endOfDhakaDay } = require('../utils/dhakaTime');

const DAY_MS = 24 * 60 * 60 * 1000;

// "2026-07", the month in Bangladesh time (same as the dashboard).
const monthKey = (date) => {
  const { year, month } = dhakaParts(date);
  return `${year}-${String(month).padStart(2, '0')}`;
};

function inPeriod(date, from, to) {
  if (!date) return false;
  const time = new Date(date).getTime();
  if (from && time < from.getTime()) return false;
  if (to && time > to.getTime()) return false;
  return true;
}

// Every month from the first to the last key, so empty months show as 0.
function monthRange(firstKey, lastKey) {
  const months = [];
  let [year, month] = firstKey.split('-').map(Number);
  const [lastYear, lastMonth] = lastKey.split('-').map(Number);
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    months.push(`${year}-${String(month).padStart(2, '0')}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}

function daysOverdue(dueDate, now) {
  if (!dueDate) return 0;
  const endOfDueDay = endOfDhakaDay(dueDate);
  return Math.max(0, Math.ceil((now.getTime() - endOfDueDay.getTime()) / DAY_MS));
}

const isBillable = (view) => view.status !== 'draft' && view.status !== 'cancelled';
const UNPAID_STATUSES = ['sent', 'unpaid', 'partially_paid', 'overdue'];

function addTo(map, key, makeRow, changes) {
  if (!map.has(key)) map.set(key, makeRow());
  const row = map.get(key);
  for (const [field, value] of Object.entries(changes)) row[field] += value;
}

function roundRow(row, fields) {
  const copy = { ...row };
  for (const field of fields) copy[field] = round2(copy[field]);
  return copy;
}

const MONEY = ['invoiced', 'received', 'outstanding'];
const byReceivedThenInvoiced = (a, b) => b.received - a.received || b.invoiced - a.invoiced;

function buildReports({ clients = [], projects = [], invoices = [], payments = [], from = null, to = null, now = new Date() }) {
  const clientNameById = new Map(clients.map((c) => [String(c._id), c.name]));
  const projectById = new Map(projects.map((p) => [String(p._id), p]));
  const projectNameById = new Map(projects.map((p) => [String(p._id), p.name]));
  const invoiceById = new Map(invoices.map((i) => [String(i._id), i]));

  const views = buildInvoiceViews({ invoices, payments, projectNameById, now });
  const rows = invoices.map((raw, index) => ({ raw, view: views[index] }));
  const periodRows = rows.filter(({ raw, view }) => isBillable(view) && inPeriod(raw.issueDate, from, to));
  const periodPayments = payments.filter((p) => inPeriod(p.paymentDate, from, to));

  // ---------- By client ----------
  const clientRows = new Map();
  const newClientRow = (clientId) => () => ({
    clientId,
    clientName: clientNameById.get(clientId) || 'Unknown client',
    invoiceCount: 0,
    invoiced: 0,
    received: 0,
    outstanding: 0,
  });
  for (const { raw, view } of periodRows) {
    const id = String(raw.clientId);
    addTo(clientRows, id, newClientRow(id), { invoiceCount: 1, invoiced: view.total, outstanding: view.balanceDue });
  }
  for (const payment of periodPayments) {
    const invoice = invoiceById.get(String(payment.invoiceId));
    const id = String(invoice ? invoice.clientId : payment.clientId);
    addTo(clientRows, id, newClientRow(id), { received: payment.amount });
  }

  // ---------- By project (invoices with several projects are split) ----------
  const projectRows = new Map();
  const newProjectRow = (projectId) => () => {
    const project = projectById.get(projectId);
    return {
      projectId,
      projectName: project ? project.name : 'Unknown project',
      clientName: project ? clientNameById.get(String(project.clientId)) || '' : '',
      invoiced: 0,
      received: 0,
      outstanding: 0,
    };
  };
  for (const { raw, view } of periodRows) {
    for (const id of getInvoiceProjectIds(raw)) {
      const share = projectShare(raw, id);
      addTo(projectRows, id, newProjectRow(id), {
        invoiced: view.total * share,
        outstanding: view.balanceDue * share,
      });
    }
  }
  for (const payment of periodPayments) {
    const invoice = invoiceById.get(String(payment.invoiceId));
    if (!invoice) {
      const id = String(payment.projectId);
      addTo(projectRows, id, newProjectRow(id), { received: payment.amount });
      continue;
    }
    for (const id of getInvoiceProjectIds(invoice)) {
      addTo(projectRows, id, newProjectRow(id), { received: payment.amount * projectShare(invoice, id) });
    }
  }

  // ---------- Unpaid and overdue, as of today ----------
  const unpaidInvoices = rows
    .filter(({ view }) => UNPAID_STATUSES.includes(view.status) && view.balanceDue > 0)
    .map(({ raw, view }) => ({
      _id: view._id,
      invoiceNumber: view.invoiceNumber,
      clientId: raw.clientId,
      clientName: clientNameById.get(String(raw.clientId)) || '',
      projectName: view.projectName,
      issueDate: view.issueDate,
      dueDate: view.dueDate || null,
      currency: view.currency,
      total: view.total,
      totalPaid: view.totalPaid,
      balanceDue: view.balanceDue,
      status: view.status,
      daysOverdue: view.status === 'overdue' ? daysOverdue(view.dueDate, now) : 0,
    }))
    // Most overdue first, then the ones due soonest, then those without a due date.
    .sort((a, b) => {
      if (b.daysOverdue !== a.daysOverdue) return b.daysOverdue - a.daysOverdue;
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return new Date(a.dueDate) - new Date(b.dueDate);
    });

  // ---------- Monthly and yearly ----------
  const invoicedByMonth = new Map();
  const receivedByMonth = new Map();
  for (const { raw, view } of periodRows) {
    const key = monthKey(raw.issueDate);
    invoicedByMonth.set(key, (invoicedByMonth.get(key) || 0) + view.total);
  }
  for (const payment of periodPayments) {
    const key = monthKey(payment.paymentDate);
    receivedByMonth.set(key, (receivedByMonth.get(key) || 0) + payment.amount);
  }
  const usedMonths = [...invoicedByMonth.keys(), ...receivedByMonth.keys()].sort();
  const firstMonth = from ? monthKey(from) : usedMonths[0];
  const lastMonth = to ? monthKey(to) : monthKey(now);
  const monthly =
    firstMonth && firstMonth <= lastMonth
      ? monthRange(firstMonth, lastMonth).map((month) => ({
          month,
          invoiced: round2(invoicedByMonth.get(month) || 0),
          received: round2(receivedByMonth.get(month) || 0),
        }))
      : [];

  const yearRows = new Map();
  for (const row of monthly) {
    const year = Number(row.month.slice(0, 4));
    addTo(yearRows, year, () => ({ year, invoiced: 0, received: 0 }), {
      invoiced: row.invoiced,
      received: row.received,
    });
  }
  const yearly = [...yearRows.values()]
    .sort((a, b) => a.year - b.year)
    .map((row) => roundRow(row, ['invoiced', 'received']));

  // ---------- Totals ----------
  const sum = (list, field) => round2(list.reduce((total, item) => total + item[field], 0));
  const overdue = unpaidInvoices.filter((i) => i.status === 'overdue');

  return {
    currency: views[0] ? views[0].currency : 'BDT',
    period: { from: from ? from.toISOString() : null, to: to ? to.toISOString() : null },
    totals: {
      invoiced: round2(periodRows.reduce((total, { view }) => total + view.total, 0)),
      received: round2(periodPayments.reduce((total, p) => total + p.amount, 0)),
      outstanding: round2(periodRows.reduce((total, { view }) => total + view.balanceDue, 0)),
      unpaidNow: sum(unpaidInvoices, 'balanceDue'),
      overdueNow: sum(overdue, 'balanceDue'),
      unpaidCount: unpaidInvoices.length,
      overdueCount: overdue.length,
    },
    byClient: [...clientRows.values()].map((row) => roundRow(row, MONEY)).sort(byReceivedThenInvoiced),
    byProject: [...projectRows.values()].map((row) => roundRow(row, MONEY)).sort(byReceivedThenInvoiced),
    unpaidInvoices,
    monthly,
    yearly,
  };
}

module.exports = { buildReports, monthRange };
