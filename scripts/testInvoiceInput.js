// Run: node scripts/testInvoiceInput.js
// Tests that invoice input is checked strictly and that the client can never
// set money totals or the invoice number. No database needed.
const assert = require('assert');
const { parseInvoiceInput, checkInvoiceDates } = require('../src/validators/invoiceInput');
const { calculateInvoiceTotals } = require('../src/services/invoiceCalc');

const ID1 = '64b7f0f2a1b2c3d4e5f60718';
const ID2 = '64b7f0f2a1b2c3d4e5f60719';

const valid = {
  clientId: ID1,
  projectId: ID2,
  issueDate: '2026-07-02',
  dueDate: '2026-08-02',
  currency: 'bdt',
  items: [
    { description: 'Website Design & Development', quantity: 1, rate: 25000 },
    { description: 'Domain Registration', quantity: '2', rate: '1350' },
  ],
  discount: 2500,
  // things a browser must never be able to set:
  total: 1,
  subtotal: 1,
  invoiceNumber: 'HACKED-001',
  status: 'sent',
};

function rejects(body, pattern, label, options) {
  assert.throws(() => parseInvoiceInput(body, options), pattern, label);
  console.log(`PASS  rejected: ${label}`);
}

// 1. A good invoice is accepted and cleaned
const parsed = parseInvoiceInput(valid);
assert.strictEqual(parsed.currency, 'BDT');
assert.strictEqual(parsed.items[1].quantity, 2);
assert.strictEqual(parsed.items[1].rate, 1350);
assert.strictEqual(parsed.status, 'sent');
console.log('PASS  valid invoice accepted and cleaned');

// 2. Totals and invoice number sent by the client are ignored
assert.strictEqual(parsed.total, undefined);
assert.strictEqual(parsed.subtotal, undefined);
assert.strictEqual(parsed.invoiceNumber, undefined);
console.log('PASS  total, subtotal and invoiceNumber from the client are ignored');

// 3. The server calculates the real total from the spec example
assert.strictEqual(calculateInvoiceTotals(parsed).total, 25200);
console.log('PASS  server total = 25,200');

// 4. Bad input is rejected
rejects({ ...valid, items: [] }, /at least one/, 'no items');
rejects({ ...valid, items: 'abc' }, /at least one/, 'items not a list');
rejects({ ...valid, items: [{ description: '', quantity: 1, rate: 10 }] }, /description/, 'empty item description');
rejects({ ...valid, items: [{ description: 'x', quantity: 0, rate: 10 }] }, /greater than 0/, 'quantity zero');
rejects({ ...valid, items: [{ description: 'x', quantity: 'abc', rate: 10 }] }, /number/, 'quantity not a number');
rejects({ ...valid, items: [{ description: 'x', quantity: 1, rate: -5 }] }, /less than 0/, 'negative rate');
rejects({ ...valid, items: [{ description: 'x', quantity: 1, rate: '' }] }, /number/, 'empty rate');
rejects({ ...valid, discount: -1 }, /less than 0/, 'negative discount');
rejects({ ...valid, tax: 'abc' }, /number/, 'tax not a number');
rejects({ ...valid, additionalCharge: Infinity }, /number/, 'infinite additional charge');
rejects({ ...valid, currency: 'TAKA' }, /3-letter/, 'bad currency');
rejects({ ...valid, clientId: 'abc' }, /Client is not valid/, 'bad client id');
rejects({ ...valid, projectId: { $ne: null } }, /Project is not valid/, 'object instead of project id');
rejects({ ...valid, status: 'paid' }, /draft, sent or cancelled/, 'status paid set by hand');
rejects({ ...valid, status: 'overdue' }, /draft, sent or cancelled/, 'status overdue set by hand');
rejects({ ...valid, notes: { a: 1 } }, /Invalid value/, 'notes not text');
rejects({ ...valid, issueDate: 'not a date' }, /valid date/, 'bad issue date');
rejects({ ...valid, clientId: undefined }, /Client is required/, 'missing client on create');
rejects({ ...valid, projectId: undefined }, /Project is required/, 'missing project on create');
rejects({ ...valid, items: undefined }, /at least one/, 'missing items on create');
rejects({ ...valid, items: [{ description: 'x', quantity: 1e12, rate: 1 }] }, /too large/, 'huge quantity');

// 5. Partial updates (editing an existing invoice)
assert.deepStrictEqual(parseInvoiceInput({ status: 'sent' }, { partial: true }), { status: 'sent' });
assert.deepStrictEqual(parseInvoiceInput({}, { partial: true }), {});
assert.strictEqual(parseInvoiceInput({ dueDate: '' }, { partial: true }).dueDate, null);
console.log('PASS  partial updates (status only, empty, clear due date)');

// 6. Dates
assert.throws(() => checkInvoiceDates(new Date('2026-08-02'), new Date('2026-07-02')), /Due date/);
checkInvoiceDates(new Date('2026-07-02'), new Date('2026-08-02'));
checkInvoiceDates(new Date('2026-07-02'), null);
console.log('PASS  due date before issue date is rejected');

// 7. Discount bigger than the invoice is caught by the calculator
assert.throws(
  () => calculateInvoiceTotals({ ...parseInvoiceInput({ ...valid, discount: 99999 }) }),
  /Discount/
);
console.log('PASS  discount bigger than invoice is rejected');

// 8. Items priced in US dollars
const usdBody = {
  ...valid,
  discount: 0,
  items: [
    { description: 'Website', quantity: 1, rate: 25000 },
    { description: 'Domain registration', quantity: 1, usdAmount: '12.50', exchangeRate: '122', rate: 1 },
  ],
};
const usdParsed = parseInvoiceInput(usdBody);
assert.strictEqual(usdParsed.items[1].rate, 1525); // 12.5 x 122, the rate sent by the browser is ignored
assert.strictEqual(usdParsed.items[1].usdAmount, 12.5);
assert.strictEqual(calculateInvoiceTotals(usdParsed).total, 26525);
console.log('PASS  dollar item converted to taka by the server (USD 12.50 @ 122 = 1,525)');

const usdItem = (extra) => ({ ...valid, items: [{ description: 'Hosting', quantity: 1, usdAmount: 10, exchangeRate: 120, ...extra }] });
rejects(usdItem({ exchangeRate: undefined }), /exchange rate/, 'USD price without exchange rate');
rejects(usdItem({ exchangeRate: 0 }), /greater than 0/, 'exchange rate zero');
rejects(usdItem({ usdAmount: -5 }), /greater than 0/, 'negative USD price');
rejects(usdItem({ usdAmount: 10.123 }), /2 decimal/, 'USD price with 3 decimals');
rejects(usdItem({ exchangeRate: 122.12345 }), /4 decimal/, 'exchange rate with 5 decimals');
rejects(usdItem({ usdAmount: 'abc' }), /number/, 'USD price not a number');

// 9. Several projects, item types, domain charge, percentage discount
const ID3 = '64b7f0f2a1b2c3d4e5f6071a';
const multi = parseInvoiceInput({
  ...valid,
  discount: 0,
  discountPercent: '10',
  projectId: undefined,
  projectIds: [ID2, ID3, ID2.toUpperCase()], // duplicate is removed
  items: [
    { description: 'Website', itemType: 'project', projectId: ID2, quantity: 1, rate: 25000 },
    { description: 'Domain', itemType: 'domain', projectId: ID3, quantity: 1, usdAmount: 12, exchangeRate: 122.5, extraChargeUsd: '2' },
  ],
});
assert.deepStrictEqual(multi.projectIds, [ID2, ID3]);
assert.strictEqual(multi.projectId, ID2); // first = main project
assert.strictEqual(multi.discountPercent, 10);
assert.strictEqual(multi.items[0].itemType, 'project');
assert.strictEqual(multi.items[1].extraChargeUsd, 2);
assert.strictEqual(multi.items[1].rate, 1715);
console.log('PASS  several projects, item types, domain charge and percentage accepted');

assert.strictEqual(parseInvoiceInput({ ...valid }).projectIds.length, 1);
assert.strictEqual(parseInvoiceInput({ ...valid }).items[0].itemType, 'other');
console.log('PASS  a single projectId still works; items default to type other');

rejects({ ...valid, projectIds: [] }, /at least one project/, 'empty project list');
rejects({ ...valid, projectIds: [ID2, 'abc'] }, /Project is not valid/, 'bad project id in the list');
rejects({ ...valid, projectIds: 'abc' }, /at least one project/, 'project list not a list');
rejects({ ...valid, projectIds: Array.from({ length: 21 }, (_, i) => ID2.slice(0, 22) + String(10 + i)) }, /at most 20/, 'too many projects');
rejects({ ...valid, discountPercent: 101 }, /more than 100/, 'discount over 100 percent');
rejects({ ...valid, discountPercent: -5 }, /less than 0/, 'negative discount percent');
rejects({ ...valid, discountPercent: 'abc' }, /number/, 'discount percent not a number');
rejects({ ...valid, discountPercent: 10.123 }, /2 decimal/, 'discount percent with 3 decimals');
rejects({ ...valid, items: [{ description: 'x', itemType: 'gift', quantity: 1, rate: 5 }] }, /type is not valid/, 'unknown item type');
rejects({ ...valid, items: [{ description: 'x', projectId: 'zzz', quantity: 1, rate: 5 }] }, /project is not valid/, 'bad project id on an item');
rejects({ ...valid, items: [{ description: 'x', quantity: 1, rate: 5, extraChargeUsd: 2 }] }, /needs a USD price/, 'extra charge without USD price');
rejects(usdItem({ extraChargeUsd: -1 }), /less than 0/, 'negative extra charge');
rejects(usdItem({ extraChargeUsd: 1.234 }), /2 decimal/, 'extra charge with 3 decimals');

// 10. Item details
const detailed = parseInvoiceInput({
  ...valid,
  items: [
    { description: 'Website', details: '  Technologies: Next.js, MongoDB  ', quantity: 1, rate: 100 },
    { description: 'Hosting', details: '', quantity: 1, rate: 5 },
  ],
});
assert.strictEqual(detailed.items[0].details, 'Technologies: Next.js, MongoDB');
assert.strictEqual(detailed.items[1].details, undefined);
rejects({ ...valid, items: [{ description: 'x', details: { a: 1 }, quantity: 1, rate: 5 }] }, /Invalid value/, 'details not text');
rejects({ ...valid, items: [{ description: 'x', details: 'y'.repeat(501), quantity: 1, rate: 5 }] }, /too long/, 'details too long');
console.log('PASS  item details trimmed, empty ones dropped, bad ones rejected');

console.log('\nAll invoice input tests passed.');
