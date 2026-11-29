const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');

// The same five actions for every kind of website content (skills, services ...).
// parse(body, { partial }) checks and cleans the input.
function createCrudController({ Model, parse, label }) {
  const sort = { sortOrder: 1, createdAt: 1 };

  return {
    list: asyncHandler(async (req, res) => {
      res.json({ success: true, data: await Model.find().sort(sort).lean() });
    }),

    get: asyncHandler(async (req, res) => {
      const item = await Model.findById(req.params.id).lean();
      if (!item) throw new AppError(`${label} not found`, 404);
      res.json({ success: true, item });
    }),

    create: asyncHandler(async (req, res) => {
      const item = await Model.create(parse(req.body, { partial: false }));
      res.status(201).json({ success: true, item });
    }),

    update: asyncHandler(async (req, res) => {
      const item = await Model.findByIdAndUpdate(req.params.id, parse(req.body, { partial: true }), {
        new: true,
        runValidators: true,
      }).lean();
      if (!item) throw new AppError(`${label} not found`, 404);
      res.json({ success: true, item });
    }),

    remove: asyncHandler(async (req, res) => {
      const item = await Model.findByIdAndDelete(req.params.id);
      if (!item) throw new AppError(`${label} not found`, 404);
      res.json({ success: true, message: `${label} deleted` });
    }),
  };
}

module.exports = { createCrudController };
