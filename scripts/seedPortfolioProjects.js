// Run: node scripts/seedPortfolioProjects.js          (adds the projects that are not saved yet)
//      node scripts/seedPortfolioProjects.js --force  (also refreshes the text of saved ones; pictures are kept)
// Puts the projects of the website into the database, so you can edit them and
// add screenshots from the admin panel (Portfolio menu).

const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']); // same DNS fix as server.js

const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const PortfolioProject = require('../src/models/PortfolioProject');

const { PORTFOLIO_PROJECTS } = require('../src/data/websiteDefaults');

const PROJECTS = PORTFOLIO_PROJECTS.map((project, index) => ({ ...project, sortOrder: index + 1 }));

(async () => {
  try {
    await connectDB();
    const force = process.argv.includes('--force');
    let added = 0;
    let refreshed = 0;
    let skipped = 0;

    for (const project of PROJECTS) {
      const existing = await PortfolioProject.findOne({ slug: project.slug });
      if (!existing) {
        await PortfolioProject.create(project);
        added += 1;
      } else if (force) {
        // text is refreshed; screenshots, order and published state you set in the admin are kept
        const { sortOrder, ...text } = project;
        existing.set(text);
        await existing.save();
        refreshed += 1;
      } else {
        skipped += 1;
      }
    }

    console.log(`\nDone. Added ${added}, refreshed ${refreshed}, left as they were ${skipped}.`);
    console.log('Edit them in the admin panel, under Portfolio.');
  } catch (err) {
    console.error('\nFailed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
