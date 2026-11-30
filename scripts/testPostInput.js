// Run: node scripts/testPostInput.js
// Tests the checks on blog posts and the summary / reading-time helpers. No database needed.
const assert = require('assert');
const { parsePostInput } = require('../src/validators/postInput');
const { makeExcerpt, markdownToPlainText, readingMinutes } = require('../src/services/postText');
const { stateOf } = require('../src/controllers/post.controller');

const CLOUD = 'mycloud';
const IMG = 'https://res.cloudinary.com/mycloud/image/upload/v1/devledger/blog/a.png';
const NOW = new Date('2026-11-30T10:00:00Z');
const parse = (body, options = {}) => parsePostInput(body, { cloudName: CLOUD, now: NOW, ...options });

// --- a full, valid post ---
const parsed = parse({
  title: '  My First Post ',
  excerpt: ' Short summary ',
  content: '# Hello\n\nSome **text**.\n\n',
  coverImage: IMG,
  coverAlt: 'A desk',
  tags: ['Next.js', ' next.js', 'React', '', 'Career  Tips'],
  status: 'draft',
  hack: 'x',
});
assert.strictEqual(parsed.title, 'My First Post');
assert.strictEqual(parsed.slug, 'my-first-post');
assert.strictEqual(parsed.excerpt, 'Short summary');
assert.strictEqual(parsed.content, '# Hello\n\nSome **text**.');
assert.deepStrictEqual(parsed.tags, ['Next.js', 'React', 'Career Tips']);
assert.strictEqual(parsed.status, 'draft');
assert.strictEqual(parsed.publishedAt, undefined);
assert.strictEqual(parsed.hack, undefined);
console.log('PASS  valid draft accepted and cleaned; duplicate tags dropped; unknown fields ignored');

// --- slugs ---
assert.strictEqual(parse({ title: 'বাংলায় প্রথম লেখা' }).slug, `post-${NOW.getTime().toString(36)}`);
assert.strictEqual(parse({ title: 'A', slug: 'Custom-Slug' }).slug, 'custom-slug');
console.log('PASS  Bangla title gets a generated address; custom slug kept');

// --- publishing and scheduling ---
assert.deepStrictEqual(parse({ title: 'A', status: 'published' }).publishedAt, NOW);
const future = parse({ title: 'A', status: 'published', publishedAt: '2027-01-01T03:00:00.000Z' });
assert.strictEqual(future.publishedAt.toISOString(), '2027-01-01T03:00:00.000Z');
assert.strictEqual(stateOf(future, NOW), 'scheduled');
assert.strictEqual(stateOf({ status: 'published', publishedAt: NOW }, NOW), 'published');
assert.strictEqual(stateOf({ status: 'draft', publishedAt: NOW }, NOW), 'draft');
console.log('PASS  publish without a date = now; a future date = scheduled');

// partial updates look at the saved post
const savedDraft = { status: 'draft', publishedAt: null };
assert.deepStrictEqual(parse({ status: 'published' }, { partial: true, existing: savedDraft }), { status: 'published', publishedAt: NOW });
const savedPublished = { status: 'published', publishedAt: new Date('2026-01-01') };
assert.deepStrictEqual(parse({ title: 'New title' }, { partial: true, existing: savedPublished }), { title: 'New title' });
assert.deepStrictEqual(parse({ status: 'draft' }, { partial: true, existing: savedPublished }), { status: 'draft' });
assert.deepStrictEqual(
  parse({ publishedAt: null }, { partial: true, existing: savedPublished }),
  { publishedAt: NOW },
  'clearing the date of a published post sets it to now'
);
assert.deepStrictEqual(parse({}, { partial: true, existing: savedDraft }), {});
console.log('PASS  partial updates keep the saved date and status');

// --- rejections ---
const rejects = (body, pattern, label, options) => {
  assert.throws(() => parse(body, options), pattern, label);
  console.log(`PASS  rejected: ${label}`);
};
rejects({}, /Title is required/, 'no title');
rejects({ title: '   ' }, /Title is required/, 'blank title');
rejects({ title: 5 }, /Invalid value/, 'title not text');
rejects({ title: 'A', slug: 'Bad Slug!' }, /English letters, numbers and dashes/, 'bad slug');
rejects({ title: 'A', status: 'live' }, /draft or published/, 'unknown status');
rejects({ title: 'A', publishedAt: 'tomorrow' }, /not valid/, 'date that is not a date');
rejects({ title: 'A', publishedAt: '1990-01-01' }, /between 2000 and 2100/, 'date too far back');
rejects({ title: 'A', publishedAt: 123 }, /not valid/, 'date as a number');
rejects({ title: 'A', coverImage: 'https://evil.example.com/a.png' }, /Cloudinary/, 'cover from another website');
rejects({ title: 'A', coverImage: IMG }, /Cloudinary/, 'cover when Cloudinary is not set up', { cloudName: '' });
rejects({ title: 'A', tags: 'one' }, /must be a list/, 'tags not a list');
rejects({ title: 'A', tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }, /at most 10/, 'too many tags');
rejects({ title: 'A', tags: ['x'.repeat(31)] }, /too long/, 'tag too long');
rejects({ title: 'A', tags: ['a/b'] }, /cannot contain/, 'tag with a slash');
rejects({ title: 'A', content: 'x'.repeat(100001) }, /too long/, 'text too long');
rejects({ title: 'A', excerpt: 'x'.repeat(301) }, /too long/, 'summary too long');

// --- plain text, summary, reading time ---
assert.strictEqual(
  markdownToPlainText('## Hello **world**\n\n- one\n- [two](https://x.com)\n\n```js\nconst a = 1;\n```\n\n> quote `code`'),
  'Hello world one two quote code'
);
assert.strictEqual(markdownToPlainText('[bad](javascript:alert(1)) and <https://x.org> <b>hi</b>'), 'bad and https://x.org hi');
assert.strictEqual(makeExcerpt('Short text.'), 'Short text.');
const long = makeExcerpt('word '.repeat(100), 50);
assert.ok(long.length <= 51 && long.endsWith('…'), long);
assert.strictEqual(readingMinutes(''), 1);
assert.strictEqual(readingMinutes('word '.repeat(1000)), 5);
assert.strictEqual(readingMinutes('বাংলা '.repeat(400)), 2);
console.log('PASS  plain text, summary and reading time');

console.log('\nAll blog post tests passed.');
