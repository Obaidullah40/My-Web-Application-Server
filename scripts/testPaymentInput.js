// Run: node scripts/testPaymentInput.js
// Tests payment input checking and the payment rules with the spec example.
// No database needed.
const assert = require('assert');
const { parsePaymentInput, parseReverseInput } = require('../src/validators/paymentInput');
const { assertCanAddPayment, getPaymentType, buildReversalData } = require('../src/services/paymentRules');
const { calculatePaymentSummary, deriveInvoiceStatus } = require('../src/services/invoiceCalc');

const INVOICE_ID = '64b7f0f2a1b2c3d4e5f60718';
const valid = { invoiceId: INVOICE_ID, amount: 10000, paymentDate: '2026-07-02', method: 'cash' };

function rejects(fn, pattern, label) {
  assert.throws(fn, pattern, label);
  console.log(`PASS  rejected: ${label}`);
}

// --- Input checking ---
const parsed = parsePaymentInput({ ...valid, clientId: 'x', projectId: 'y', reversalOf: 'z' }, { mode: 'create' });
assert.strictEqual(parsed.amount, 10000);
assert.strictEqual(parsed.clientId, undefined);
assert.strictEqual(parsed.projectId, undefined);
assert.strictEqual(parsed.reversalOf, undefined);
console.log('PASS  valid payment accepted; clientId, projectId, reversalOf from the browser are ignored');

assert.strictEqual(parsePaymentInput({ ...valid, amount: '5200.50' }).amount, 5200.5);
console.log('PASS  amount sent as text is converted');

rejects(() => parsePaymentInput({ ...valid, amount: 0 }), /greater than 0/, 'amount zero');
rejects(() => parsePaymentInput({ ...valid, amount: -500 }), /greater than 0/, 'negative amount');
rejects(() => parsePaymentInput({ ...valid, amount: 'abc' }), /number/, 'amount not a number');
rejects(() => parsePaymentInput({ ...valid, amount: '' }), /number/, 'empty amount');
rejects(() => parsePaymentInput({ ...valid, amount: 10.005 }), /2 decimal/, 'three decimal places');
rejects(() => parsePaymentInput({ ...valid, amount: 1e12 }), /too large/, 'huge amount');
rejects(() => parsePaymentInput({ ...valid, method: 'bitcoin' }), /method/, 'unknown method');
rejects(() => parsePaymentInput({ ...valid, method: undefined }), /method is required/, 'missing method');
rejects(() => parsePaymentInput({ ...valid, paymentDate: 'tomorrow-ish' }), /valid date/, 'bad date');
rejects(() => parsePaymentInput({ ...valid, paymentDate: undefined }), /date is required/, 'missing date');
rejects(() => parsePaymentInput({ ...valid, invoiceId: 'abc' }), /Invoice is required/, 'bad invoice id');
rejects(() => parsePaymentInput({ ...valid, invoiceId: { $ne: null } }), /Invoice is required/, 'object instead of invoice id');
rejects(() => parsePaymentInput({ ...valid, reference: { a: 1 } }), /Invalid value/, 'reference not text');

// --- Updates can never change the amount or the invoice ---
const updated = parsePaymentInput({ amount: 999999, invoiceId: INVOICE_ID, note: 'checked' }, { mode: 'update' });
assert.deepStrictEqual(updated, { note: 'checked' });
assert.deepStrictEqual(parsePaymentInput({}, { mode: 'update' }), {});
console.log('PASS  update ignores amount and invoiceId');

assert.deepStrictEqual(parseReverseInput({}), { note: '' });
assert.strictEqual(parseReverseInput({ note: ' wrong entry ' }).note, 'wrong entry');
rejects(() => parseReverseInput({ note: 5 }), /Invalid value/, 'reverse note not text');

// --- The spec example: invoice 25,200 with installments ---
const total = 25200;
let payments = [];

assertCanAddPayment({ invoiceStatus: 'sent', total, payments, amount: 10000 });
payments.push({ amount: 10000 });
assertCanAddPayment({ invoiceStatus: 'sent', total, payments, amount: 10000 });
payments.push({ amount: 10000 });

let summary = calculatePaymentSummary(total, payments);
assert.strictEqual(summary.totalPaid, 20000);
assert.strictEqual(summary.balanceDue, 5200);
const future = new Date(Date.now() + 30 * 86400000);
assert.strictEqual(deriveInvoiceStatus({ status: 'sent', total, totalPaid: 20000, dueDate: future }), 'partially_paid');
console.log('PASS  two payments: paid 20,000, balance 5,200, partially_paid');

rejects(
  () => assertCanAddPayment({ invoiceStatus: 'sent', total, payments, amount: 5200.01 }),
  /more than the balance/,
  'overpayment by 0.01'
);
assertCanAddPayment({ invoiceStatus: 'sent', total, payments, amount: 5200 });
payments.push({ amount: 5200 });
summary = calculatePaymentSummary(total, payments);
assert.strictEqual(summary.balanceDue, 0);
assert.strictEqual(deriveInvoiceStatus({ status: 'sent', total, totalPaid: summary.totalPaid, dueDate: future }), 'paid');
console.log('PASS  third payment of 5,200 makes the invoice paid');

rejects(
  () => assertCanAddPayment({ invoiceStatus: 'sent', total, payments, amount: 1 }),
  /more than the balance/,
  'any payment on a fully paid invoice'
);
rejects(() => assertCanAddPayment({ invoiceStatus: 'draft', total, payments: [], amount: 100 }), /sent/, 'payment on a draft');
rejects(
  () => assertCanAddPayment({ invoiceStatus: 'cancelled', total, payments: [], amount: 100 }),
  /cancelled/,
  'payment on a cancelled invoice'
);

// --- Reversal: nothing is deleted, a negative entry is added ---
const original = {
  _id: 'pay3',
  invoiceId: 'inv1',
  clientId: 'cl1',
  projectId: 'pr1',
  amount: 5200,
  method: 'bank_transfer',
  reference: 'TRX-9',
};
const reversal = buildReversalData(original, { note: 'bounced', now: new Date('2026-09-20') });
assert.strictEqual(reversal.amount, -5200);
assert.strictEqual(reversal.reversalOf, 'pay3');
assert.strictEqual(reversal.invoiceId, 'inv1');
assert.strictEqual(reversal.note, 'bounced');
assert.strictEqual(buildReversalData(original).note, 'Payment reversed');

payments = [{ amount: 10000 }, { amount: 10000 }, { amount: 5200 }, { amount: reversal.amount }];
summary = calculatePaymentSummary(total, payments);
assert.strictEqual(summary.totalPaid, 20000);
assert.strictEqual(summary.balanceDue, 5200);
assert.strictEqual(deriveInvoiceStatus({ status: 'sent', total, totalPaid: 20000, dueDate: future }), 'partially_paid');
console.log('PASS  reversing the 5,200 payment brings the invoice back to partially_paid (balance 5,200)');

assert.strictEqual(getPaymentType({ amount: 5200 }), 'payment');
assert.strictEqual(getPaymentType({ amount: 5200, reversedAt: new Date() }), 'reversed');
assert.strictEqual(getPaymentType({ amount: -5200, reversalOf: 'pay3' }), 'reversal');
console.log('PASS  payment types (payment / reversed / reversal)');

console.log('\nAll payment tests passed.');
