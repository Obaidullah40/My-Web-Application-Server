const { AppError } = require('../middleware/errorHandler');

const MAX_TECHNOLOGIES = 30;
const MAX_LENGTH = 50;

// Cleans a project's technology list: trims, collapses spaces, drops empties,
// rejects too-long entries and removes case-insensitive duplicates.
function normalizeTechnologies(list) {
  if (!Array.isArray(list) || list.some((item) => typeof item !== 'string')) {
    throw new AppError('Technologies must be a list of text', 400);
  }

  const cleaned = list.map((item) => item.trim().replace(/\s+/g, ' ')).filter(Boolean);

  if (cleaned.some((item) => item.length > MAX_LENGTH)) {
    throw new AppError('Each technology must be 50 characters or fewer', 400);
  }

  const seen = new Set();
  const technologies = [];
  for (const item of cleaned) {
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    technologies.push(item);
  }

  if (technologies.length > MAX_TECHNOLOGIES) {
    throw new AppError('A project can have at most 30 technologies', 400);
  }

  return technologies;
}

module.exports = { normalizeTechnologies };
