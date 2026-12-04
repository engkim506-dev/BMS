const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({
      success: false,
      error: 'Authentication token is required',
    });
  }

  try {
    const payload = jwt.verify(token, env.jwt.secret);
    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
    };
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      error: 'Invalid or expired authentication token',
    });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient role permissions for this action',
      });
    }
    return next();
  };
}

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function requireIngestKey(req, res, next) {
  const provided = req.headers['x-ingest-key'];
  if (!provided || !safeCompare(provided, env.ingestKey)) {
    return res.status(401).json({
      success: false,
      error: 'Invalid or missing X-Ingest-Key',
    });
  }
  return next();
}

module.exports = {
  requireAuth,
  requireRole,
  requireIngestKey,
};
