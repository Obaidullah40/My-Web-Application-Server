// Run: node scripts/createAdmin.js
// Creates the one admin account. There is no public "register" page on purpose.

const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']); // same DNS fix as server.js

const readline = require('readline');
const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (question) => new Promise((resolve) => rl.question(question, resolve));

(async () => {
  try {
    await connectDB();

    if ((await User.countDocuments()) > 0) {
      console.log('\nAn admin account already exists. Nothing was created.');
      return;
    }

    const name = (await ask('Your name: ')).trim();
    const email = (await ask('Email (used to log in): ')).trim().toLowerCase();
    const password = await ask('Password (at least 8 characters): ');

    if (!name || !/^\S+@\S+\.\S+$/.test(email)) {
      console.log('\nName or email is not valid. Run the script again.');
      return;
    }
    if (password.length < 8) {
      console.log('\nPassword must be at least 8 characters. Run the script again.');
      return;
    }

    await User.create({ name, email, password });
    console.log(`\nAdmin account created for ${email}. You can now log in.`);
  } catch (err) {
    console.error('\nFailed:', err.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await mongoose.disconnect();
  }
})();
