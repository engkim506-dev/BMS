const env = require('../config/env');

async function mlFetch(pathname, { method = 'GET', body, timeoutMs = env.ml.timeoutMs } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${env.ml.baseUrl}${pathname}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const data = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 503,
      error: err.name === 'AbortError' ? 'ML service timed out' : err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function checkMlHealth() {
  const res = await mlFetch('/health', { timeoutMs: 2000 });
  return { ok: res.ok, error: res.error };
}

module.exports = {
  mlFetch,
  checkMlHealth,
};
