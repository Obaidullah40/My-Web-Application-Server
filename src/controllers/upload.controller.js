const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { cloudinary } = require('../config/env');
const { buildUploadSignature } = require('../services/cloudinary');

// POST /api/uploads/sign  (admin)
// Gives the browser a short-lived signature so it can upload one picture to Cloudinary.
const signUpload = asyncHandler(async (req, res) => {
  const { cloudName, apiKey, apiSecret } = cloudinary;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new AppError(
      'Image upload is not set up yet. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET to server/.env, then restart the server.',
      503
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const kind = req.body && typeof req.body.kind === 'string' ? req.body.kind : 'portfolio';
  const { params, signature } = buildUploadSignature({ apiSecret, timestamp, kind });

  res.json({
    success: true,
    cloudName,
    apiKey,
    timestamp,
    signature,
    folder: params.folder,
    allowedFormats: params.allowed_formats,
  });
});

module.exports = { signUpload };
