require('dotenv').config();

// Hosting services set one of these. A server running there is live on the internet, so it
// always gets the production rules (secure cookies, no error details, strict settings),
// even if NODE_ENV was left on "development" by mistake.
const HOSTING_MARKERS = ['VERCEL', 'RENDER', 'RAILWAY_ENVIRONMENT', 'FLY_APP_NAME'];
const onHosting = HOSTING_MARKERS.some((name) => Boolean(process.env[name]));
const isProduction = process.env.NODE_ENV === 'production' || (onHosting && process.env.NODE_ENV !== 'test');

if (isProduction && process.env.NODE_ENV !== 'production') {
  // eslint-disable-next-line no-console
  console.warn('[env] Running on a hosting service with NODE_ENV not set to production. Using production settings anyway.');
}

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
  nodeEnv: isProduction ? 'production' : process.env.NODE_ENV || 'development',
  isProduction,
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
