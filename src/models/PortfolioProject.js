const mongoose = require('mongoose');

const screenshotSchema = new mongoose.Schema(
  { url: { type: String, required: true, trim: true }, caption: { type: String, trim: true, default: '' } },
  { _id: false }
);

// A project shown in the Projects section of the public website.
// Separate from the business "Project" (client work and invoices): a showcase item can be a
// personal project too, and it can have pictures (stored in Cloudinary).
const portfolioProjectSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 80 },
    tagline: { type: String, trim: true, default: '', maxlength: 160 },
    year: { type: String, trim: true, default: '', maxlength: 10 },
    description: { type: String, trim: true, default: '', maxlength: 3000 },
    features: { type: [String], default: [] },
    technologies: { type: [String], default: [] },
    liveUrl: { type: String, trim: true, default: '' },
    codeUrl: { type: String, trim: true, default: '' },
    clientName: { type: String, trim: true, default: '', maxlength: 120 },
    accent: { type: String, enum: ['teal', 'indigo', 'rose'], default: 'teal' },
    icon: { type: String, trim: true, default: '', maxlength: 8 },
    screenshots: { type: [screenshotSchema], default: [] },
    sortOrder: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
    seoTitle: { type: String, trim: true, default: '', maxlength: 70 },
    seoDescription: { type: String, trim: true, default: '', maxlength: 160 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PortfolioProject', portfolioProjectSchema);
