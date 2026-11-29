// Run: node scripts/testInvoiceCalc.js
// Tests the invoice/payment math with the real example from the spec. No database needed.
const assert = require('assert');
const {
  calculateInvoiceTotals,
  calculatePaymentSummary,
  deriveInvoiceStatus,
} = require('../src/services/invoiceCalc');

const items = [
  { description: 'Website Design & Development', quantity: 1, rate: 25000 },
  { description: 'Domain Registration', quantity: 2, rate: 1350 },
];

// 25,000 + 2,700 = 27,700 - 2,500 discount = 25,200
const totals = calculateInvoiceTotals({ items, discount: 2500 });
assert.strictEqual(totals.subtotal, 27700);
assert.strictEqual(totals.total, 25200);
console.log('PASS  invoice total = 25,200');

const payments = [{ amount: 10000 }, { amount: 10000 }];
let summary = calculatePaymentSummary(totals.total, payments);
assert.strictEqual(summary.totalPaid, 20000);
assert.strictEqual(summary.balanceDue, 5200);
console.log('PASS  paid 20,000 / balance 5,200');

const future = new Date(Date.now() + 30 * 86400000);
const past = new Date(Date.now() - 30 * 86400000);

assert.strictEqual(
  deriveInvoiceStatus({ status: 'sent', total: 25200, totalPaid: 20000, dueDate: future }),
  'partially_paid'
);
console.log('PASS  status = partially_paid');

summary = calculatePaymentSummary(totals.total, [...payments, { amount: 5200 }]);
assert.strictEqual(summary.balanceDue, 0);
assert.strictEqual(
  deriveInvoiceStatus({ status: 'sent', total: 25200, totalPaid: summary.totalPaid, dueDate: past }),
  'paid'
);
console.log('PASS  after 3rd payment (5,200) status = paid');

assert.strictEqual(
  deriveInvoiceStatus({ status: 'sent', total: 25200, totalPaid: 0, dueDate: future }),
  'sent'
);
assert.strictEqual(
  deriveInvoiceStatus({ status: 'sent', total: 25200, totalPaid: 0, dueDate: past }),
  'overdue'
);
assert.strictEqual(
  deriveInvoiceStatus({ status: 'sent', total: 25200, totalPaid: 5000, dueDate: past }),
  'overdue'
);
assert.strictEqual(
  deriveInvoiceStatus({ status: 'draft', total: 25200, totalPaid: 0, dueDate: past }),
  'draft'
);
assert.strictEqual(
  deriveInvoiceStatus({ status: 'cancelled', total: 25200, totalPaid: 0, dueDate: past }),
  'cancelled'
);
console.log('PASS  overdue / draft / cancelled rules');

assert.throws(() => calculateInvoiceTotals({ items, discount: 99999 }), /Discount/);
console.log('PASS  too-large discount is rejected');

assert.strictEqual(
  calculateInvoiceTotals({ items: [{ description: 'x', quantity: 3, rate: 0.1 }] }).total,
  0.3
);
console.log('PASS  decimal rounding (3 x 0.1 = 0.3)');

// Items bought in US dollars: taka rate = dollar price x exchange rate
const usdTotals = calculateInvoiceTotals({
  items: [
    { description: 'Website', quantity: 1, rate: 25000 },
    { description: 'Domain (USD)', quantity: 2, usdAmount: 12, exchangeRate: 122.5, rate: 1 }, // client rate ignored
  ],
});
assert.strictEqual(usdTotals.items[1].rate, 1470);
assert.strictEqual(usdTotals.items[1].amount, 2940);
assert.strictEqual(usdTotals.items[1].usdAmount, 12);
assert.strictEqual(usdTotals.items[1].exchangeRate, 122.5);
assert.strictEqual(usdTotals.items[0].usdAmount, undefined);
assert.strictEqual(usdTotals.total, 27940);
console.log('PASS  dollar item: 2 x (USD 12 @ 122.5) = 2,940; total 27,940');

// Domain with an extra charge in dollars: (12 + 2) x 122.5 = 1,715
const domain = calculateInvoiceTotals({
  items: [{ description: 'Domain', itemType: 'domain', quantity: 1, usdAmount: 12, exchangeRate: 122.5, extraChargeUsd: 2 }],
});
assert.strictEqual(domain.items[0].rate, 1715);
assert.strictEqual(domain.items[0].extraChargeUsd, 2);
assert.strictEqual(domain.total, 1715);
console.log('PASS  domain with extra charge: (USD 12 + USD 2) @ 122.5 = 1,715');

// Percentage discount applies to the project price only
const mixed = [
  { description: 'Corporate Website', itemType: 'project', quantity: 1, rate: 25000 },
  { description: 'Domain', itemType: 'domain', quantity: 1, usdAmount: 12, exchangeRate: 122.5, extraChargeUsd: 2 },
  { description: 'Hosting', itemType: 'hosting', quantity: 1, usdAmount: 40, exchangeRate: 122.5 },
];
const withPercent = calculateInvoiceTotals({ items: mixed, discountPercent: 10, discount: 99999 /* ignored */ });
assert.strictEqual(withPercent.projectSubtotal, 25000);
assert.strictEqual(withPercent.discount, 2500); // 10% of 25,000 only, not of domain or hosting
assert.strictEqual(withPercent.subtotal, 25000 + 1715 + 4900);
assert.strictEqual(withPercent.total, 25000 + 1715 + 4900 - 2500);
console.log('PASS  10% discount = 2,500 (project price only; domain and hosting not discounted)');

assert.strictEqual(calculateInvoiceTotals({ items: mixed, discountPercent: 7.5 }).discount, 1875);
assert.strictEqual(calculateInvoiceTotals({ items: mixed, discountPercent: 100 }).discount, 25000);
assert.strictEqual(calculateInvoiceTotals({ items: mixed, discount: 500 }).discount, 500);
console.log('PASS  7.5%, 100% and a fixed discount');

assert.throws(() => calculateInvoiceTotals({ items: mixed, discountPercent: 101 }), /between 0 and 100/);
assert.throws(() => calculateInvoiceTotals({ items: mixed, discountPercent: -1 }), /between 0 and 100/);
assert.throws(
  () => calculateInvoiceTotals({ items: [mixed[1], mixed[2]], discountPercent: 10 }),
  /project price/
);
console.log('PASS  bad percentages and a percentage discount without a project item are rejected');

// Two projects on one invoice
const two = calculateInvoiceTotals({
  items: [
    { description: 'Website', itemType: 'project', projectId: 'A', quantity: 1, rate: 30000 },
    { description: 'App', itemType: 'project', projectId: 'B', quantity: 1, rate: 20000 },
  ],
  discountPercent: 10,
});
assert.strictEqual(two.discount, 5000);
assert.strictEqual(two.total, 45000);
assert.strictEqual(two.items[1].projectId, 'B');
console.log('PASS  two projects, 10% on both project prices = 5,000');

// Details (for example technologies) are kept on the item
const withDetails = calculateInvoiceTotals({
  items: [{ description: 'Corporate Website', itemType: 'project', details: 'Technologies: Next.js, Node.js', quantity: 1, rate: 100 },
          { description: 'No details', quantity: 1, rate: 5 }],
});
assert.strictEqual(withDetails.items[0].details, 'Technologies: Next.js, Node.js');
assert.strictEqual(withDetails.items[1].details, undefined);
console.log('PASS  item details are kept (and left out when empty)');

console.log('\nAll invoice calculation tests passed.');
