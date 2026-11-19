const mongoose = require('mongoose');

// Every payment is its own record and is never overwritten or deleted.
// Total paid on an invoice is the sum of all its payment records.
//
// To undo a payment we do NOT delete it. We mark the original as reversed and
// add a second record with a negative amount (reversalOf points to the original).
// The history keeps both lines and the sum is correct automatically.
const paymentSchema = new mongoose.Schema(
  {
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true, index: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },

    // Positive for a normal payment, negative for a reversal entry.
    // The sign is enforced by the server, never trusted from the browser.
    amount: {
      type: Number,
      required: true,
      validate: { validator: (value) => value !== 0, message: 'Payment amount cannot be zero' },
    },
    paymentDate: { type: Date, required: true, default: Date.now },
    method: {
      type: String,
      enum: ['cash', 'bank_transfer', 'mobile_banking', 'other'],
      required: true,
    },

    reference: { type: String, trim: true },
    note: { type: String, trim: true },

    // Set on the reversal entry: the payment it cancels out.
    reversalOf: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    // Set on the original payment once it has been reversed.
    reversedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payment', paymentSchema);
