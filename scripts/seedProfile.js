// Run: node scripts/seedProfile.js          (saves the current website text, only if nothing is saved yet)
//      node scripts/seedProfile.js --force  (overwrites what is saved)
// Puts the profile text that is built into the website into the database,
// so you can edit it from the admin panel (Website menu).

const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']); // same DNS fix as server.js

const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const Profile = require('../src/models/Profile');

const { PROFILE } = require('../src/data/websiteDefaults');

(async () => {
  try {
    await connectDB();
    const force = process.argv.includes('--force');
    const existing = await Profile.findOne({ key: 'main' });

    if (existing && !force) {
      console.log('\nA website profile is already saved. Nothing was changed. (Use --force to overwrite.)');
      return;
    }

    await Profile.findOneAndUpdate({ key: 'main' }, { $set: PROFILE }, { upsert: true, setDefaultsOnInsert: true });
    console.log('\nWebsite profile saved. You can now edit it in the admin panel, under Website.');
  } catch (err) {
    console.error('\nFailed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
