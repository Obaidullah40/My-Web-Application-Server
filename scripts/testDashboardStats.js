// Run: node scripts/testDashboardStats.js
// Tests the dashboard numbers with the spec example. No database needed.
const assert = require('assert');
const { buildDashboardStats } = require('../src/services/dashboardStats');

const now = new Date('2026-11-18T10:00:00Z');
const past = new Date('2026-09-30');
const future = new Date('2026-12-30');

const clients = [
  { _id: 'c1', name: 'AHS Properties & Development Ltd.', company: 'AHS', status: 'active', createdAt: '2026-06-01' },
  { _id: 'c2', name: 'Second Client', status: 'active', createdAt: '2026-10-01' },
  { _id: 'c3', name: 'Old Client', status: 'inactive', createdAt: '2025-01-01' },
];
const projects = [
  { _id: 'p1', name: 'Corporate Website', clientId: 'c1', status: 'in_progress', createdAt: '2026-06-02' },
  { _id: 'p2', name: 'Enterprise Website', clientId: 'c1', status: 'planning', createdAt: '2026-10-05' },
  { _id: 'p3', name: 'Shop', clientId: 'c2', status: 'completed', createdAt: '2026-08-01' },
  { _id: 'p4', name: 'Blog', clientId: 'c3', status: 'on_hold', createdAt: '2025-02-01' },
  { _id: 'p5', name: 'Old', clientId: 'c3', status: 'cancelled', createdAt: '2025-03-01' },
];
const invoices = [
  // the spec example: 25,200, two payments of 10,000 -> partially paid
  { _id: 'i1', invoiceNumber: 'INV-2026-010', clientId: 'c1', projectId: 'p1', currency: 'BDT', total: 25200, status: 'sent', dueDate: future, issueDate: '2026-07-01', createdAt: '2026-07-01' },
  // fully paid
  { _id: 'i2', invoiceNumber: 'INV-2026-011', clientId: 'c2', projectId: 'p3', currency: 'BDT', total: 8000, status: 'sent', dueDate: past, issueDate: '2026-08-01', createdAt: '2026-08-01' },
  // sent, nothing paid, due date passed -> overdue
  { _id: 'i3', invoiceNumber: 'INV-2026-012', clientId: 'c1', projectId: 'p2', currency: 'BDT', total: 5000, status: 'sent', dueDate: past, issueDate: '2026-09-01', createdAt: '2026-09-01' },
  // sent, nothing paid, not due yet -> unpaid
  { _id: 'i4', invoiceNumber: 'INV-2026-013', clientId: 'c2', projectId: 'p3', currency: 'BDT', total: 3000, status: 'sent', dueDate: future, issueDate: '2026-11-01', createdAt: '2026-11-01' },
  // draft and cancelled are not counted as billed money
  { _id: 'i5', invoiceNumber: 'INV-2026-014', clientId: 'c1', projectId: 'p1', currency: 'BDT', total: 9000, status: 'draft', issueDate: '2026-11-10', createdAt: '2026-11-10' },
  { _id: 'i6', invoiceNumber: 'INV-2026-015', clientId: 'c1', projectId: 'p1', currency: 'BDT', total: 700, status: 'cancelled', issueDate: '2026-11-11', createdAt: '2026-11-11' },
];
const payments = [
  { _id: 'a', invoiceId: 'i1', clientId: 'c1', projectId: 'p1', amount: 10000, paymentDate: '2026-07-02', method: 'cash', createdAt: '2026-07-02' },
  { _id: 'b', invoiceId: 'i1', clientId: 'c1', projectId: 'p1', amount: 10000, paymentDate: '2026-08-31', method: 'cash', createdAt: '2026-08-31' },
  { _id: 'c', invoiceId: 'i2', clientId: 'c2', projectId: 'p3', amount: 8000, paymentDate: '2026-11-05', method: 'bank_transfer', createdAt: '2026-11-05' },
  // a payment that was reversed: the original plus a negative entry
  { _id: 'd', invoiceId: 'i4', clientId: 'c2', projectId: 'p3', amount: 1000, paymentDate: '2026-10-10', method: 'cash', createdAt: '2026-10-10', reversedAt: new Date('2026-11-12') },
  { _id: 'e', invoiceId: 'i4', clientId: 'c2', projectId: 'p3', amount: -1000, paymentDate: '2026-11-12', method: 'cash', createdAt: '2026-11-12', reversalOf: 'd' },
];

const stats = buildDashboardStats({ clients, projects, invoices, payments, now });

// Clients
assert.deepStrictEqual(stats.clients, { total: 3, active: 2, inactive: 1 });
console.log('PASS  clients: 3 total, 2 active, 1 inactive');

// Projects
assert.strictEqual(stats.projects.total, 5);
assert.strictEqual(stats.projects.active, 2); // planning + in progress
assert.strictEqual(stats.projects.completed, 1);
assert.strictEqual(stats.projects.onHold, 1);
assert.strictEqual(stats.projects.cancelled, 1);
console.log('PASS  projects: 5 total, 2 active, 1 completed, 1 on hold');

// Invoices (status calculated from payments and due date)
assert.deepStrictEqual(stats.invoices, {
  total: 6, draft: 1, unpaid: 1, partiallyPaid: 1, paid: 1, overdue: 1, cancelled: 1,
});
console.log('PASS  invoices: partially paid, paid, overdue, unpaid, draft and cancelled counted correctly');

// Money: drafts and cancelled invoices are not counted
const f = stats.financial;
assert.strictEqual(f.totalInvoiced, 25200 + 8000 + 5000 + 3000);
assert.strictEqual(f.totalPaid, 20000 + 8000);
assert.strictEqual(f.totalOutstanding, 5200 + 0 + 5000 + 3000);
assert.strictEqual(f.currency, 'BDT');
console.log('PASS  money: invoiced 41,200 / paid 28,000 / outstanding 13,200');

// Monthly revenue: money received per month, reversals reduce the month they happen in
const month = (key) => f.monthlyRevenue.find((m) => m.month === key).amount;
assert.strictEqual(f.monthlyRevenue.length, 12);
assert.strictEqual(f.monthlyRevenue[11].month, '2026-11');
assert.strictEqual(f.monthlyRevenue[0].month, '2025-12');
assert.strictEqual(month('2026-07'), 10000);
assert.strictEqual(month('2026-08'), 10000);
assert.strictEqual(month('2026-10'), 1000);
assert.strictEqual(month('2026-11'), 8000 - 1000); // 8,000 received, 1,000 reversed
assert.strictEqual(f.thisMonthRevenue, 7000);
assert.strictEqual(f.lastMonthRevenue, 1000);
assert.strictEqual(month('2026-09'), 0);
console.log('PASS  monthly revenue: Jul 10,000, Aug 10,000, Oct 1,000, Nov 7,000 (after the reversal)');

// Recent lists: newest first, at most 5
assert.strictEqual(stats.recent.invoices.length, 5);
assert.strictEqual(stats.recent.invoices[0].invoiceNumber, 'INV-2026-015');
assert.strictEqual(stats.recent.invoices[0].clientName, 'AHS Properties & Development Ltd.');
assert.strictEqual(stats.recent.projects[0].name, 'Enterprise Website');
assert.strictEqual(stats.recent.projects[0].clientName, 'AHS Properties & Development Ltd.');
assert.strictEqual(stats.recent.clients[0].name, 'Second Client');
assert.strictEqual(stats.recent.payments[0]._id, 'e'); // the reversal, dated 12 Nov
assert.strictEqual(stats.recent.payments[0].type, 'reversal');
assert.strictEqual(stats.recent.payments[1]._id, 'c');
assert.strictEqual(stats.recent.payments[1].invoiceNumber, 'INV-2026-011');
console.log('PASS  recent clients, projects, invoices and payments (newest first, with names)');

// Inquiries
const withInquiries = buildDashboardStats({
  clients, projects, invoices, payments, now,
  inquiries: [
    { _id: 'q1', name: 'Rahim', message: 'I need a website', service: 'Next.js & SEO Sites', status: 'new', isRead: false, createdAt: '2026-11-15' },
    { _id: 'q2', name: 'Karim', message: 'x'.repeat(300), status: 'contacted', isRead: true, isImportant: true, createdAt: '2026-11-17' },
    { _id: 'q3', name: 'Salma', message: 'Hello', status: 'new', isRead: true, createdAt: '2026-11-10' },
  ],
});
assert.deepStrictEqual(withInquiries.inquiries, { total: 3, new: 2, unread: 1 });
assert.strictEqual(withInquiries.recent.inquiries[0].name, 'Karim'); // newest first
assert.strictEqual(withInquiries.recent.inquiries[0].message.length, 120); // message is shortened
assert.strictEqual(withInquiries.recent.inquiries[0].isImportant, true);
assert.strictEqual(stats.inquiries.total, 0); // older callers without inquiries still work
const withSpam = buildDashboardStats({
  clients, projects, invoices, payments, now,
  inquiries: [
    { _id: 's1', name: 'Real', message: 'Hello there', status: 'new', isRead: false, createdAt: '2026-11-15' },
    { _id: 's2', name: 'Bot', message: 'buy now', status: 'new', isRead: true, isSpam: true, createdAt: '2026-11-16' },
  ],
});
assert.deepStrictEqual(withSpam.inquiries, { total: 1, new: 1, unread: 1 });
assert.strictEqual(withSpam.recent.inquiries.length, 1);
console.log('PASS  messages flagged as spam are not counted or listed');
console.log('PASS  inquiries: 3 total, 2 new, 1 unread; newest first; long messages shortened');

// Empty business
const empty = buildDashboardStats({ clients: [], projects: [], invoices: [], payments: [], now });
assert.strictEqual(empty.financial.totalInvoiced, 0);
assert.strictEqual(empty.financial.monthlyRevenue.length, 12);
assert.strictEqual(empty.recent.invoices.length, 0);
assert.strictEqual(empty.invoices.total, 0);
console.log('PASS  empty business shows zeros and empty lists');

console.log('\nAll dashboard tests passed.');
