const Profile = require('../models/Profile');
const asyncHandler = require('../utils/asyncHandler');
const { parseProfileInput, PROFILE_TEXT_FIELDS } = require('../validators/profileInput');

const FIELDS = [...PROFILE_TEXT_FIELDS, 'whatsapp', 'resumeUrl', 'photo'];

// Always returns every field (empty when nothing is saved yet).
function publicProfile(doc) {
  const profile = {};
  for (const field of FIELDS) profile[field] = (doc && doc[field]) || '';
  profile.socials = ((doc && doc.socials) || []).map((s) => ({ label: s.label, href: s.href }));
  profile.about = (doc && doc.about) || [];
  profile.stats = ((doc && doc.stats) || []).map((s) => ({ value: s.value, label: s.label, hint: s.hint || '' }));
  return profile;
}

// GET /api/profile  (admin)
const getProfile = asyncHandler(async (req, res) => {
  const doc = await Profile.findOne({ key: 'main' }).lean();
  res.json({ success: true, profile: publicProfile(doc) });
});

// PUT /api/profile  (admin)
const updateProfile = asyncHandler(async (req, res) => {
  const data = parseProfileInput(req.body);
  const doc = await Profile.findOneAndUpdate(
    { key: 'main' },
    { $set: data },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();
  res.json({ success: true, profile: publicProfile(doc) });
});

// GET /api/public/profile  (public, used by the website)
// Returns null when nothing was saved yet, so the website keeps its built-in text.
const getPublicProfile = asyncHandler(async (req, res) => {
  const doc = await Profile.findOne({ key: 'main' }).lean();
  res.json({ success: true, profile: doc ? publicProfile(doc) : null });
});

module.exports = { getProfile, updateProfile, getPublicProfile };
