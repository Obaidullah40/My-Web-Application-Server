// Helpers for Cloudinary image storage. No network calls here: the browser uploads the
// picture straight to Cloudinary, and the server only signs the upload (so the secret
// key never leaves the server) and checks the picture addresses it is given.
const crypto = require('crypto');

const UPLOAD_FOLDER = 'devledger/portfolio';
// Each kind of picture has its own folder. Only these names are accepted.
const UPLOAD_FOLDERS = { portfolio: 'devledger/portfolio', blog: 'devledger/blog' };
const ALLOWED_FORMATS = 'jpg,jpeg,png,webp';

// Cloudinary's signing rule: sort the parameters by name, join them as name=value with &,
// add the API secret at the end, and take the SHA-1 of that text.
function signParams(params, apiSecret) {
  const toSign = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== '')
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return crypto.createHash('sha1').update(toSign + apiSecret).digest('hex');
}

// The fixed settings of an upload: one of our folders and only picture formats.
// They are part of the signature, so the browser cannot change them.
// kind: 'portfolio' (default) or 'blog'; anything else uses the portfolio folder.
function buildUploadSignature({ apiSecret, timestamp, kind = 'portfolio' }) {
  const folder = Object.prototype.hasOwnProperty.call(UPLOAD_FOLDERS, kind) ? UPLOAD_FOLDERS[kind] : UPLOAD_FOLDER;
  const params = { allowed_formats: ALLOWED_FORMATS, folder, timestamp };
  return { params, signature: signParams(params, apiSecret) };
}

// Only pictures stored in OUR Cloudinary account are accepted as screenshots.
function isCloudinaryImageUrl(url, cloudName) {
  if (typeof url !== 'string' || !cloudName || url.length > 500) return false;
  const escaped = cloudName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^https://res\\.cloudinary\\.com/${escaped}/image/upload/[A-Za-z0-9_\\-./,]+$`).test(url);
}

module.exports = { signParams, buildUploadSignature, isCloudinaryImageUrl, UPLOAD_FOLDER, UPLOAD_FOLDERS, ALLOWED_FORMATS };
