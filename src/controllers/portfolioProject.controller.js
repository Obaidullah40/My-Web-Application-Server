const PortfolioProject = require('../models/PortfolioProject');
const asyncHandler = require('../utils/asyncHandler');
const { AppError } = require('../middleware/errorHandler');
const { cloudinary } = require('../config/env');
const { parsePortfolioProjectInput } = require('../validators/portfolioProjectInput');

const ORDER = { sortOrder: 1, createdAt: -1 };

// GET /api/portfolio-projects  (admin) — every project, hidden ones too
const listPortfolioProjects = asyncHandler(async (req, res) => {
  const projects = await PortfolioProject.find().sort(ORDER).lean();
  res.json({ success: true, data: projects });
});

// GET /api/portfolio-projects/:id  (admin)
const getPortfolioProject = asyncHandler(async (req, res) => {
  const project = await PortfolioProject.findById(req.params.id).lean();
  if (!project) throw new AppError('Project not found', 404);
  res.json({ success: true, project });
});

// POST /api/portfolio-projects  (admin)
const createPortfolioProject = asyncHandler(async (req, res) => {
  const data = parsePortfolioProjectInput(req.body, { partial: false, cloudName: cloudinary.cloudName });
  const project = await PortfolioProject.create(data); // a repeated slug becomes a 409 error
  res.status(201).json({ success: true, project });
});

// PUT /api/portfolio-projects/:id  (admin)
const updatePortfolioProject = asyncHandler(async (req, res) => {
  const data = parsePortfolioProjectInput(req.body, { partial: true, cloudName: cloudinary.cloudName });
  const project = await PortfolioProject.findByIdAndUpdate(req.params.id, data, {
    new: true,
    runValidators: true,
  }).lean();
  if (!project) throw new AppError('Project not found', 404);
  res.json({ success: true, project });
});

// DELETE /api/portfolio-projects/:id  (admin)
// The pictures stay in Cloudinary. They can be removed from the Cloudinary dashboard.
const deletePortfolioProject = asyncHandler(async (req, res) => {
  const project = await PortfolioProject.findByIdAndDelete(req.params.id);
  if (!project) throw new AppError('Project not found', 404);
  res.json({ success: true, message: 'Project deleted' });
});

// GET /api/public/portfolio-projects  (public, used by the website)
// configured = false when no project was ever saved, so the website keeps its built-in projects.
const listPublicProjects = asyncHandler(async (req, res) => {
  const [total, published] = await Promise.all([
    PortfolioProject.countDocuments({}),
    PortfolioProject.find({ isPublished: true }).sort(ORDER).lean(),
  ]);

  res.json({
    success: true,
    configured: total > 0,
    projects: published.map((p) => ({
      slug: p.slug,
      name: p.title,
      tagline: p.tagline,
      year: p.year,
      description: p.description,
      features: p.features,
      technologies: p.technologies,
      liveUrl: p.liveUrl,
      codeUrl: p.codeUrl,
      clientName: p.clientName,
      accent: p.accent,
      icon: p.icon,
      screenshots: p.screenshots.map((s) => s.url),
    })),
  });
});

module.exports = {
  listPortfolioProjects,
  getPortfolioProject,
  createPortfolioProject,
  updatePortfolioProject,
  deletePortfolioProject,
  listPublicProjects,
};
