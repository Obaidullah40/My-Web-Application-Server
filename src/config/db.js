const mongoose = require('mongoose');
const { mongodbUri } = require('./env');

mongoose.set('strictQuery', true);

let connecting = null;

// Connects once and reuses the connection. Safe to call on every request (serverless hosts
// such as Vercel start fresh instances at any time). A failed attempt is retried next time.
async function connectDB() {
  if (!mongodbUri) {
    throw new Error('MONGODB_URI is not set. Copy .env.example to .env and configure it.');
  }
  if (mongoose.connection.readyState === 1) return;
  if (!connecting) {
    // 7 seconds: give up before the host (Vercel) times out the request
    connecting = mongoose
      .connect(mongodbUri, { serverSelectionTimeoutMS: 7000 })
      .then(() => {
        // eslint-disable-next-line no-console
        console.log(`[db] Connected to MongoDB: ${mongoose.connection.name}`);
      })
      .catch((err) => {
        connecting = null;
        throw err;
      });
  }
  await connecting;
}

mongoose.connection.on('error', (err) => {
  // eslint-disable-next-line no-console
  console.error('[db] Connection error:', err.message);
});

// A short, safe explanation of why the database could not be reached (never the address or password).
function explainDbError(err) {
  const message = String((err && err.message) || '');
  if (/MONGODB_URI is not set/.test(message)) return 'MONGODB_URI is not set on the server.';
  if (/bad auth|authentication failed/i.test(message)) {
    return 'MongoDB rejected the username or password in MONGODB_URI. Update MONGODB_URI on the server with the current database password.';
  }
  if (/whitelist|not authorized|ECONNREFUSED|ENOTFOUND|querySrv|Server selection timed out|Could not connect to any servers/i.test(message)) {
    return 'The server could not reach MongoDB. In MongoDB Atlas, Network Access must allow 0.0.0.0/0 (Vercel has no fixed address), and MONGODB_URI must be correct.';
  }
  return 'The server could not connect to the database.';
}

// Express middleware: makes sure the database is connected before a route runs,
// and answers with a clear JSON error when it cannot be.
async function ensureDB(req, res, next) {
  try {
    await connectDB();
    next();
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[db] Not connected:', err.message);
    res.status(503).json({ success: false, message: explainDbError(err) });
  }
}

module.exports = connectDB;
module.exports.connectDB = connectDB;
module.exports.ensureDB = ensureDB;
module.exports.explainDbError = explainDbError;
