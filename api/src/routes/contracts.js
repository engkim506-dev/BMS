const express = require('express');
const { requireAuth, requireRole, requireIngestKey } = require('../middleware/auth');

const MAX_5MIN_KWH = 50;

function createContractsRouter(deps = {}) {
  const router = express.Router();

  const defaultDevices = [
    {
      id: 1,
      label: 'Meeting Room 1 AC',
      type: 'ac',
      ha_entity_id: 'climate.meeting_room_ac_1',
      current_state: 'cool',
      supports_temperature: true,
      target_temperature: 24.0,
      wattage: 1500,
      is_active: true,
    },
    {
      id: 2,
      label: 'Study Room Light 1',
      type: 'light',
      ha_entity_id: 'switch.study_light_1',
      current_state: 'on',
      supports_temperature: false,
      target_temperature: null,
      wattage: 60,
      is_active: true,
    },
    {
      id: 3,
      label: 'Lobby Fan 2',
      type: 'switch',
      ha_entity_id: 'switch.lobby_fan_2',
      current_state: 'off',
      supports_temperature: false,
      target_temperature: null,
      wattage: 75,
      is_active: true,
    },
  ];

  // Contract A: Node-RED 60-second device discovery poll
  router.get('/devices/discovery', requireIngestKey, async (_req, res, next) => {
    try {
      const devices = deps.listDiscoveryDevices
        ? await deps.listDiscoveryDevices()
        : defaultDevices;

      res.status(200).json({
        success: true,
        poll_interval_seconds: 60,
        devices,
      });
    } catch (err) {
      next(err);
    }
  });

  // Contract B: Node-RED 5-minute batch energy ingestion + range validation
  router.post('/energy', requireIngestKey, async (req, res, next) => {
    try {
      const readings = req.body && req.body.readings;
      if (!Array.isArray(readings)) {
        return res.status(400).json({
          success: false,
          error: 'Payload must contain a readings array',
        });
      }

      let accepted = 0;
      let rejected = 0;
      const seenKeys = new Set();
      let duplicatesSkipped = 0;

      for (const row of readings) {
        const deviceId = Number(row && row.device_id);
        const valueKwh = Number(row && row.value_kwh);
        const measuredAt = row && row.measured_at;

        if (
          !Number.isInteger(deviceId) ||
          deviceId <= 0 ||
          !Number.isFinite(valueKwh) ||
          valueKwh < 0 ||
          valueKwh > MAX_5MIN_KWH ||
          !measuredAt ||
          Number.isNaN(Date.parse(measuredAt))
        ) {
          rejected += 1;
          continue;
        }

        const dedupeKey = `${deviceId}:${new Date(measuredAt).toISOString()}`;
        if (seenKeys.has(dedupeKey)) {
          duplicatesSkipped += 1;
          continue;
        }
        seenKeys.add(dedupeKey);
        accepted += 1;
      }

      if (deps.saveEnergyBatch && accepted > 0) {
        await deps.saveEnergyBatch(readings);
      }

      return res.status(200).json({
        success: true,
        accepted,
        rejected,
        duplicates_skipped: duplicatesSkipped,
        alerts_created: 0,
      });
    } catch (err) {
      return next(err);
    }
  });

  // Protected RBAC verification routes for Phase 2/3 integration tests
  router.get('/devices', requireAuth, requireRole('admin', 'staff', 'viewer'), (_req, res) => {
    res.status(200).json({
      success: true,
      devices: defaultDevices,
    });
  });

  router.post('/devices/:id/state', requireAuth, requireRole('admin', 'staff'), (req, res) => {
    const { state } = req.body || {};
    if (!['on', 'off', 'cool'].includes(state)) {
      return res.status(400).json({
        success: false,
        error: "state must be one of: 'on', 'off', 'cool'",
      });
    }
    return res.status(200).json({
      success: true,
      device_id: Number(req.params.id),
      state,
      note: 'Phase 2 contract stub — Phase 3 wires live Home Assistant + MySQL transaction',
    });
  });

  router.get('/users', requireAuth, requireRole('admin'), (_req, res) => {
    res.status(200).json({
      success: true,
      users: [],
    });
  });

  return router;
}

module.exports = createContractsRouter;
