const Settings = require('../models/Settings');
const asyncHandler = require('../utils/asyncHandler');
const { parseSettingsInput, SETTINGS_FIELDS } = require('../validators/settingsInput');

// Always returns every field, empty if nothing was saved yet.
function publicSettings(doc) {
  const settings = {};
  for (const field of SETTINGS_FIELDS) {
    settings[field] = (doc && doc[field]) || '';
  }
  return settings;
}

// GET /api/settings
const getSettings = asyncHandler(async (req, res) => {
  const doc = await Settings.findOne({ key: 'main' }).lean();
  res.json({ success: true, settings: publicSettings(doc) });
});

// PUT /api/settings
const updateSettings = asyncHandler(async (req, res) => {
  const data = parseSettingsInput(req.body);
  const doc = await Settings.findOneAndUpdate(
    { key: 'main' },
    { $set: data },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();
  res.json({ success: true, settings: publicSettings(doc) });
});

module.exports = { getSettings, updateSettings };
