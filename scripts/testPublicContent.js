// Run: node scripts/testPublicContent.js
// Tests how saved content becomes website content. No database needed.
const assert = require('assert');
const { buildPublicContent, formatPeriod } = require('../src/services/publicContent');

// periods
assert.strictEqual(formatPeriod({ startDate: '2024', isCurrent: true }), '2024 - Present');
assert.strictEqual(formatPeriod({ startDate: '2024-05', isCurrent: true }), 'May 2024 - Present');
assert.strictEqual(formatPeriod({ startDate: '2023-01', endDate: '2024-03' }), 'Jan 2023 - Mar 2024');
assert.strictEqual(formatPeriod({ startDate: '2024', endDate: '2024' }), '2024');
assert.strictEqual(formatPeriod({ startDate: '2022', endDate: '2024' }), '2022 - 2024');
assert.strictEqual(formatPeriod({ startDate: '2024' }), '2024');
assert.strictEqual(formatPeriod({ isCurrent: true }), 'Present');
assert.strictEqual(formatPeriod({}), '');
console.log('PASS  experience periods are written the way the website shows them');

// nothing saved: the website keeps its built-in content
const empty = buildPublicContent({});
assert.strictEqual(empty.skillGroups.configured, false);
assert.strictEqual(empty.services.configured, false);
assert.strictEqual(empty.experience.configured, false);
assert.strictEqual(empty.testimonials.configured, false);
console.log('PASS  nothing saved: every kind of content is "not configured"');

// skills: grouped, ordered, hidden ones left out
const content = buildPublicContent({
  skills: [
    { name: 'Node.js', category: 'Backend', level: 85, sortOrder: 3, isPublished: true },
    { name: 'React', category: 'Frontend', level: 90, sortOrder: 1, isPublished: true },
    { name: 'CSS', category: 'Frontend', level: 90, sortOrder: 2, isPublished: true },
    { name: 'Secret', category: 'Frontend', level: 10, sortOrder: 4, isPublished: false },
    { name: 'Git', level: 80, sortOrder: 5 },
  ],
  services: [
    { title: 'B', sortOrder: 2, isPublished: true, points: ['x'], icon: 'server' },
    { title: 'A', sortOrder: 1, isPublished: true },
    { title: 'Hidden', sortOrder: 0, isPublished: false },
  ],
  experiences: [{ role: 'Dev', company: 'Acme', startDate: '2024', isCurrent: true, description: 'Work', sortOrder: 1 }],
  testimonials: [{ name: 'Rahim', role: 'CEO', company: 'Acme', text: 'Great', sortOrder: 1 }],
});

assert.deepStrictEqual(
  content.skillGroups.items.map((g) => g.title),
  ['Frontend', 'Backend', 'Other']
);
assert.deepStrictEqual(content.skillGroups.items[0].skills.map((s) => s.name), ['React', 'CSS']);
assert.ok(!JSON.stringify(content.skillGroups).includes('Secret'));
assert.strictEqual(content.skillGroups.configured, true);
console.log('PASS  skills grouped by category in order; hidden skills left out; no category becomes Other');

assert.deepStrictEqual(content.services.items.map((s) => s.title), ['A', 'B']);
assert.strictEqual(content.services.items[0].icon, 'code');
assert.deepStrictEqual(content.services.items[0].points, []);
console.log('PASS  services ordered; hidden ones left out; missing icon and points get defaults');

assert.strictEqual(content.experience.items[0].period, '2024 - Present');
assert.strictEqual(content.testimonials.items[0].text, 'Great');
console.log('PASS  experience period and testimonials');

// everything hidden: still "configured", so the built-in content does not come back
const allHidden = buildPublicContent({ services: [{ title: 'x', isPublished: false }] });
assert.strictEqual(allHidden.services.configured, true);
assert.strictEqual(allHidden.services.items.length, 0);
console.log('PASS  hiding every item keeps the section empty instead of bringing the built-in text back');

console.log('\nAll public content tests passed.');
