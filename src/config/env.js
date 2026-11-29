require('dotenv').config();

const isProduction = process.env.NODE_ENV === 'production';

// In production a missing value stops the server at once, instead of failing later
// (for example every login crashing because JWT_SECRET is empty).
function required(name) {
  const value = (process.env[name] || '').trim();
  if (!value) {
    if (isProduction) {
      throw new Error(`[env] ${name} is not set. Add it to the server environment before starting.`);
    }
    if (process.env.NODE_ENV !== 'test') {
      // eslint-disable-next-line no-console
      console.warn(`[env] Warning: ${name} is not set. Check your .env file.`);
    }
  }
  return value;
}

// A weak secret lets anyone forge a login token, so production needs a long random one.
function jwtSecret() {
  const value = required('JWT_SECRET');
  if (isProduction && value.length < 32) {
    throw new Error('[env] JWT_SECRET must be at least 32 characters in production. Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');
  }
  return value;
}

// How many proxies (Render, Railway, Nginx, Vercel ...) sit in front of the server.
// Needed so rate limits see the visitor's real address instead of the proxy's.
// 0 = no proxy (local development). Default: 1 in production, 0 otherwise.
function trustProxy() {
  const raw = (process.env.TRUST_PROXY || '').trim();
  if (raw === '') return isProduction ? 1 : 0;
  const hops = Number(raw);
  if (!Number.isInteger(hops) || hops < 0) {
    throw new Error('[env] TRUST_PROXY must be a whole number (0, 1, 2 ...)');
  }
  return hops;
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: process.env.PORT || 5000,
  mongodbUri: required('MONGODB_URI'),
  jwtSecret: jwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: process.env.COOKIE_NAME || 'devledger_token',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
  trustProxy: trustProxy(),

  // Image storage for portfolio screenshots (https://cloudinary.com, the free plan is enough).
  // Leave empty until you have an account; image upload then shows a clear message.
  cloudinary: {
    cloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    apiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
    apiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  },
};
