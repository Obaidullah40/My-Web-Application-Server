const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
const app = require('./src/app');
const connectDB = require('./src/config/db');
const { port } = require('./src/config/env');

async function start() {
  // Start listening even if the database is not reachable yet: each request connects
  // (or retries) on its own and answers with a clear message, instead of the whole server crashing.
  app.listen(port, () => {
    // eslint-disable-next-line no-console
    console.log(`[server] DevLedger API listening on port ${port}`);
  });
  try {
    await connectDB();
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[server] Database not connected yet:', err.message);
  }
}

start();
