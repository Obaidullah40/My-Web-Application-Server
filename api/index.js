// Entry point on Vercel. Vercel runs this as a serverless function instead of server.js
// (there is no long-running server there). Every request goes to the Express app (see vercel.json),
// and each one connects to MongoDB when needed (src/config/db.js).
const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']); // same DNS fix as server.js

module.exports = require('../src/app');
