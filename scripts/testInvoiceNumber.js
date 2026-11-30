// Run: node scripts/testInvoiceNumber.js
// Tests how invoice numbers are built from the prefix in Settings. No database needed.
const assert = require('assert');
const { DEFAULT_PREFIX, resolvePrefix, formatInvoiceNumber, sequenceOf } = require('../src/services/invoiceNumber');

const date = new Date('2026-03-15T00:00:00Z');

assert.strictEqual(DEFAULT_PREFIX, 'INV-{YYYY}-');
assert.strictEqual(resolvePrefix('', date), 'INV-2026-');
assert.strictEqual(resolvePrefix(undefined, date), 'INV-2026-');
assert.strictEqual(resolvePrefix('INV-{YYYY}-', new Date('2027-01-01T00:00:00Z')), 'INV-2027-');
assert.strictEqual(resolvePrefix('INV-2026-', new Date('2027-01-01T00:00:00Z')), 'INV-2026-');
assert.strictEqual(resolvePrefix('AB/{YYYY}/', date), 'AB/2026/');
console.log('PASS  prefix: default, fixed text and the {YYYY} year placeholder');

assert.strictEqual(formatInvoiceNumber('INV-2026-', 1), 'INV-2026-001');
assert.strictEqual(formatInvoiceNumber('INV-2026-', 42), 'INV-2026-042');
assert.strictEqual(formatInvoiceNumber('INV-2026-', 1234), 'INV-2026-1234');
assert.strictEqual(formatInvoiceNumber('AB/2026/', 7), 'AB/2026/007');
console.log('PASS  numbers are padded to 3 digits and grow past 999');

assert.strictEqual(sequenceOf('INV-2026-012', 'INV-2026-'), 12);
assert.strictEqual(sequenceOf('INV-2026-1234', 'INV-2026-'), 1234);
assert.strictEqual(sequenceOf('INV-2025-012', 'INV-2026-'), 0);
assert.strictEqual(sequenceOf('INV-2026-012-A', 'INV-2026-'), 0);
assert.strictEqual(sequenceOf('AB.2026.005', 'AB.2026.'), 5);
assert.strictEqual(sequenceOf('ABX2026X005', 'AB.2026.'), 0); // "." is not a wildcard
console.log('PASS  reading the number back from an existing invoice number');

console.log('\nAll invoice number tests passed.');
