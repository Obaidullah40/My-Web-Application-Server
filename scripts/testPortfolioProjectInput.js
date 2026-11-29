// Run: node scripts/testPortfolioProjectInput.js
// Tests the checks on portfolio projects saved from the admin panel. No database needed.
const assert = require('assert');
const { parsePortfolioProjectInput, slugify } = require('../src/validators/portfolioProjectInput');

const CLOUD = 'mycloud';
const IMG = 'https://res.cloudinary.com/mycloud/image/upload/v1/devledger/portfolio/a.png';
const parse = (body, options = {}) => parsePortfolioProjectInput(body, { cloudName: CLOUD, ...options });

// slug
assert.strictEqual(slugify('Corporate Website 2026!'), 'corporate-website-2026');
assert.strictEqual(slugify('  AHS   Properties '), 'ahs-properties');
assert.strictEqual(slugify('বাংলা'), '');
console.log('PASS  slug is made from the title');

const good = {
  title: '  AHS Properties ',
  tagline: 'Corporate website',
  year: '2026',
  description: 'A website.',
  features: ['One', '  ', 'Two'],
  technologies: ['Next.js', 'next.js', ' React ', ''],
  liveUrl: 'https://ahspdl.com',
  codeUrl: '',
  clientName: 'AHS Properties & Development Ltd.',
  accent: 'indigo',
  icon: '🏢',
  screenshots: [{ url: IMG, caption: 'Home page' }, { url: IMG }],
  sortOrder: '2',
  isPublished: true,
  hack: 'x',
};
const parsed = parse(good);
assert.strictEqual(parsed.title, 'AHS Properties');
assert.strictEqual(parsed.slug, 'ahs-properties');
assert.deepStrictEqual(parsed.features, ['One', 'Two']);
assert.deepStrictEqual(parsed.technologies, ['Next.js', 'React']); // duplicates (any case) and blanks dropped
assert.strictEqual(parsed.screenshots.length, 2);
assert.strictEqual(parsed.screenshots[1].caption, '');
assert.strictEqual(parsed.sortOrder, 2);
assert.strictEqual(parsed.hack, undefined);
console.log('PASS  valid project accepted and cleaned; unknown fields ignored');

assert.strictEqual(parse({ title: 'My App', slug: 'Custom-Slug' }).slug, 'custom-slug');
assert.deepStrictEqual(parse({ isPublished: false }, { partial: true }), { isPublished: false });
assert.deepStrictEqual(parse({}, { partial: true }), {});
console.log('PASS  custom slug, partial update, empty update');

const rejects = (body, pattern, label, options) => {
  assert.throws(() => parse(body, options), pattern, label);
  console.log(`PASS  rejected: ${label}`);
};
rejects({}, /Title is required/, 'no title');
rejects({ title: 'বাংলা' }, /slug with English letters/, 'title with no English letters and no slug');
rejects({ title: 'A', slug: 'Bad Slug!' }, /English letters, numbers and dashes/, 'bad slug');
rejects({ title: 'A', accent: 'purple' }, /teal, indigo or rose/, 'unknown colour');
rejects({ title: 'A', liveUrl: 'javascript:alert(1)' }, /https/, 'script link');
rejects({ title: 'A', codeUrl: 'github.com/x' }, /https/, 'link without https');
rejects({ title: 'A', title2: 1, features: 'one' }, /must be a list/, 'features not a list');
rejects({ title: 'A', features: Array.from({ length: 13 }, () => 'x') }, /at most 12/, 'too many features');
rejects({ title: 'A', technologies: Array.from({ length: 31 }, (_, i) => `t${i}`) }, /at most 30/, 'too many technologies');
rejects({ title: 'A', technologies: ['x'.repeat(51)] }, /too long/, 'technology too long');
rejects({ title: 'A', screenshots: [{ url: 'https://evil.example.com/a.png' }] }, /Cloudinary/, 'picture from another website');
rejects({ title: 'A', screenshots: [{ url: IMG }] }, /Cloudinary/, 'picture when Cloudinary is not set up', { cloudName: '' });
rejects({ title: 'A', screenshots: Array.from({ length: 13 }, () => ({ url: IMG })) }, /at most 12/, 'too many pictures');
rejects({ title: 'A', screenshots: 'x' }, /at most 12 pictures/, 'pictures not a list');
rejects({ title: 'A', sortOrder: 1.5 }, /whole number/, 'order with decimals');
rejects({ title: 'A', sortOrder: 99999 }, /whole number/, 'order too big');
rejects({ title: 'A', isPublished: 'yes' }, /true or false/, 'published not true or false');
rejects({ title: 'A', description: 'x'.repeat(3001) }, /too long/, 'description too long');
rejects({ title: 5 }, /Invalid value/, 'title not text');

console.log('\nAll portfolio project input tests passed.');
