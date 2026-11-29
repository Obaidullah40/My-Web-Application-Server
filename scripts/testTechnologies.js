// Run: node scripts/testTechnologies.js
// Tests the project technology list normalizer.
// No database needed.
const assert = require('assert');
const { normalizeTechnologies } = require('../src/utils/technologies');

// trimming and collapsing spaces
assert.deepStrictEqual(normalizeTechnologies(['  Node   JS  ', ' React Native ']), ['Node JS', 'React Native']);
console.log('PASS  trims each item and collapses inner spaces');

// empty items dropped
assert.deepStrictEqual(normalizeTechnologies(['React', '', '   ', 'Node']), ['React', 'Node']);
console.log('PASS  drops empty items');

// case-insensitive duplicates keep the first spelling
assert.deepStrictEqual(normalizeTechnologies(['react', 'React', ' REACT ']), ['react']);
console.log('PASS  "react", "React" and " REACT " become one item with the first spelling');

// original order kept
assert.deepStrictEqual(normalizeTechnologies(['Node', 'React', 'MongoDB']), ['Node', 'React', 'MongoDB']);
console.log('PASS  keeps the original order');

// 50 characters accepted, 51 rejected
assert.deepStrictEqual(normalizeTechnologies(['a'.repeat(50)]), ['a'.repeat(50)]);
assert.throws(() => normalizeTechnologies(['a'.repeat(51)]), /50 characters or fewer/);
console.log('PASS  50 characters accepted and 51 rejected');

// 30 items accepted, 31 rejected
const thirty = Array.from({ length: 30 }, (_, i) => `tech-${i}`);
assert.strictEqual(normalizeTechnologies(thirty).length, 30);
const thirtyOne = Array.from({ length: 31 }, (_, i) => `tech-${i}`);
assert.throws(() => normalizeTechnologies(thirtyOne), /at most 30 technologies/);
console.log('PASS  30 items accepted and 31 rejected');

// non-array and non-string rejected
assert.throws(() => normalizeTechnologies('React, Node'), /Technologies must be a list of text/);
assert.throws(() => normalizeTechnologies(['React', 42]), /Technologies must be a list of text/);
console.log('PASS  rejects a non-array and a non-string item');

// empty array accepted
assert.deepStrictEqual(normalizeTechnologies([]), []);
console.log('PASS  empty array is accepted');

console.log('\nAll technologies tests passed.');
