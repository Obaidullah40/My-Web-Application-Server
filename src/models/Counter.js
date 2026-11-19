const mongoose = require('mongoose');

// One document per counter, e.g. _id "INV-2026" with seq 10.
// Used to generate invoice numbers safely (no duplicates).
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

module.exports = mongoose.model('Counter', counterSchema);
