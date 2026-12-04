const fs = require('node:fs/promises');
const path = require('node:path');
const mysql = require('mysql2/promise');
const env = require('../src/config/env');

async function runSqlFile(connection, filePath) {
  const sql = await fs.readFile(filePath, 'utf8');
  await connection.query(sql);
  console.log(`[db] Applied ${path.basename(filePath)}`);
}

async function migrate() {
  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    multipleStatements: true,
  });

  try {
    const schemaPath = path.join(__dirname, '..', 'migrations', '001_init_schema.sql');
    await runSqlFile(connection, schemaPath);
    console.log('[db] Schema migration complete.');
  } finally {
    await connection.end();
  }
}

migrate().catch((err) => {
  console.error('[db] Migration failed:', err.message);
  process.exit(1);
});
