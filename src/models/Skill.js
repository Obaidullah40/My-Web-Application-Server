const mongoose = require('mongoose');

// A skill shown in the Skills section of the public website.
const skillSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 60 },
    category: { type: String, trim: true, default: 'Other', maxlength: 40 },
    level: { type: Number, min: 0, max: 100, default: 80 },
    sortOrder: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Skill', skillSchema);
