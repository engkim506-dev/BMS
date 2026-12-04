const express = require('express');
const { pingDb } = require('../config/db');
const { checkHaHealth } = require('../services/haClient');
const { checkMlHealth } = require('../services/mlClient');

function createHealthRouter(deps = {}) {
  const router = express.Router();
  const dbCheck = deps.pingDb || pingDb;
  const haCheck = deps.checkHaHealth || checkHaHealth;
  const mlCheck = deps.checkMlHealth || checkMlHealth;

  // Fast container liveness probe
  router.get('/health', (_req, res) => {
    res.status(200).json({
      success: true,
      service: 'bms2-api',
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  // Detailed Zone 2/3 readiness report for dashboard & ops
  router.get('/api/health', async (_req, res) => {
    const [db, homeAssistant, mlService] = await Promise.all([
      dbCheck(),
      haCheck(),
      mlCheck(),
    ]);

    const degraded = !db.ok;
    res.status(degraded ? 503 : 200).json({
      success: !degraded,
      service: 'bms2-api',
      zone: 'Zone 2 — Core Vault',
      dependencies: {
        mysql: db,
        homeAssistant,
        mlService,
      },
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}

module.exports = createHealthRouter;
