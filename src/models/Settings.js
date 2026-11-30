const mongoose = require('mongoose');

// One single document holds all settings (key is always "main").
// Business details printed on invoices and the invoice defaults live here.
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

    // Invoice defaults. The "next number" itself lives in the Counter collection
    // (see services/invoiceNumber.js) so it can be incremented safely.
    // Empty prefix = the default "INV-{YYYY}-". {YYYY} becomes the invoice year.
    invoicePrefix: { type: String, trim: true, default: '' },
    defaultCurrency: { type: String, trim: true, uppercase: true, default: '' },
    defaultTerms: { type: String, trim: true, default: '' },
    defaultNotes: { type: String, trim: true, default: '' },
    // Due date = issue date + this many days. null = no default due date.
    defaultDueDays: { type: Number, min: 0, max: 365, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Settings', settingsSchema);
