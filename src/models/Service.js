const mongoose = require('mongoose');

// A service shown in the Services section of the public website.
const serviceSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 80 },
    description: { type: String, trim: true, default: '', maxlength: 400 },
    points: { type: [String], default: [] },
    icon: { type: String, enum: ['code', 'server', 'search', 'wrench'], default: 'code' },
    sortOrder: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Service', serviceSchema);
