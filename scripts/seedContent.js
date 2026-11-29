// Run: node scripts/seedContent.js
// Puts the skills, services and experience that are built into the website into the database,
// so you can edit them from the admin panel. A kind of content that already has items is left alone.

const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']); // same DNS fix as server.js

const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const Skill = require('../src/models/Skill');
const Service = require('../src/models/Service');
const Experience = require('../src/models/Experience');

const SKILLS = {
  Frontend: [['HTML', 95], ['CSS', 90], ['JavaScript', 85], ['React', 90], ['Next.js', 80], ['TypeScript', 75], ['Tailwind CSS', 90]],
  Backend: [['Node.js', 85], ['Express', 80]],
  'Database & Cloud': [['MongoDB', 80], ['Firebase', 80]],
  Tools: [['Git & GitHub', 85], ['VS Code', 90]],
};

const SERVICES = [
  {
    title: 'Frontend Development',
    description: 'Pixel-perfect, accessible interfaces built with React, Next.js, Tailwind CSS and Framer Motion.',
    points: ['Responsive, mobile-first layouts', 'Reusable component libraries', 'Smooth animations and micro-interactions'],
    icon: 'code',
  },
  {
    title: 'Full-Stack MERN Apps',
    description: 'End-to-end web apps using MongoDB, Express, React and Node.js with secure authentication and APIs.',
    points: ['REST APIs with Express and MongoDB', 'JWT and Firebase authentication with roles', 'Stripe payments and third-party integrations'],
    icon: 'server',
  },
  {
    title: 'Next.js & SEO Sites',
    description: 'Marketing sites, portfolios and dashboards on Next.js with great Lighthouse scores and search visibility.',
    points: ['Server components, SSR and SSG', 'Metadata, Open Graph, sitemap and schema.org', 'Performance and Core Web Vitals tuning'],
    icon: 'search',
  },
  {
    title: 'Bug Fixes & Refactors',
    description: 'Quick, focused work on existing React and Node codebases: bug hunts, audits and refactors.',
    points: ['Clear root-cause diagnosis', 'Minimal-blast-radius fixes', 'Tests and documentation included'],
    icon: 'wrench',
  },
];

const EXPERIENCE = [
  {
    role: 'Freelance Web Developer',
    company: 'Self-employed',
    startDate: '2024',
    isCurrent: true,
    description: 'Designing and shipping full-stack MERN applications for clients across booking, healthcare and marketplace domains.',
  },
  {
    role: 'Web Development Course',
    company: 'Programming Hero',
    startDate: '2024',
    endDate: '2024',
    description:
      'Intensive hands-on training in modern frontend and full-stack development covering React, Node.js, Express, MongoDB, Firebase and deployment.',
  },
];

async function seed(Model, label, items) {
  if ((await Model.countDocuments({})) > 0) {
    console.log(`${label}: already has items, left alone.`);
    return;
  }
  await Model.insertMany(items.map((item, index) => ({ ...item, sortOrder: index + 1 })));
  console.log(`${label}: added ${items.length}.`);
}

(async () => {
  try {
    await connectDB();
    const skills = [];
    Object.entries(SKILLS).forEach(([category, list]) =>
      list.forEach(([name, level]) => skills.push({ name, category, level }))
    );
    await seed(Skill, 'Skills', skills);
    await seed(Service, 'Services', SERVICES);
    await seed(Experience, 'Experience', EXPERIENCE);
    console.log('\nDone. Edit them in the admin panel (Skills, Services, Experience).');
  } catch (err) {
    console.error('\nFailed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
