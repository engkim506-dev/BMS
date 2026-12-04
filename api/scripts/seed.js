const fs = require('node:fs/promises');
const path = require('node:path');
const mysql = require('mysql2/promise');
const env = require('../src/config/env');

async function seed() {
  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    multipleStatements: true,
  });

  try {
    const seedPath = path.join(__dirname, '..', 'migrations', '002_seed_demo_data.sql');
    const sql = await fs.readFile(seedPath, 'utf8');
    await connection.query(sql);
    console.log('[db] Demo seed data applied successfully.');
  } finally {
    await connection.end();
  }
}

seed().catch((err) => {
  console.error('[db] Seed failed:', err.message);
  process.exit(1);
});
