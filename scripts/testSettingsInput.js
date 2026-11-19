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

console.log('\nAll settings input tests passed.');
