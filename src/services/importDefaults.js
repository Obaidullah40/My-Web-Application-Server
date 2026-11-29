// Copies the content that is built into the website into the database, so it shows up in
// the admin panel and can be edited there. Used by the "Load the website's current ..."
// buttons and by the seed scripts. Nothing that is already saved is changed or duplicated.

const { SKILLS, SERVICES, EXPERIENCE, PORTFOLIO_PROJECTS, PROFILE } = require('../data/websiteDefaults');

const withOrder = (items) => items.map((item, index) => ({ ...item, sortOrder: index + 1 }));

// Skills, services, experience: only when the list is still empty (the website uses all or none).
async function importList(Model, items) {
  if ((await Model.countDocuments({})) > 0) return { added: 0, skipped: items.length, reason: 'already-has-items' };
  await Model.insertMany(withOrder(items));
  return { added: items.length, skipped: 0 };
}

// Portfolio projects: adds the ones whose slug is not saved yet.
async function importProjects(PortfolioProject) {
  const existing = new Set((await PortfolioProject.find({}, { slug: 1 }).lean()).map((p) => p.slug));
  const missing = withOrder(PORTFOLIO_PROJECTS).filter((p) => !existing.has(p.slug));
  if (missing.length > 0) await PortfolioProject.insertMany(missing);
  return { added: missing.length, skipped: PORTFOLIO_PROJECTS.length - missing.length };
}

// Profile: only when nothing is saved yet (or force).
async function importProfile(Profile, { force = false } = {}) {
  const existing = await Profile.findOne({ key: 'main' }).lean();
  if (existing && !force) return { added: 0, skipped: 1, reason: 'already-saved' };
  await Profile.findOneAndUpdate({ key: 'main' }, { $set: PROFILE }, { upsert: true, setDefaultsOnInsert: true });
  return { added: 1, skipped: 0 };
}

module.exports = {
  importSkills: (Model) => importList(Model, SKILLS),
  importServices: (Model) => importList(Model, SERVICES),
  importExperience: (Model) => importList(Model, EXPERIENCE),
  importProjects,
  importProfile,
};
