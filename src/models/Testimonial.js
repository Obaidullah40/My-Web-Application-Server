const mongoose = require('mongoose');

// A client's words, shown in the Testimonials section (hidden while there are none).
const testimonialSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 80 },
    role: { type: String, trim: true, default: '', maxlength: 80 },
    company: { type: String, trim: true, default: '', maxlength: 80 },
    text: { type: String, required: [true, 'Testimonial text is required'], trim: true, maxlength: 600 },
    rating: { type: Number, min: 0, max: 5, default: 0 },
    sortOrder: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Testimonial', testimonialSchema);
