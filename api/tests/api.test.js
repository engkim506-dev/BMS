process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key-minimum-32-chars';
process.env.INGEST_KEY = 'test-nodered-ingest-key';

const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createApp } = require('../src/app');

function signToken(role, sub = 1) {
  return jwt.sign(
    { sub, email: `${role}@bms.local`, role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' },
  );
}

const app = createApp({
  pingDb: async () => ({ ok: true }),
  checkHaHealth: async () => ({ ok: true, mock: true }),
  checkMlHealth: async () => ({ ok: true }),
});

test('GET /health returns 200 ok liveness response', async () => {
  const res = await request(app).get('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.service, 'bms2-api');
});

test('GET /api/health reports Zone 2 dependencies', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.dependencies.mysql.ok, true);
  assert.equal(res.body.dependencies.homeAssistant.ok, true);
});

test('Contract A: GET /api/devices/discovery enforces X-Ingest-Key', async () => {
  const unauthorized = await request(app).get('/api/devices/discovery');
  assert.equal(unauthorized.status, 401);

  const authorized = await request(app)
    .get('/api/devices/discovery')
    .set('X-Ingest-Key', 'test-nodered-ingest-key');
  assert.equal(authorized.status, 200);
  assert.equal(authorized.body.poll_interval_seconds, 60);
  assert.ok(Array.isArray(authorized.body.devices));
});

test('Contract B: POST /api/energy validates kWh ranges and deduplicates timestamps', async () => {
  const res = await request(app)
    .post('/api/energy')
    .set('X-Ingest-Key', 'test-nodered-ingest-key')
    .send({
      readings: [
        { device_id: 1, value_kwh: 0.125, measured_at: '2026-12-04T07:00:00Z' },
        { device_id: 1, value_kwh: 0.125, measured_at: '2026-12-04T07:00:00Z' }, // duplicate
        { device_id: 2, value_kwh: -3.5, measured_at: '2026-12-04T07:00:00Z' },  // negative -> reject
        { device_id: 3, value_kwh: 9999, measured_at: '2026-12-04T07:00:00Z' },  // impossible -> reject
      ],
    });

  assert.equal(res.status, 200);
  assert.equal(res.body.accepted, 1);
  assert.equal(res.body.duplicates_skipped, 1);
  assert.equal(res.body.rejected, 2);
});

test('RBAC: viewer can read devices (200) but cannot toggle devices (403) or view users (403)', async () => {
  const viewerToken = signToken('viewer', 3);

  const readRes = await request(app)
    .get('/api/devices')
    .set('Authorization', `Bearer ${viewerToken}`);
  assert.equal(readRes.status, 200);

  const toggleRes = await request(app)
    .post('/api/devices/1/state')
    .set('Authorization', `Bearer ${viewerToken}`)
    .send({ state: 'off' });
  assert.equal(toggleRes.status, 403);

  const usersRes = await request(app)
    .get('/api/users')
    .set('Authorization', `Bearer ${viewerToken}`);
  assert.equal(usersRes.status, 403);
});

test('RBAC: staff can toggle devices (200) but only admin can access /api/users (200)', async () => {
  const staffToken = signToken('staff', 2);
  const adminToken = signToken('admin', 1);

  const staffToggle = await request(app)
    .post('/api/devices/1/state')
    .set('Authorization', `Bearer ${staffToken}`)
    .send({ state: 'off' });
  assert.equal(staffToggle.status, 200);

  const staffUsers = await request(app)
    .get('/api/users')
    .set('Authorization', `Bearer ${staffToken}`);
  assert.equal(staffUsers.status, 403);

  const adminUsers = await request(app)
    .get('/api/users')
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminUsers.status, 200);
});
