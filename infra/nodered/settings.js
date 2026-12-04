module.exports = {
  flowFile: 'flows.json',
  uiPort: process.env.PORT || 1880,
  functionGlobalContext: {
    apiInternalUrl: process.env.API_INTERNAL_URL || 'http://api:5000',
    haBaseUrl: process.env.HA_BASE_URL || 'http://homeassistant:8123',
    haToken: process.env.HA_TOKEN || '',
    ingestKey: process.env.INGEST_KEY || '',
  },
  logging: {
    console: {
      level: 'info',
      metrics: false,
      audit: false,
    },
  },
};
