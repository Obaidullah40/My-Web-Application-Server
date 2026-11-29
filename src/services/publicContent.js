// Turns the saved skills, services, experience and testimonials into the shapes the
// public website uses. No database code here, so it can be tested on its own.
//
// "configured" is false while a collection is empty, so the website keeps its built-in
// text until something is saved from the admin panel.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "2024-05" -> "May 2024", "2024" -> "2024"
function formatDatePart(value) {
  if (!value) return '';
  const [year, month] = value.split('-');
  return month ? `${MONTHS[Number(month) - 1]} ${year}` : year;
}

// "2024 - Present", "Jan 2023 - Mar 2024", or just "2024" when start and end are the same
function formatPeriod({ startDate, endDate, isCurrent }) {
  const start = formatDatePart(startDate);
  if (isCurrent) return start ? `${start} - Present` : 'Present';
  const end = formatDatePart(endDate);
  if (!start) return end;
  if (!end || end === start) return start;
  return `${start} - ${end}`;
}

const byOrder = (a, b) => (a.sortOrder || 0) - (b.sortOrder || 0);

function buildPublicContent({ skills = [], services = [], experiences = [], testimonials = [] }) {
  const shown = (list) => list.filter((item) => item.isPublished !== false).sort(byOrder);

  // skills are grouped by category, in the order the categories first appear
  const groups = new Map();
  for (const skill of shown(skills)) {
    const title = skill.category || 'Other';
    if (!groups.has(title)) groups.set(title, []);
    groups.get(title).push({ name: skill.name, level: skill.level });
  }

  return {
    skillGroups: {
      configured: skills.length > 0,
      items: [...groups.entries()].map(([title, items]) => ({ title, skills: items })),
    },
    services: {
      configured: services.length > 0,
      items: shown(services).map((s) => ({
        title: s.title,
        description: s.description || '',
        points: s.points || [],
        icon: s.icon || 'code',
      })),
    },
    experience: {
      configured: experiences.length > 0,
      items: shown(experiences).map((e) => ({
        role: e.role,
        company: e.company,
        period: formatPeriod(e),
        description: e.description || '',
      })),
    },
    testimonials: {
      configured: testimonials.length > 0,
      items: shown(testimonials).map((t) => ({
        name: t.name,
        role: t.role || '',
        company: t.company || '',
        text: t.text,
      })),
    },
  };
}

module.exports = { buildPublicContent, formatPeriod };
