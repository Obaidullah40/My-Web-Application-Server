// Run: node scripts/testReports.js
// Tests the Reports page numbers. No database needed.
const assert = require('assert');
const { buildReports, monthRange } = require('../src/services/reports');

const now = new Date('2026-11-18T10:00:00Z');
const past = new Date('2026-09-30');
const future = new Date('2026-12-30');

const clients = [
  { _id: 'c1', name: 'AHS Properties' },
  { _id: 'c2', name: 'Second Client' },
];
const projects = [
  { _id: 'p1', name: 'Corporate Website', clientId: 'c1' },
  { _id: 'p2', name: 'Enterprise Website', clientId: 'c1' },
  { _id: 'p3', name: 'Shop', clientId: 'c2' },
];
const invoices = [
  // 25,200, two payments of 10,000 -> partially paid, not due yet
  { _id: 'i1', invoiceNumber: 'INV-2026-010', clientId: 'c1', projectId: 'p1', currency: 'BDT', total: 25200, subtotal: 25200, status: 'sent', dueDate: future, issueDate: '2026-07-01', items: [{ itemType: 'project', projectId: 'p1', amount: 25200 }] },
  // fully paid
  { _id: 'i2', invoiceNumber: 'INV-2026-011', clientId: 'c2', projectId: 'p3', currency: 'BDT', total: 8000, status: 'sent', dueDate: past, issueDate: '2026-08-01', items: [{ itemType: 'project', projectId: 'p3', amount: 8000 }] },
  // one invoice for two projects: 6,000 + 4,000, nothing paid, overdue since 30 Sep
  { _id: 'i3', invoiceNumber: 'INV-2026-012', clientId: 'c1', projectId: 'p1', projectIds: ['p1', 'p2'], currency: 'BDT', total: 10000, subtotal: 10000, status: 'sent', dueDate: past, issueDate: '2026-09-01', items: [{ itemType: 'project', projectId: 'p1', amount: 6000 }, { itemType: 'project', projectId: 'p2', amount: 4000 }] },
  // last year, paid this year
  { _id: 'i4', invoiceNumber: 'INV-2025-005', clientId: 'c2', projectId: 'p3', currency: 'BDT', total: 3000, status: 'sent', issueDate: '2025-12-20', items: [{ itemType: 'other', amount: 3000 }] },
  // drafts and cancelled are never counted
  { _id: 'i5', invoiceNumber: 'INV-2026-013', clientId: 'c1', projectId: 'p1', currency: 'BDT', total: 9000, status: 'draft', issueDate: '2026-11-10', items: [] },
  { _id: 'i6', invoiceNumber: 'INV-2026-014', clientId: 'c1', projectId: 'p1', currency: 'BDT', total: 700, status: 'cancelled', issueDate: '2026-11-11', items: [] },
];
const payments = [
  { _id: 'a', invoiceId: 'i1', clientId: 'c1', projectId: 'p1', amount: 10000, paymentDate: '2026-07-02' },
  { _id: 'b', invoiceId: 'i1', clientId: 'c1', projectId: 'p1', amount: 10000, paymentDate: '2026-08-31' },
  { _id: 'c', invoiceId: 'i2', clientId: 'c2', projectId: 'p3', amount: 8000, paymentDate: '2026-11-05' },
  { _id: 'd', invoiceId: 'i4', clientId: 'c2', projectId: 'p3', amount: 3000, paymentDate: '2026-01-10' },
  // a payment and its reversal on the two-project invoice: net 0
  { _id: 'e', invoiceId: 'i3', clientId: 'c1', projectId: 'p1', amount: 1000, paymentDate: '2026-10-10' },
  { _id: 'f', invoiceId: 'i3', clientId: 'c1', projectId: 'p1', amount: -1000, paymentDate: '2026-11-12' },
];

// ---------- All time ----------
const all = buildReports({ clients, projects, invoices, payments, now });

assert.strictEqual(all.totals.invoiced, 25200 + 8000 + 10000 + 3000);
assert.strictEqual(all.totals.received, 10000 + 10000 + 8000 + 3000);
assert.strictEqual(all.totals.outstanding, 5200 + 10000);
console.log('PASS  all time: invoiced 46,200 / received 31,000 / outstanding 15,200 (drafts and cancelled ignored)');

const client = (id, report = all) => report.byClient.find((r) => r.clientId === id);
assert.deepStrictEqual(client('c1'), {
  clientId: 'c1', clientName: 'AHS Properties', invoiceCount: 2, invoiced: 35200, received: 20000, outstanding: 15200,
});
assert.deepStrictEqual(client('c2'), {
  clientId: 'c2', clientName: 'Second Client', invoiceCount: 2, invoiced: 11000, received: 11000, outstanding: 0,
});
assert.strictEqual(all.byClient[0].clientId, 'c1'); // most received first
console.log('PASS  by client: invoiced, received and outstanding per client');

const project = (id, report = all) => report.byProject.find((r) => r.projectId === id);
assert.deepStrictEqual(project('p1'), {
  projectId: 'p1', projectName: 'Corporate Website', clientName: 'AHS Properties',
  invoiced: 25200 + 6000, received: 20000, outstanding: 5200 + 6000,
});
assert.deepStrictEqual(project('p2'), {
  projectId: 'p2', projectName: 'Enterprise Website', clientName: 'AHS Properties',
  invoiced: 4000, received: 0, outstanding: 4000,
});
assert.strictEqual(project('p3').invoiced, 11000);
const projectTotal = (field) => all.byProject.reduce((s, r) => s + r[field], 0);
assert.strictEqual(projectTotal('invoiced'), all.totals.invoiced);
assert.strictEqual(projectTotal('received'), all.totals.received);
console.log('PASS  by project: a two-project invoice is split 6,000 / 4,000 and the projects add up to the total');

// Unpaid list: overdue first, fully paid and drafts left out
assert.deepStrictEqual(all.unpaidInvoices.map((i) => i.invoiceNumber), ['INV-2026-012', 'INV-2026-010']);
const overdueRow = all.unpaidInvoices[0];
assert.strictEqual(overdueRow.status, 'overdue');
assert.strictEqual(overdueRow.balanceDue, 10000);
assert.strictEqual(overdueRow.clientName, 'AHS Properties');
assert.strictEqual(overdueRow.projectName, 'Corporate Website, Enterprise Website');
assert.ok(overdueRow.daysOverdue >= 48 && overdueRow.daysOverdue <= 50, `daysOverdue ${overdueRow.daysOverdue}`);
assert.strictEqual(all.unpaidInvoices[1].status, 'partially_paid');
assert.strictEqual(all.unpaidInvoices[1].daysOverdue, 0);
assert.strictEqual(all.totals.unpaidNow, 15200);
assert.strictEqual(all.totals.overdueNow, 10000);
assert.strictEqual(all.totals.unpaidCount, 2);
assert.strictEqual(all.totals.overdueCount, 1);
console.log('PASS  unpaid and overdue invoices: most overdue first, with days overdue');

// Monthly: every month from the first activity to now, reversals reduce their month
assert.strictEqual(all.monthly[0].month, '2025-12');
assert.strictEqual(all.monthly[all.monthly.length - 1].month, '2026-11');
assert.strictEqual(all.monthly.length, 12);
const month = (key, report = all) => report.monthly.find((m) => m.month === key);
assert.deepStrictEqual(month('2025-12'), { month: '2025-12', invoiced: 3000, received: 0 });
assert.deepStrictEqual(month('2026-01'), { month: '2026-01', invoiced: 0, received: 3000 });
assert.deepStrictEqual(month('2026-07'), { month: '2026-07', invoiced: 25200, received: 10000 });
assert.deepStrictEqual(month('2026-10'), { month: '2026-10', invoiced: 0, received: 1000 });
assert.deepStrictEqual(month('2026-11'), { month: '2026-11', invoiced: 0, received: 8000 - 1000 });
console.log('PASS  monthly: invoiced by issue date, received by payment date, empty months shown as 0');

assert.deepStrictEqual(all.yearly, [
  { year: 2025, invoiced: 3000, received: 0 },
  { year: 2026, invoiced: 43200, received: 31000 },
]);
console.log('PASS  yearly: 2025 and 2026 totals');

// ---------- A period: Aug - Oct 2026 ----------
// Periods are whole days in Bangladesh time (UTC+6), as the reports API sends them.
const from = new Date('2026-07-31T18:00:00.000Z'); // 1 Aug 00:00 Dhaka
const to = new Date('2026-10-31T17:59:59.999Z'); // 31 Oct 23:59 Dhaka
const period = buildReports({ clients, projects, invoices, payments, from, to, now });
assert.strictEqual(period.totals.invoiced, 8000 + 10000);
assert.strictEqual(period.totals.received, 10000 + 1000); // 31 Aug and 10 Oct
assert.strictEqual(period.totals.outstanding, 10000);
assert.deepStrictEqual(period.monthly.map((m) => m.month), ['2026-08', '2026-09', '2026-10']);
// 31 Aug payment belongs to an invoice issued in July: still counted as received in the period
assert.strictEqual(client('c1', period).received, 11000);
assert.strictEqual(client('c1', period).invoiceCount, 1);
// The unpaid list is always as of today
assert.strictEqual(period.unpaidInvoices.length, 2);
assert.strictEqual(period.period.from, '2026-07-31T18:00:00.000Z');
console.log('PASS  period filter: invoices by issue date, payments by payment date, unpaid list as of today');

// The last day of the period counts in full
const lastDay = buildReports({ clients, projects, invoices, payments, from: new Date('2026-08-30T18:00:00Z'), to: new Date('2026-08-31T17:59:59.999Z'), now });
assert.strictEqual(lastDay.totals.received, 10000);
console.log('PASS  a one-day period includes that whole day');

// ---------- Edge cases ----------
const empty = buildReports({ now });
assert.deepStrictEqual(empty.totals, {
  invoiced: 0, received: 0, outstanding: 0, unpaidNow: 0, overdueNow: 0, unpaidCount: 0, overdueCount: 0,
});
assert.deepStrictEqual(empty.monthly, []);
assert.deepStrictEqual(empty.yearly, []);
assert.strictEqual(empty.currency, 'BDT');
console.log('PASS  no data: everything is zero and lists are empty');

assert.deepStrictEqual(monthRange('2025-11', '2026-02'), ['2025-11', '2025-12', '2026-01', '2026-02']);
assert.deepStrictEqual(monthRange('2026-03', '2026-03'), ['2026-03']);
console.log('PASS  month range crosses the new year');

console.log('\nAll reports tests passed.');
