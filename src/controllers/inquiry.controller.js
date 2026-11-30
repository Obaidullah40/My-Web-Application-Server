const Inquiry = require('../models/Inquiry');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { parseInquiryInput, parseInquiryUpdate, spamReason, inquirySource, INQUIRY_STATUSES } = require('../validators/inquiryInput');

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The same message from the same person within this time is a double click or a resend:
// it is not saved twice.
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

// POST /api/public/inquiries  (public, no login)
// Used by the contact form ({ form: 'contact' }) and the Hire me page ({ form: 'quote' }).
const createInquiry = asyncHandler(async (req, res) => {
  const source = inquirySource(req.body);
  // Looks like a bot. Keep the message but flag it as spam, so a real person is never lost
  // (the admin can mark it as not spam).
  const reason = spamReason(req.body);
  if (reason) {
    // eslint-disable-next-line no-console
    console.warn(`[inquiry] saved as spam (${reason})`);
    try {
      await Inquiry.create({ ...parseInquiryInput(req.body), source, isSpam: true, isRead: true });
    } catch (err) {
      // not even a valid message: nothing to keep
    }
    return res.status(201).json({ success: true });
  }

  const data = parseInquiryInput(req.body);
  const duplicate = await Inquiry.exists({
    message: data.message,
    ...(data.email ? { email: data.email.toLowerCase() } : { phone: data.phone }),
    createdAt: { $gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
  });
  if (!duplicate) {
    await Inquiry.create({ ...data, source });
  }
  return res.status(201).json({ success: true, message: 'Thank you! Your message was sent.' });
});

// GET /api/inquiries?status=&unread=true&important=true&source=quote&search=&page=&limit=
const listInquiries = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

  // Spam is hidden unless asked for (?spam=true).
  const filter = { isSpam: req.query.spam === 'true' ? true : { $ne: true } };
  if (typeof req.query.status === 'string' && INQUIRY_STATUSES.includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (req.query.unread === 'true') filter.isRead = false;
  if (req.query.important === 'true') filter.isImportant = true;
  if (req.query.source === 'quote') filter.source = 'quote page';
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
    filter.$or = [{ name: regex }, { email: regex }, { message: regex }, { service: regex }, { budget: regex }];
  }

  const [inquiries, total, counts] = await Promise.all([
    Inquiry.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Inquiry.countDocuments(filter),
    Promise.all([
      Inquiry.countDocuments({ isSpam: { $ne: true } }),
      Inquiry.countDocuments({ isSpam: { $ne: true }, status: 'new' }),
      Inquiry.countDocuments({ isSpam: { $ne: true }, isRead: false }),
      Inquiry.countDocuments({ isSpam: true }),
    ]),
  ]);

  res.json({
    success: true,
    data: inquiries,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    summary: { total: counts[0], new: counts[1], unread: counts[2], spam: counts[3] },
  });
});

// GET /api/inquiries/:id
const getInquiry = asyncHandler(async (req, res) => {
  const inquiry = await Inquiry.findById(req.params.id).lean();
  if (!inquiry) throw new AppError('Inquiry not found', 404);
  res.json({ success: true, inquiry });
});

// PUT /api/inquiries/:id
const updateInquiry = asyncHandler(async (req, res) => {
  const data = parseInquiryUpdate(req.body);
  const inquiry = await Inquiry.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true }).lean();
  if (!inquiry) throw new AppError('Inquiry not found', 404);
  res.json({ success: true, inquiry });
});

// DELETE /api/inquiries/:id
const deleteInquiry = asyncHandler(async (req, res) => {
  const inquiry = await Inquiry.findByIdAndDelete(req.params.id);
  if (!inquiry) throw new AppError('Inquiry not found', 404);
  res.json({ success: true, message: 'Inquiry deleted' });
});

module.exports = { createInquiry, listInquiries, getInquiry, updateInquiry, deleteInquiry };
