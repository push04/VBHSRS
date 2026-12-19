'use strict';
const store = require('./_lib/store');
module.exports = async function handler(req, res) {
  const u = new URL(req.url, 'http://x'), type = u.searchParams.get('type');
  res.setHeader('Content-Type', 'application/json');
  if (!['network', 'mech', 'depot'].includes(type)) { res.statusCode = 400; return res.end('{"error":"type"}'); }
  const n = Math.min(200, Math.max(1, Number(u.searchParams.get('n')) || 50));
  res.setHeader('Cache-Control', 'public, s-maxage=10');
  res.end(JSON.stringify({ items: await store.history(`ecr:${type}:history`, n) }));
};
