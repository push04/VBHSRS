'use strict';
/* GET /api/ecr/state?type=...  latest snapshot plus age. Public, short CDN cache. */
const store = require('./_lib/store');
module.exports = async function handler(req, res) {
  const type = new URL(req.url, 'http://x').searchParams.get('type');
  res.setHeader('Content-Type', 'application/json');
  if (!['network', 'mech', 'depot'].includes(type)) { res.statusCode = 400; return res.end('{"error":"type"}'); }
  const v = await store.get(`ecr:${type}:latest`);
  if (!v) { res.statusCode = 404; res.setHeader('Cache-Control', 'no-store'); return res.end('{"error":"no data yet"}'); }
  res.setHeader('Cache-Control', 'public, s-maxage=5, stale-while-revalidate=15');
  res.end(JSON.stringify({ age_s: Math.round((Date.now() - v.received_at) / 1000), snapshot: v.doc }));
};
