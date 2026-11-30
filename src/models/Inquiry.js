const mongoose = require('mongoose');

// A message sent through the contact form of the public website.
const inquirySchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 100 },
    email: { type: String, trim: true, lowercase: true, maxlength: 150 },
    phone: { type: String, trim: true, maxlength: 30 },
    subject: { type: String, trim: true, maxlength: 150 },
    service: { type: String, trim: true, maxlength: 100 },
    budget: { type: String, trim: true, maxlength: 50 },
    timeline: { type: String, trim: true, maxlength: 50 },
    message: { type: String, required: [true, 'Message is required'], trim: true, maxlength: 3000 },

    status: {
      type: String,
      enum: ['new', 'contacted', 'in_discussion', 'converted', 'closed'],
      default: 'new',
      index: true,
    },
    isRead: { type: Boolean, default: false },
    isImportant: { type: Boolean, default: false },
    // Which form sent it: 'website' (contact form) or 'quote page' (Hire me / Get a quote).
    source: { type: String, default: 'website' },
    // Set when the hidden spam trap of the form was filled. Kept, but hidden from the normal list.
    isSpam: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Inquiry', inquirySchema);
