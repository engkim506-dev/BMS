const env = require('./config/env');
const { createApp } = require('./app');
const { closePool } = require('./config/db');

const app = createApp();

const server = app.listen(env.port, '0.0.0.0', () => {
  console.log(`[bms2-api] Zone 2 Core API listening on http://0.0.0.0:${env.port}`);
});

async function shutdown(signal) {
  console.log(`[bms2-api] Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
