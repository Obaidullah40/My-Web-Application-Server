// Run: node scripts/testSettingsInput.js
// Tests that settings input is checked strictly. No database needed.
const assert = require('assert');
const { parseSettingsInput } = require('../src/validators/settingsInput');

const good = {
  businessName: '  Obaidullah Web Studio  ',
  address: 'Dhaka, Bangladesh',
  phone: '+880 1700 000000',
  email: 'hello@example.com',
  website: 'https://example.com',
  paymentInstructions: 'bKash: 01700000000',
  footerText: 'Thank you for your business',
};

const parsed = parseSettingsInput({ ...good, secret: 'x', key: 'other' });
assert.strictEqual(parsed.businessName, 'Obaidullah Web Studio');
assert.strictEqual(parsed.secret, undefined);
assert.strictEqual(parsed.key, undefined);
console.log('PASS  valid settings accepted, trimmed, unknown fields ignored');

assert.deepStrictEqual(parseSettingsInput({}), {});
assert.deepStrictEqual(parseSettingsInput({ phone: '' }), { phone: '' });
console.log('PASS  empty body and clearing a field');

const rejects = (body, pattern, label) => {
  assert.throws(() => parseSettingsInput(body), pattern, label);
  console.log(`PASS  rejected: ${label}`);
};
rejects({ businessName: 123 }, /Invalid value/, 'business name not text');
rejects({ address: { a: 1 } }, /Invalid value/, 'address is an object');
rejects({ email: 'not-an-email' }, /not valid/, 'bad email');
rejects({ businessName: 'x'.repeat(151) }, /too long/, 'business name too long');
rejects({ paymentInstructions: 'x'.repeat(1001) }, /too long/, 'payment instructions too long');

// Logo and colour
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
assert.strictEqual(parseSettingsInput({ logo: png, brandColor: '#1E40AF' }).logo, png);
assert.strictEqual(parseSettingsInput({ logo: '' }).logo, '');
rejects({ logo: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }, /PNG, JPG or WebP/, 'SVG logo');
rejects({ logo: 'https://example.com/logo.png' }, /PNG, JPG or WebP/, 'logo as a web address');
rejects({ logo: 'data:image/png;base64,' + 'A'.repeat(600000) }, /too long/, 'huge logo');
rejects({ brandColor: 'blue' }, /Colour/, 'colour name instead of hex');
rejects({ brandColor: '#12345' }, /Colour/, 'short hex colour');
console.log('PASS  logo and colour accepted or rejected correctly');

// Invoice defaults
const { parseNextInvoiceNumber } = require('../src/validators/settingsInput');
const invoice = parseSettingsInput({
  invoicePrefix: ' INV-{YYYY}- ',
  defaultCurrency: 'usd',
  defaultTerms: 'Payment within 7 days',
  defaultNotes: 'Thank you',
  defaultDueDays: '14',
});
assert.deepStrictEqual(invoice, {
  invoicePrefix: 'INV-{YYYY}-',
  defaultCurrency: 'USD',
  defaultTerms: 'Payment within 7 days',
  defaultNotes: 'Thank you',
  defaultDueDays: 14,
});
assert.strictEqual(parseSettingsInput({ invoicePrefix: 'AB/2026.' }).invoicePrefix, 'AB/2026.');
assert.strictEqual(parseSettingsInput({ defaultDueDays: '' }).defaultDueDays, null);
assert.strictEqual(parseSettingsInput({ defaultDueDays: 0 }).defaultDueDays, 0);
assert.strictEqual(parseSettingsInput({ defaultCurrency: '' }).defaultCurrency, '');
console.log('PASS  invoice defaults accepted and cleaned');

rejects({ invoicePrefix: 'INV 2026' }, /prefix/, 'prefix with a space');
rejects({ invoicePrefix: 'INV-{YY}-' }, /prefix/, 'unknown placeholder');
rejects({ invoicePrefix: '<b>' }, /prefix/, 'prefix with HTML');
rejects({ invoicePrefix: 'x'.repeat(21) }, /too long/, 'prefix too long');
rejects({ defaultCurrency: 'TAKA' }, /too long/, 'currency longer than 3');
rejects({ defaultCurrency: 'B1T' }, /3-letter/, 'currency with a digit');
rejects({ defaultDueDays: -1 }, /whole number/, 'negative due days');
rejects({ defaultDueDays: 2.5 }, /whole number/, 'due days with decimals');
rejects({ defaultDueDays: 366 }, /whole number/, 'due days over a year');
rejects({ defaultDueDays: true }, /whole number/, 'due days as true');

assert.strictEqual(parseNextInvoiceNumber({}), undefined);
assert.strictEqual(parseNextInvoiceNumber({ nextInvoiceNumber: '' }), undefined);
assert.strictEqual(parseNextInvoiceNumber({ nextInvoiceNumber: '25' }), 25);
assert.strictEqual(parseNextInvoiceNumber({ nextInvoiceNumber: 1 }), 1);
for (const bad of [0, -3, 1.5, 'abc', 1000000, [5]]) {
  assert.throws(() => parseNextInvoiceNumber({ nextInvoiceNumber: bad }), /whole number/, String(bad));
}
console.log('PASS  next invoice number must be a whole number from 1 to 999999');

console.log('\nAll settings input tests passed.');
