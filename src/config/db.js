const mongoose = require('mongoose');
const { mongodbUri } = require('./env');

async function connectDB() {
  if (!mongodbUri) {
    throw new Error('MONGODB_URI is not set. Copy .env.example to .env and configure it.');
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(mongodbUri);

  // eslint-disable-next-line no-console
  console.log(`[db] Connected to MongoDB: ${mongoose.connection.name}`);

  mongoose.connection.on('error', (err) => {
    // eslint-disable-next-line no-console
    console.error('[db] Connection error:', err);
  });
}

module.exports = connectDB;
