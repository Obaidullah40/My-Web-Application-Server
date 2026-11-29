// Run: node scripts/seedContent.js
// Puts the skills, services and experience that are built into the website into the database,
// so you can edit them from the admin panel. A kind of content that already has items is left alone.
// (The same can be done from the admin panel with the "Load the website's current ..." button.)

const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']); // same DNS fix as server.js

const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const Skill = require('../src/models/Skill');
const Service = require('../src/models/Service');
const Experience = require('../src/models/Experience');
const { importSkills, importServices, importExperience } = require('../src/services/importDefaults');

(async () => {
  try {
    await connectDB();
    for (const [label, run, Model] of [
      ['Skills', importSkills, Skill],
      ['Services', importServices, Service],
      ['Experience', importExperience, Experience],
    ]) {
      const result = await run(Model);
      console.log(result.added ? `${label}: added ${result.added}.` : `${label}: already has items, left alone.`);
    }
    console.log('\nDone. Edit them in the admin panel (Skills, Services, Experience).');
  } catch (err) {
    console.error('\nFailed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
