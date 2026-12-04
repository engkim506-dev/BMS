const env = require('../config/env');

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, _req, res, _next) {
  const status = err.statusCode || err.status || 500;
  const message =
    status >= 500 && env.isProduction
      ? 'Internal server error'
      : err.message || 'Internal server error';

  if (!env.isTest && status >= 500) {
    console.error('[api:error]', err.message);
  }

  res.status(status).json({
    success: false,
    error: message,
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
