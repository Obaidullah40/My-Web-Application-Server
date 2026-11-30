const Settings = require('../models/Settings');
const asyncHandler = require('../utils/asyncHandler');
const { parseSettingsInput, parseNextInvoiceNumber, SETTINGS_FIELDS } = require('../validators/settingsInput');
const {
  DEFAULT_PREFIX,
  resolvePrefix,
  formatInvoiceNumber,
  peekNextSequence,
  setNextSequence,
} = require('../services/invoiceNumber');

// Always returns every field, empty if nothing was saved yet.
function publicSettings(doc) {
  const settings = {};
  for (const field of SETTINGS_FIELDS) {
    settings[field] = (doc && doc[field]) || '';
  }
  settings.defaultDueDays = doc && Number.isInteger(doc.defaultDueDays) ? doc.defaultDueDays : null;
  return settings;
}

// What the next invoice created today will be called.
async function invoiceNumbering(doc) {
  const template = (doc && doc.invoicePrefix) || DEFAULT_PREFIX;
  const resolved = resolvePrefix(template);
  const nextNumber = await peekNextSequence(resolved);
  return { prefix: template, resolvedPrefix: resolved, nextNumber, preview: formatInvoiceNumber(resolved, nextNumber) };
}

async function respond(res, doc) {
  res.json({ success: true, settings: publicSettings(doc), invoiceNumbering: await invoiceNumbering(doc) });
}

// GET /api/settings
const getSettings = asyncHandler(async (req, res) => {
  const doc = await Settings.findOne({ key: 'main' }).lean();
  await respond(res, doc);
});

// PUT /api/settings
const updateSettings = asyncHandler(async (req, res) => {
  const data = parseSettingsInput(req.body);
  const nextNumber = parseNextInvoiceNumber(req.body);

  // Set the counter first: if the number is already taken, nothing is saved.
  if (nextNumber !== undefined) {
    const current = await Settings.findOne({ key: 'main' }).select('invoicePrefix').lean();
    const template = (data.invoicePrefix !== undefined ? data.invoicePrefix : current && current.invoicePrefix) || DEFAULT_PREFIX;
    const resolved = resolvePrefix(template);
    if (nextNumber !== (await peekNextSequence(resolved))) {
      await setNextSequence(resolved, nextNumber);
    }
  }

  const doc = await Settings.findOneAndUpdate(
    { key: 'main' },
    { $set: data },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();
  await respond(res, doc);
});

module.exports = { getSettings, updateSettings };
