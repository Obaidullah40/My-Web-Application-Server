const mongoose = require('mongoose');
const { calculateInvoiceTotals } = require('../services/invoiceCalc');

const itemSchema = new mongoose.Schema(
  {
    description: { type: String, required: [true, 'Item description is required'], trim: true },
    quantity: { type: Number, required: true, min: [0, 'Quantity cannot be negative'] },
    rate: { type: Number, required: true, min: [0, 'Rate cannot be negative'] },
    // Optional: for items bought in US dollars (domain, hosting ...).
    // rate = usdAmount x exchangeRate, always calculated by the server.
    usdAmount: { type: Number, min: [0, 'USD price cannot be negative'] },
    exchangeRate: { type: Number, min: [0, 'Exchange rate cannot be negative'] },
    amount: { type: Number }, // always calculated by the server
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true, trim: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },

    issueDate: { type: Date, required: true, default: Date.now },
    dueDate: { type: Date },
    currency: { type: String, default: 'BDT', trim: true, uppercase: true },

    items: {
      type: [itemSchema],
      validate: [(v) => v.length > 0, 'Invoice needs at least one item'],
    },

    // Calculated by the server on every save. Never trusted from the client.
    subtotal: { type: Number, default: 0 },
    discount: { type: Number, default: 0, min: [0, 'Discount cannot be negative'] },
    additionalCharge: { type: Number, default: 0, min: [0, 'Additional charge cannot be negative'] },
    tax: { type: Number, default: 0, min: [0, 'Tax cannot be negative'] },
    total: { type: Number, default: 0 },

    status: {
      type: String,
      enum: ['draft', 'sent', 'unpaid', 'partially_paid', 'paid', 'overdue', 'cancelled'],
      default: 'draft',
    },

    notes: { type: String, trim: true },
    terms: { type: String, trim: true },
  },
  { timestamps: true }
);

// Recalculate all money fields from the line items before validating.
// Total paid and balance are NOT stored here — they come from payments.
invoiceSchema.pre('validate', function (next) {
  try {
    const result = calculateInvoiceTotals({
      items: this.items || [],
      discount: this.discount,
      additionalCharge: this.additionalCharge,
      tax: this.tax,
    });
    this.items = result.items;
    this.subtotal = result.subtotal;
    this.total = result.total;
    next();
  } catch (err) {
    next(err);
  }
});

module.exports = mongoose.model('Invoice', invoiceSchema);
