const env = require('../config/env');

/**
 * Home Assistant REST client (Zone 2 -> Zone 3).
 * Implements the 4 core endpoints defined in BMS2 README:
 *   GET  /api/                              (2s health check)
 *   GET  /api/states                        (reconcile all entities)
 *   GET  /api/states/<entity_id>            (single entity state)
 *   POST /api/services/<domain>/<service>   (5s device control command)
 */
async function haFetch(pathname, { method = 'GET', body, timeoutMs = env.ha.timeoutMs } = {}) {
  if (env.ha.mockMode) {
    return {
      ok: true,
      status: 200,
      mock: true,
      data: { message: 'Home Assistant mock mode active', path: pathname, body: body || null },
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${env.ha.baseUrl}${pathname}`, {
      method,
      headers: {
        Authorization: `Bearer ${env.ha.token}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const data = await response.json().catch(() => null);
    return {
      ok: response.ok,
      status: response.status,
      mock: false,
      data,
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      mock: false,
      error: err.name === 'AbortError' ? 'Home Assistant request timed out' : err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function checkHaHealth() {
  const res = await haFetch('/api/', { timeoutMs: env.ha.healthTimeoutMs });
  return { ok: res.ok, mock: Boolean(res.mock), error: res.error };
}

async function getStates() {
  return haFetch('/api/states');
}

async function getEntityState(entityId) {
  return haFetch(`/api/states/${encodeURIComponent(entityId)}`);
}

async function callService(domain, service, payload) {
  return haFetch(`/api/services/${encodeURIComponent(domain)}/${encodeURIComponent(service)}`, {
    method: 'POST',
    body: payload,
  });
}

module.exports = {
  checkHaHealth,
  getStates,
  getEntityState,
  callService,
};
