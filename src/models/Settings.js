const mongoose = require('mongoose');

// One single document holds all settings (key is always "main").
// Business details printed on invoices live here. Website settings and
// invoice defaults can be added to this same document later.
const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },

    businessName: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    website: { type: String, trim: true, default: '' },

    // Logo is stored as a small image inside the document (a data URL).
    logo: { type: String, default: '' },
    // Main colour of the printed invoice, like #1e40af
    brandColor: { type: String, trim: true, default: '' },

    paymentInstructions: { type: String, trim: true, default: '' },
    footerText: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Settings', settingsSchema);
