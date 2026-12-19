'use strict';
const store = require('./_lib/store');
module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
  const hb = await store.get('ecr:heartbeat');
  res.end(JSON.stringify({ store: store.kind(), secret_configured: (process.env.ECR_INGEST_SECRET || '').length >= 32, heartbeat_age_s: hb ? Math.round((Date.now() - hb.at) / 1000) : null, agent: hb ? hb.agent : null, schema_versions: ['1.0.0'] }));
};
