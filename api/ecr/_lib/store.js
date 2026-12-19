'use strict';
/* Latest-snapshot store: Upstash/Vercel KV over REST when env is set, otherwise an in-memory mock (local dev, tests). */
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const mem = new Map();

async function cmd(args) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error('store ' + r.status);
  return (await r.json()).result;
}
const real = () => !!(URL_ && TOKEN);

module.exports = {
  kind: () => (real() ? 'upstash' : 'memory'),
  async get(k) { if (real()) { const v = await cmd(['GET', k]); return v ? JSON.parse(v) : null; } return mem.has(k) ? JSON.parse(mem.get(k)) : null; },
  async set(k, v) { const s = JSON.stringify(v); if (real()) return cmd(['SET', k, s]); mem.set(k, s); },
  /* returns true if the key was newly set (idempotency) */
  async setNX(k, ttl) { if (real()) return (await cmd(['SET', k, '1', 'NX', 'EX', String(ttl)])) === 'OK'; if (mem.has(k)) return false; mem.set(k, '1'); return true; },
  async pushHistory(k, v, cap) {
    if (real()) { await cmd(['LPUSH', k, JSON.stringify(v)]); return cmd(['LTRIM', k, '0', String(cap - 1)]); }
    const a = mem.has(k) ? JSON.parse(mem.get(k)) : []; a.unshift(v); mem.set(k, JSON.stringify(a.slice(0, cap)));
  },
  async history(k, n) { if (real()) return (await cmd(['LRANGE', k, '0', String(n - 1)])).map(JSON.parse); return (mem.has(k) ? JSON.parse(mem.get(k)) : []).slice(0, n); },
  _reset() { mem.clear(); },
};
