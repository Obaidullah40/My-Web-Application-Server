// Run: node scripts/testProfileInput.js
// Tests the checks on the website profile saved from the admin panel. No database needed.
const assert = require('assert');
const { parseProfileInput } = require('../src/validators/profileInput');

const good = {
  name: ' Md Obaidullah ',
  role: 'Frontend Developer',
  email: 'hello@example.com',
  whatsapp: '8801838113030',
  resumeUrl: '/Resume.pdf',
  photo: 'https://example.com/me.jpg',
  socials: [{ label: 'GitHub', href: 'https://github.com/Obaidullah40' }, { label: '', href: '' }],
  about: ['First paragraph.', '   ', 'Second paragraph.'],
  stats: [{ value: '3+', label: 'Projects', hint: 'Real work' }, { value: '', label: '' }],
};

const parsed = parseProfileInput({ ...good, key: 'other', secret: 'x' });
assert.strictEqual(parsed.name, 'Md Obaidullah');
assert.strictEqual(parsed.key, undefined);
assert.strictEqual(parsed.secret, undefined);
assert.strictEqual(parsed.socials.length, 1); // empty row dropped
assert.deepStrictEqual(parsed.about, ['First paragraph.', 'Second paragraph.']); // empty paragraph dropped
assert.strictEqual(parsed.stats.length, 1);
assert.strictEqual(parsed.stats[0].hint, 'Real work');
console.log('PASS  valid profile accepted; empty rows and paragraphs dropped; unknown fields ignored');

assert.deepStrictEqual(parseProfileInput({}), {});
assert.strictEqual(parseProfileInput({ photo: '' }).photo, '');
console.log('PASS  empty body and clearing a field');

const rejects = (body, pattern, label) => {
  assert.throws(() => parseProfileInput(body), pattern, label);
  console.log(`PASS  rejected: ${label}`);
};
rejects({ name: 5 }, /Invalid value/, 'name not text');
rejects({ intro: 'x'.repeat(601) }, /too long/, 'intro too long');
rejects({ email: 'nope' }, /not valid/, 'bad email');
rejects({ whatsapp: '+880 1838 113030' }, /digits only/, 'whatsapp with plus and spaces');
rejects({ whatsapp: '123' }, /digits only/, 'whatsapp too short');
rejects({ resumeUrl: 'javascript:alert(1)' }, /start with/, 'script link as resume');
rejects({ photo: 'ftp://x.com/a.jpg' }, /start with/, 'ftp link as photo');
rejects({ socials: 'github' }, /list/, 'socials not a list');
rejects({ socials: [{ label: 'X', href: 'javascript:alert(1)' }] }, /https/, 'script link as social link');
rejects({ socials: [{ label: '', href: 'https://x.com' }] }, /name and an address/, 'social link without a name');
rejects({ socials: Array.from({ length: 11 }, () => ({ label: 'a', href: 'https://a.com' })) }, /at most 10/, 'too many social links');
rejects({ about: Array.from({ length: 7 }, () => 'text') }, /at most 6/, 'too many paragraphs');
rejects({ about: ['x'.repeat(1501)] }, /too long/, 'paragraph too long');
rejects({ stats: [{ value: '3+', label: '' }, { value: '', label: 'x' }] }, /value and a label/, 'stat missing part');
rejects({ stats: Array.from({ length: 5 }, () => ({ value: '1', label: 'a' })) }, /at most 4/, 'too many stats');

console.log('\nAll profile input tests passed.');
