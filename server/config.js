require('dotenv').config();

module.exports = {
  PORT: parseInt(process.env.PORT, 10) || 3000,
  OPERATOR_KEY: process.env.OPERATOR_KEY || 'changeme',
  LEAD_TIME_MS: parseInt(process.env.LEAD_TIME_MS, 10) || 150,
  CLOCK_SYNC_INTERVAL: 30000,
  CLOCK_SYNC_SAMPLES: 5,
};
