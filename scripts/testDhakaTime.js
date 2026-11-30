// Run: node scripts/testDhakaTime.js
// Dates, months and overdue follow Bangladesh time (UTC+6), whatever the server's time zone.
const assert = require('assert');
const { dhakaParts, dhakaToday, endOfDhakaDay } = require('../src/utils/dhakaTime');
const { deriveInvoiceStatus } = require('../src/services/invoiceCalc');
const { buildReversalData } = require('../src/services/paymentRules');

// 1 January 00:30 in Dhaka is still 31 December in UTC
const newYearDhaka = new Date('2026-12-31T18:30:00Z');
assert.deepStrictEqual(dhakaParts(newYearDhaka), { year: 2027, month: 1, day: 1 });
assert.strictEqual(dhakaToday(newYearDhaka).toISOString(), '2027-01-01T00:00:00.000Z');
// a typed date (midnight UTC) stays on its own day
assert.deepStrictEqual(dhakaParts(new Date('2026-07-02')), { year: 2026, month: 7, day: 2 });
console.log('PASS  Dhaka calendar day, month and year');

// due 10 July: still due at 23:59 Dhaka time, overdue one minute after midnight
const due = new Date('2026-07-10');
assert.strictEqual(endOfDhakaDay(due).toISOString(), '2026-07-10T17:59:59.999Z');
const base = { status: 'sent', total: 1000, totalPaid: 0, dueDate: due };
assert.strictEqual(deriveInvoiceStatus({ ...base, now: new Date('2026-07-10T17:59:00Z') }), 'sent');
assert.strictEqual(deriveInvoiceStatus({ ...base, now: new Date('2026-07-10T18:01:00Z') }), 'overdue');
console.log('PASS  overdue starts after the due day ends in Dhaka');

// an invoice with a 0 total is not "paid" when nothing was received
assert.strictEqual(deriveInvoiceStatus({ status: 'sent', total: 0, totalPaid: 0 }), 'sent');
assert.strictEqual(deriveInvoiceStatus({ status: 'unpaid', total: 0, totalPaid: 0 }), 'unpaid');
assert.strictEqual(deriveInvoiceStatus({ status: 'sent', total: 500, totalPaid: 500 }), 'paid');
console.log('PASS  a 0 total is never automatically paid');

// a reversal made at 01:00 on 1 August in Dhaka is dated 1 August
const reversal = buildReversalData(
  { _id: 'p1', invoiceId: 'i', clientId: 'c', projectId: 'pr', amount: 100, method: 'cash' },
  { now: new Date('2026-07-31T19:00:00Z') }
);
assert.strictEqual(reversal.paymentDate.toISOString(), '2026-08-01T00:00:00.000Z');
console.log('PASS  reversal date is today in Dhaka');

console.log('\nAll Dhaka time tests passed.');
