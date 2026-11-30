const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const { clientOrigin, nodeEnv, trustProxy } = require('./config/env');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { connectDB, ensureDB, explainDbError } = require('./config/db');

const app = express();

// Behind a hosting proxy, req.ip would be the proxy's address and every visitor would share
// one rate limit. Trusting the right number of proxy hops gives the visitor's real address.
app.set('trust proxy', trustProxy);

// --- Security & parsing middleware ---
app.use(helmet());
app.use(
  cors({
    origin: clientOrigin,
    credentials: true, // required for HTTP-only auth cookie
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

if (nodeEnv !== 'test') {
  app.use(morgan(nodeEnv === 'development' ? 'dev' : 'combined'));
}

// General rate limit for all API routes.
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

// --- Health check ---
// Open /api/health in a browser to see whether the API and its database work.
app.get('/api/health', async (req, res) => {
  try {
    await connectDB();
    // yourIp: the address the rate limits count for you. It should be your own internet address,
    // not a hosting address. If it is not, TRUST_PROXY needs a different number (see .env.example).
    res.json({ success: true, message: 'DevLedger API is running', env: nodeEnv, database: 'connected', yourIp: req.ip });
  } catch (err) {
    res.status(503).json({ success: false, message: 'DevLedger API is running', env: nodeEnv, database: explainDbError(err) });
  }
});

// Every other API route needs the database
app.use('/api', ensureDB);

// --- API routes ---
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/clients', require('./routes/client.routes'));
app.use('/api/projects', require('./routes/project.routes'));
app.use('/api/invoices', require('./routes/invoice.routes'));
app.use('/api/payments', require('./routes/payment.routes'));
app.use('/api/settings', require('./routes/settings.routes'));
app.use('/api/dashboard', require('./routes/dashboard.routes'));
app.use('/api/reports', require('./routes/report.routes'));
app.use('/api/inquiries', require('./routes/inquiry.routes'));
app.use('/api/profile', require('./routes/profile.routes'));
app.use('/api/portfolio-projects', require('./routes/portfolioProject.routes'));
app.use('/api/posts', require('./routes/post.routes'));
app.use('/api/uploads', require('./routes/upload.routes'));
const content = require('./routes/content.routes');
app.use('/api/skills', content.skillRoutes);
app.use('/api/services', content.serviceRoutes);
app.use('/api/experiences', content.experienceRoutes);
app.use('/api/testimonials', content.testimonialRoutes);
// Public routes: used by the website, no login needed (they have their own limits)
app.use('/api/public', require('./routes/public.routes'));

// --- Error handling (must be last) ---
app.use(notFound);
app.use(errorHandler);

module.exports = app;
