// Run: node scripts/seedPortfolioProjects.js          (adds the projects that are not saved yet)
//      node scripts/seedPortfolioProjects.js --force  (also refreshes the text of saved ones; pictures are kept)
// Puts the projects of the website into the database, so you can edit them and
// add screenshots from the admin panel (Portfolio menu).

const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']); // same DNS fix as server.js

const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const PortfolioProject = require('../src/models/PortfolioProject');

const CLIENT = 'AHS Properties & Development Ltd.';

const PROJECTS = [
  {
    slug: 'ahs-properties',
    title: 'AHS Properties',
    tagline: 'Corporate website for AHS Properties & Development Ltd.',
    year: '2026',
    description: 'A corporate website built for AHS Properties & Development Ltd. (edit this text in Admin, Portfolio).',
    features: [],
    technologies: [],
    liveUrl: 'https://ahspdl.com',
    codeUrl: '',
    clientName: CLIENT,
    accent: 'teal',
    icon: '🏢',
    sortOrder: 1,
  },
  {
    slug: 'ahs-enterprise',
    title: 'AHS Enterprise',
    tagline: 'Website for AHS Enterprise',
    year: '2026',
    description: 'A website built for AHS Enterprise, as a separate project for the same client (edit this text in Admin, Portfolio).',
    features: [],
    technologies: [],
    liveUrl: 'https://ahs-groupbd.com',
    codeUrl: '',
    clientName: CLIENT,
    accent: 'indigo',
    icon: '🏗️',
    sortOrder: 2,
  },
  {
    slug: 'garilagbe',
    title: 'GariLagbe',
    tagline: 'Full-stack car rental and job platform',
    year: '2025',
    description:
      'A full-stack platform where users can browse, book and manage cars, and recruiters can post jobs and track applicants. Built with Firebase authentication, JWT-secured APIs and a responsive interface.',
    features: [
      'Browse, book and manage cars',
      'Recruiters can post jobs and track applicants',
      'Firebase authentication',
      'JWT-secured APIs',
      'Responsive interface',
    ],
    technologies: ['React', 'Tailwind CSS', 'DaisyUI', 'Express.js', 'MongoDB', 'Firebase Auth', 'JWT', 'Axios'],
    liveUrl: 'https://assignment-11-garilagbe.web.app',
    codeUrl: 'https://github.com/Obaidullah40/GariLagbe-client',
    clientName: '',
    accent: 'teal',
    icon: '🚗',
    sortOrder: 3,
  },
  {
    slug: 'blood-donation',
    title: 'Blood Donation',
    tagline: 'MERN platform connecting donors and recipients',
    year: '2025',
    description:
      'A MERN stack web application that connects blood donors with recipients. Features include dashboards, secure authentication, donation management, blogs and Stripe funding.',
    features: ['Dashboards', 'Secure authentication', 'Donation management', 'Blogs', 'Stripe funding'],
    technologies: ['React', 'Tailwind CSS', 'DaisyUI', 'Express.js', 'MongoDB', 'Firebase Auth', 'Stripe Payments'],
    liveUrl: 'https://blood-donation-91267.web.app/',
    codeUrl: 'https://github.com/Obaidullah40/blood-donation-client',
    clientName: '',
    accent: 'rose',
    icon: '🩸',
    sortOrder: 4,
  },
  {
    slug: 'freelance-marketplace',
    title: 'Freelance Task Marketplace',
    tagline: 'Post, browse and bid on freelance tasks',
    year: '2024',
    description:
      'A full-stack freelance marketplace where users can post, browse and bid on tasks. It includes authentication, role-based access and full CRUD operations.',
    features: ['Post, browse and bid on tasks', 'Authentication', 'Role-based access', 'Create, read, update and delete tasks'],
    technologies: ['React', 'Tailwind CSS', 'DaisyUI', 'Firebase Auth', 'Node.js', 'Express.js', 'MongoDB'],
    liveUrl: 'https://a10-freelancemarketplace.web.app/',
    codeUrl: 'https://github.com/Obaidullah40',
    clientName: '',
    accent: 'indigo',
    icon: '💼',
    sortOrder: 5,
  },
];

(async () => {
  try {
    await connectDB();
    const force = process.argv.includes('--force');
    let added = 0;
    let refreshed = 0;
    let skipped = 0;

    for (const project of PROJECTS) {
      const existing = await PortfolioProject.findOne({ slug: project.slug });
      if (!existing) {
        await PortfolioProject.create(project);
        added += 1;
      } else if (force) {
        // text is refreshed; screenshots, order and published state you set in the admin are kept
        const { sortOrder, ...text } = project;
        existing.set(text);
        await existing.save();
        refreshed += 1;
      } else {
        skipped += 1;
      }
    }

    console.log(`\nDone. Added ${added}, refreshed ${refreshed}, left as they were ${skipped}.`);
    console.log('Edit them in the admin panel, under Portfolio.');
  } catch (err) {
    console.error('\nFailed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
