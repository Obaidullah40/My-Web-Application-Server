// Run: node scripts/testContentInput.js
// Tests the checks on skills, services, experience and testimonials. No database needed.
const assert = require('assert');
const { parseSkill, parseService, parseExperience, parseTestimonial } = require('../src/validators/contentInput');

const rejects = (fn, pattern, label) => {
  assert.throws(fn, pattern, label);
  console.log(`PASS  rejected: ${label}`);
};

// ---- skills
const skill = parseSkill({ name: ' React ', category: ' Frontend ', level: '90', sortOrder: 2, isPublished: true, hack: 1 });
assert.deepStrictEqual(skill, { name: 'React', category: 'Frontend', level: 90, sortOrder: 2, isPublished: true });
assert.strictEqual(parseSkill({ name: 'Git', category: '' }).category, 'Other');
assert.deepStrictEqual(parseSkill({ level: 50 }, { partial: true }), { level: 50 });
console.log('PASS  skills: cleaned, level as text accepted, empty category becomes Other, unknown fields ignored');
rejects(() => parseSkill({}), /Name is required/, 'skill without a name');
rejects(() => parseSkill({ name: 'x', level: 101 }), /from 0 to 100/, 'skill level over 100');
rejects(() => parseSkill({ name: 'x', level: -1 }), /from 0 to 100/, 'negative skill level');
rejects(() => parseSkill({ name: 'x', level: 80.5 }), /whole number/, 'skill level with decimals');
rejects(() => parseSkill({ name: 'x', level: 'high' }), /whole number/, 'skill level not a number');
rejects(() => parseSkill({ name: 'x', isPublished: 'yes' }), /true or false/, 'published not true or false');
rejects(() => parseSkill({ name: 'x', sortOrder: 5000 }), /Order/, 'order too big');
rejects(() => parseSkill({ name: { a: 1 } }), /Invalid value/, 'skill name is an object');

// ---- services
const service = parseService({ title: 'Web', description: 'D', points: ['a', ' ', 'b'], icon: 'server' });
assert.deepStrictEqual(service.points, ['a', 'b']);
assert.strictEqual(service.icon, 'server');
console.log('PASS  services: points cleaned, icon accepted');
rejects(() => parseService({ title: 'x', icon: 'rocket' }), /Icon must be/, 'unknown icon');
rejects(() => parseService({ title: 'x', points: 'one' }), /must be a list/, 'points not a list');
rejects(() => parseService({ title: 'x', points: Array.from({ length: 9 }, () => 'p') }), /at most 8/, 'too many points');
rejects(() => parseService({ title: 'x', description: 'd'.repeat(401) }), /too long/, 'description too long');

// ---- experience
const job = parseExperience({ role: 'Dev', company: 'Acme', startDate: '2024-05', endDate: '2025', technologies: ['React', 'react', 'Node'] });
assert.strictEqual(job.startDate, '2024-05');
assert.deepStrictEqual(job.technologies, ['React', 'Node']);
assert.strictEqual(parseExperience({ role: 'Dev', company: 'Acme', startDate: '2024', endDate: '2025', isCurrent: true }).endDate, '');
console.log('PASS  experience: dates accepted, current job clears the end date, technologies de-duplicated');
rejects(() => parseExperience({ role: 'Dev' }), /Company is required/, 'experience without a company');
rejects(() => parseExperience({ role: 'Dev', company: 'A', startDate: 'May 2024' }), /look like 2024/, 'date in words');
rejects(() => parseExperience({ role: 'Dev', company: 'A', startDate: '2024-13' }), /look like 2024/, 'month 13');
rejects(() => parseExperience({ role: 'Dev', company: 'A', startDate: '2025', endDate: '2024' }), /before the start/, 'end before start');
rejects(() => parseExperience({ role: 'Dev', company: 'A', isCurrent: 'true' }), /true or false/, 'current not true or false');

// ---- testimonials
const quote = parseTestimonial({ name: 'Rahim', role: 'CEO', company: 'Acme', text: 'Great work', rating: 5 });
assert.strictEqual(quote.rating, 5);
console.log('PASS  testimonials: accepted');
rejects(() => parseTestimonial({ name: 'Rahim' }), /Testimonial text is required/, 'testimonial without text');
rejects(() => parseTestimonial({ name: 'R', text: 'x'.repeat(601) }), /too long/, 'testimonial too long');
rejects(() => parseTestimonial({ name: 'R', text: 'ok', rating: 6 }), /from 0 to 5/, 'rating over 5');

console.log('\nAll content input tests passed.');
