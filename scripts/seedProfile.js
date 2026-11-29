// Run: node scripts/seedProfile.js          (saves the current website text, only if nothing is saved yet)
//      node scripts/seedProfile.js --force  (overwrites what is saved)
// Puts the profile text that is built into the website into the database,
// so you can edit it from the admin panel (Website menu).

const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']); // same DNS fix as server.js

const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const Profile = require('../src/models/Profile');

const PROFILE = {
  name: 'Md Obaidullah',
  fullName: 'Muhammad Obaidullah',
  role: 'Frontend Developer & MERN Stack Specialist',
  headline: 'I build fast, accessible web apps that people enjoy using.',
  intro:
    'I build modern, responsive, and accessible web applications using React, Next.js, Node.js, and Firebase. Passionate about clean code and user-focused design.',
  availability: 'Available for freelance & full-time roles',
  location: 'Dhaka, Bangladesh',
  email: 'sheikhmuhammadobaidullah@gmail.com',
  phone: '+880 1838 113030',
  whatsapp: '8801838113030',
  resumeUrl: '/Resume.pdf',
  photo: '',
  socials: [
    { label: 'GitHub', href: 'https://github.com/Obaidullah40' },
    { label: 'LinkedIn', href: 'https://linkedin.com/in/obaidullah30' },
    { label: 'Facebook', href: 'https://facebook.com/MdObaidullah30' },
  ],
  about: [
    'I am a frontend and MERN stack developer who loves shipping polished, accessible products. I focus on clean code, performance, and a delightful interface.',
    'I am Muhammad Obaidullah, a developer based in Dhaka, Bangladesh. I work mainly with React, Next.js and the MERN stack to build full-stack applications, marketing sites and internal tools.',
    'I care about three things: writing clean, maintainable code; shipping interfaces that work for everyone; and getting performance right so users never have to wait. I am open to freelance projects and full-time roles, especially around React, Next.js or full-stack JavaScript.',
  ],
  stats: [
    { value: '3+', label: 'Featured projects', hint: 'Real-world, client-based and personal' },
    { value: '10+', label: 'Technologies', hint: 'MERN, Firebase, Tailwind and more' },
    { value: '4+', label: 'Years of coding', hint: 'Hands-on coding and shipping' },
  ],
};

(async () => {
  try {
    await connectDB();
    const force = process.argv.includes('--force');
    const existing = await Profile.findOne({ key: 'main' });

    if (existing && !force) {
      console.log('\nA website profile is already saved. Nothing was changed. (Use --force to overwrite.)');
      return;
    }

    await Profile.findOneAndUpdate({ key: 'main' }, { $set: PROFILE }, { upsert: true, setDefaultsOnInsert: true });
    console.log('\nWebsite profile saved. You can now edit it in the admin panel, under Website.');
  } catch (err) {
    console.error('\nFailed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
