// Run: node scripts/testImportDefaults.js
// Tests the "Load the website's current ..." import. No database needed: a tiny fake model is used.
const assert = require('assert');
const defaults = require('../src/data/websiteDefaults');
const { importSkills, importServices, importExperience, importProjects, importProfile } = require('../src/services/importDefaults');

function fakeModel(initial = []) {
  const docs = [...initial];
  return {
    docs,
    countDocuments: async () => docs.length,
    insertMany: async (items) => docs.push(...items),
    find: () => ({ lean: async () => docs }),
    findOne: () => ({ lean: async () => docs[0] || null }),
    findOneAndUpdate: async (query, update) => {
      docs[0] = { ...(docs[0] || {}), ...query, ...update.$set };
    },
  };
}

(async () => {
  // empty lists get every built-in item, in order
  const skills = fakeModel();
  assert.deepStrictEqual(await importSkills(skills), { added: defaults.SKILLS.length, skipped: 0 });
  assert.strictEqual(skills.docs.length, 13);
  assert.deepStrictEqual(skills.docs[0], { name: 'HTML', category: 'Frontend', level: 95, sortOrder: 1 });
  assert.strictEqual(skills.docs[12].sortOrder, 13);
  console.log('PASS  empty skills: all 13 built-in skills are added in order');

  // a second press adds nothing
  assert.strictEqual((await importSkills(skills)).added, 0);
  assert.strictEqual(skills.docs.length, 13);
  console.log('PASS  pressing again does not duplicate');

  // a list that already has something is left alone
  const services = fakeModel([{ title: 'Mine' }]);
  assert.strictEqual((await importServices(services)).added, 0);
  assert.strictEqual(services.docs.length, 1);
  const experience = fakeModel();
  assert.strictEqual((await importExperience(experience)).added, 2);
  assert.strictEqual(experience.docs[0].isCurrent, true);
  console.log('PASS  services kept as saved, experience added');

  // projects: only the missing slugs are added
  const projects = fakeModel([{ slug: 'garilagbe', title: 'Edited' }]);
  const result = await importProjects(projects);
  assert.deepStrictEqual(result, { added: 4, skipped: 1 });
  assert.strictEqual(projects.docs.find((p) => p.slug === 'garilagbe').title, 'Edited');
  assert.strictEqual(new Set(projects.docs.map((p) => p.slug)).size, 5);
  console.log('PASS  projects: missing ones added, an edited one kept');

  // profile: saved once, never overwritten without force
  const profile = fakeModel();
  assert.strictEqual((await importProfile(profile)).added, 1);
  assert.strictEqual(profile.docs[0].name, 'Md Obaidullah');
  profile.docs[0].name = 'Changed';
  assert.strictEqual((await importProfile(profile)).added, 0);
  assert.strictEqual(profile.docs[0].name, 'Changed');
  console.log('PASS  profile: saved once, an edited profile is kept');

  console.log('\nAll import tests passed.');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
