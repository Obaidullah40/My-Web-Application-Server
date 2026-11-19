// Run: node scripts/testInvoiceReport.js
// Tests the invoice/payment screens' numbers with the spec example. No database needed.
const assert = require('assert');
const { buildInvoiceViews, buildPaymentViews, buildSummary } = require('../src/services/invoiceReport');

const future = new Date(Date.now() + 30 * 86400000);
const invoices = [
  { _id: 'i1', invoiceNumber: 'INV-2026-010', projectId: 'p1', currency: 'BDT', total: 25200, status: 'sent', dueDate: future },
  { _id: 'i2', invoiceNumber: 'INV-2026-011', projectId: 'p1', currency: 'BDT', total: 9000, status: 'draft', dueDate: future },
];
const payments = [
  { _id: 'a', invoiceId: 'i1', amount: 10000, method: 'cash' },
  { _id: 'b', invoiceId: 'i1', amount: 10000, method: 'cash' },
];

const views = buildInvoiceViews({ invoices, payments, projectNameById: new Map([['p1', 'Corporate Website']]) });
assert.strictEqual(views[0].totalPaid, 20000);
assert.strictEqual(views[0].balanceDue, 5200);
assert.strictEqual(views[0].status, 'partially_paid');
assert.strictEqual(views[0].projectName, 'Corporate Website');
assert.strictEqual(views[1].status, 'draft');
console.log('PASS  invoice views (paid 20,000 / balance 5,200 / partially_paid / draft stays draft)');

const summary = buildSummary(views);
assert.strictEqual(summary.totalInvoiced, 25200); // draft is not counted
assert.strictEqual(summary.totalPaid, 20000);
assert.strictEqual(summary.totalOutstanding, 5200);
console.log('PASS  summary ignores drafts');

const paymentViews = buildPaymentViews({ payments: [...payments, { _id: 'c', invoiceId: 'gone', amount: 1, method: 'cash' }], invoices });
assert.strictEqual(paymentViews[0].invoiceNumber, 'INV-2026-010');
assert.strictEqual(paymentViews[2].invoiceNumber, '');
assert.strictEqual(paymentViews[0].reversalOf, null);
assert.strictEqual(paymentViews[0].reversedAt, null);
console.log('PASS  payment views');

// A reversed payment: the original stays in the list, a negative entry cancels it out.
const withReversal = [
  { _id: 'a', invoiceId: 'i1', amount: 10000, method: 'cash' },
  { _id: 'b', invoiceId: 'i1', amount: 10000, method: 'cash', reversedAt: new Date() },
  { _id: 'c', invoiceId: 'i1', amount: -10000, method: 'cash', reversalOf: 'b' },
];
const reversedViews = buildInvoiceViews({ invoices, payments: withReversal });
assert.strictEqual(reversedViews[0].totalPaid, 10000);
assert.strictEqual(reversedViews[0].balanceDue, 15200);
const reversedPayments = buildPaymentViews({ payments: withReversal, invoices });
assert.strictEqual(reversedPayments[2].reversalOf, 'b');
assert.ok(reversedPayments[1].reversedAt);
console.log('PASS  reversal entry cancels the payment (paid 10,000 / balance 15,200)');

assert.deepStrictEqual(buildSummary([]), { currency: 'BDT', totalInvoiced: 0, totalPaid: 0, totalOutstanding: 0 });
console.log('PASS  empty list gives zeros');

console.log('\nAll invoice report tests passed.');
