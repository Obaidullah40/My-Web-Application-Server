// Run: node scripts/resetAdminPassword.js
// For when the admin password is forgotten (there is no "forgot password" email).
// Sets a new password and logs out every device. Needs MONGODB_URI in .env.

const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']); // same DNS fix as server.js

const readline = require('readline');
const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const { MIN_LENGTH, MAX_BYTES } = require('../src/validators/passwordInput');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (question) => new Promise((resolve) => rl.question(question, resolve));

(async () => {
  try {
    await connectDB();

    const email = (await ask('Admin email: ')).trim().toLowerCase();
    const user = await User.findOne({ email }).select('+tokenVersion');
    if (!user) {
      console.log('\nNo admin account with that email. Nothing was changed.');
      return;
    }

    const password = await ask(`New password (at least ${MIN_LENGTH} characters): `);
    if (password.length < MIN_LENGTH || Buffer.byteLength(password, 'utf8') > MAX_BYTES) {
      console.log(`\nPassword must be ${MIN_LENGTH} to ${MAX_BYTES} characters. Run the script again.`);
      return;
    }

    user.password = password;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    console.log(`\nPassword changed for ${email}. All devices were logged out.`);
  } catch (err) {
    console.error('\nFailed:', err.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await mongoose.disconnect();
  }
})();
