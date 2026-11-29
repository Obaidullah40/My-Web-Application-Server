const mongoose = require('mongoose');

// A job or training shown in the Experience section of the public website.
// Dates are text: "2024" or "2024-05" (year, or year and month).
const experienceSchema = new mongoose.Schema(
  {
    role: { type: String, required: [true, 'Role is required'], trim: true, maxlength: 100 },
    company: { type: String, required: [true, 'Company is required'], trim: true, maxlength: 100 },
    startDate: { type: String, trim: true, default: '' },
    endDate: { type: String, trim: true, default: '' },
    isCurrent: { type: Boolean, default: false },
    description: { type: String, trim: true, default: '', maxlength: 1000 },
    technologies: { type: [String], default: [] },
    sortOrder: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Experience', experienceSchema);
