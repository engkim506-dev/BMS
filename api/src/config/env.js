const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });
dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';

const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: Number(process.env.API_PORT || process.env.PORT || 5000),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-only-jwt-secret-change-in-env-32chars',
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  },
  ingestKey: process.env.INGEST_KEY || 'dev-only-ingest-key-change-in-env',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || 'bms_db',
    user: process.env.DB_USER || 'bms_app',
    password: process.env.DB_PASSWORD || 'bms_local_app_change_me',
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  },
  ha: {
    baseUrl: (process.env.HA_BASE_URL || 'http://homeassistant:8123').replace(/\/$/, ''),
    token: process.env.HA_TOKEN || '',
    timeoutMs: Number(process.env.HA_TIMEOUT_MS || 5000),
    healthTimeoutMs: Number(process.env.HA_HEALTH_TIMEOUT_MS || 2000),
    mockMode: String(process.env.HA_MOCK_MODE || 'false').toLowerCase() === 'true',
  },
  mqtt: {
    url: process.env.MQTT_URL || 'mqtt://mosquitto:1883',
    username: process.env.MQTT_USERNAME || '',
    password: process.env.MQTT_PASSWORD || '',
  },
  ml: {
    baseUrl: (process.env.ML_SERVICE_URL || 'http://ml-service:8000').replace(/\/$/, ''),
    timeoutMs: Number(process.env.ML_TIMEOUT_MS || 5000),
  },
};

if (env.isProduction) {
  if (env.jwt.secret.startsWith('dev-only') || env.jwt.secret.startsWith('change-me')) {
    throw new Error('Unsafe JWT_SECRET in production environment');
  }
  if (env.ingestKey.startsWith('dev-only') || env.ingestKey.startsWith('change-me')) {
    throw new Error('Unsafe INGEST_KEY in production environment');
  }
}

module.exports = env;
