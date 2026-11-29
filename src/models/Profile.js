const mongoose = require('mongoose');

// The "about me" content of the public website. One single document (key is always "main").
const socialSchema = new mongoose.Schema(
  { label: { type: String, trim: true }, href: { type: String, trim: true } },
  { _id: false }
);

const statSchema = new mongoose.Schema(
  { value: { type: String, trim: true }, label: { type: String, trim: true }, hint: { type: String, trim: true } },
  { _id: false }
);

const profileSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },

    name: { type: String, trim: true, default: '' },
    fullName: { type: String, trim: true, default: '' },
    role: { type: String, trim: true, default: '' },
    headline: { type: String, trim: true, default: '' },
    intro: { type: String, trim: true, default: '' },
    availability: { type: String, trim: true, default: '' },
    location: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    whatsapp: { type: String, trim: true, default: '' },
    resumeUrl: { type: String, trim: true, default: '' },
    photo: { type: String, trim: true, default: '' },

    socials: { type: [socialSchema], default: [] },
    about: { type: [String], default: [] },
    stats: { type: [statSchema], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Profile', profileSchema);
