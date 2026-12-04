const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const createHealthRouter = require('./routes/health');
const createContractsRouter = require('./routes/contracts');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createApp(deps = {}) {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '512kb' }));

  if (!env.isTest) {
    app.use(
      '/api/',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 300,
        standardHeaders: true,
        legacyHeaders: false,
      }),
    );
  }

  app.use(createHealthRouter(deps));
  app.use('/api', createContractsRouter(deps));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
