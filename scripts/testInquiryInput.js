// Run: node scripts/testInquiryInput.js
// Tests the checks on messages from the public contact form. No database needed.
const assert = require('assert');
const { parseInquiryInput, parseInquiryUpdate, isSpam, spamReason, inquirySource } = require('../src/validators/inquiryInput');

const good = {
  name: '  Rahim Uddin ',
  email: 'Rahim@Example.com',
  phone: '+880 1700-000000',
  service: 'Next.js & SEO Sites',
  message: '  I need a company website with a blog.  ',
};

const parsed = parseInquiryInput({ ...good, status: 'converted', isRead: true, isImportant: true, source: 'hack' });
assert.strictEqual(parsed.name, 'Rahim Uddin');
assert.strictEqual(parsed.message, 'I need a company website with a blog.');
assert.strictEqual(parsed.service, 'Next.js & SEO Sites');
assert.strictEqual(parsed.status, undefined);
assert.strictEqual(parsed.isRead, undefined);
assert.strictEqual(parsed.isImportant, undefined);
assert.strictEqual(parsed.source, undefined);
console.log('PASS  valid message accepted and cleaned; status, flags and source from a visitor are ignored');

assert.strictEqual(parseInquiryInput({ name: 'A', email: 'a@b.com', message: 'Hello there' }).phone, undefined);
assert.strictEqual(parseInquiryInput({ name: 'A', phone: '01700000000', message: 'Hello there' }).email, undefined);
console.log('PASS  email only or phone only is enough');

const rejects = (body, pattern, label) => {
  assert.throws(() => parseInquiryInput(body), pattern, label);
  console.log(`PASS  rejected: ${label}`);
};
rejects({ ...good, name: '' }, /Name is required/, 'no name');
rejects({ ...good, name: 'x'.repeat(101) }, /too long/, 'name too long');
rejects({ ...good, message: '' }, /Message is required/, 'no message');
rejects({ ...good, message: 'Hi' }, /too short/, 'message too short');
rejects({ ...good, message: 'x'.repeat(3001) }, /too long/, 'message too long');
rejects({ ...good, email: 'not-an-email' }, /not valid/, 'bad email');
rejects({ ...good, phone: 'call me maybe' }, /not valid/, 'bad phone');
rejects({ name: 'A', message: 'Hello there' }, /email address or a phone/, 'no way to reply');
rejects({ ...good, name: { a: 1 } }, /Invalid value/, 'name is an object');
rejects({ ...good, message: ['x'] }, /Invalid value/, 'message is a list');
rejects({ ...good, service: 123 }, /Invalid value/, 'service is a number');

// quote page: budget and timeline are kept, and checked like other text
const quote = parseInquiryInput({ ...good, budget: ' $300 - $1,000 ', timeline: 'Within 1 month' });
assert.strictEqual(quote.budget, '$300 - $1,000');
assert.strictEqual(quote.timeline, 'Within 1 month');
assert.strictEqual(parseInquiryInput(good).timeline, undefined);
rejects({ ...good, timeline: 'x'.repeat(51) }, /too long/, 'timeline too long');
rejects({ ...good, budget: { min: 1 } }, /Invalid value/, 'budget is an object');
console.log('PASS  budget and timeline from the quote page are kept');

assert.strictEqual(inquirySource({ form: 'quote' }), 'quote page');
assert.strictEqual(inquirySource({ form: 'contact' }), 'website');
assert.strictEqual(inquirySource({}), 'website');
assert.strictEqual(inquirySource({ form: 'admin' }), 'website');
assert.strictEqual(inquirySource({ form: ['quote'] }), 'website');
assert.strictEqual(inquirySource({ form: 'constructor' }), 'website');
console.log('PASS  source is only ever website or quote page');

// hidden "website" field: bots fill it
assert.strictEqual(isSpam({ ...good, website: 'http://spam.example' }), true);
assert.strictEqual(isSpam({ ...good, trap: 'bot text' }), true);
assert.strictEqual(isSpam({ ...good, trap: '', elapsedMs: 5000 }), false);
assert.strictEqual(isSpam({ ...good, website: '', elapsedMs: 5000 }), false);
assert.strictEqual(isSpam({ ...good, elapsedMs: 5000 }), false);
console.log('PASS  hidden spam field detected');

// too fast: bots send the form at once, people need a few seconds
assert.strictEqual(spamReason({ ...good, elapsedMs: 500 }), 'sent too fast');
assert.strictEqual(spamReason({ ...good, elapsedMs: 1999 }), 'sent too fast');
assert.strictEqual(spamReason({ ...good, elapsedMs: 2000 }), '');
assert.strictEqual(spamReason({ ...good, elapsedMs: 45000 }), '');
assert.strictEqual(spamReason(good), 'no form timing');                          // posted straight to the API
assert.strictEqual(spamReason({ ...good, elapsedMs: 'fast' }), 'no form timing');  // junk values are flagged
assert.strictEqual(spamReason({ ...good, elapsedMs: -5 }), 'no form timing');
assert.strictEqual(isSpam({ ...good, elapsedMs: 300 }), true);
console.log('PASS  a form sent in under 2 seconds is flagged; normal timing and missing timing are not');

// admin changes
assert.deepStrictEqual(parseInquiryUpdate({ status: 'contacted', isRead: true }), { status: 'contacted', isRead: true });
assert.deepStrictEqual(parseInquiryUpdate({ name: 'hack', message: 'hack' }), {});
assert.deepStrictEqual(parseInquiryUpdate({ isSpam: false }), { isSpam: false });
assert.throws(() => parseInquiryUpdate({ isSpam: 'no' }), /true or false/);
assert.throws(() => parseInquiryUpdate({ status: 'deleted' }), /Status is not valid/);
assert.throws(() => parseInquiryUpdate({ isRead: 'yes' }), /true or false/);
assert.throws(() => parseInquiryUpdate({ isImportant: 1 }), /true or false/);
console.log('PASS  admin can change only status, read and important');

console.log('\nAll inquiry input tests passed.');
