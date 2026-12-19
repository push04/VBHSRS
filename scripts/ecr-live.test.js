'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const store = require('../api/ecr/_lib/store');
const SAMPLE = { success: true, data: { station: { code: 'PNBE', name: 'Patna Jn', lat: 25.6, lng: 85.1 }, window: { from: '11:34', to: '17:34' }, count: 2, trains: [
  { train: { number: '12920', name: 'Malwa SF Express', type: 'Superfast Express', source: 'SVDK', destination: 'DADN' }, stop: { arrival: '13:35', departure: '13:45', isHalt: true, platform: '4' }, live: { type: 'at-station', delayMinutes: 12, expectedArrivalTime: 'x', expectedDepartureTime: 'y' } },
  { train: { number: '19313', name: 'X', type: 'Mail/Express', source: 'INDB', destination: 'PNBE' }, stop: { arrival: null, departure: '13:55', isHalt: true, platform: '3' }, live: { type: 'not-started', delayMinutes: 0 } }] }, meta: {} };
process.env.ECR_LIVE_REQUIRE_LOGIN = 'false';
function call(h, url, headers) { return new Promise(resolve => { const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ code: this.statusCode, body: JSON.parse(b), headers: this.headers }); } }; h({ method: 'GET', url, headers: headers || {} }, res); }); }
function load() { delete require.cache[require.resolve('../api/ecr/live.js')]; return require('../api/ecr/live.js'); }
test('off without key', async () => { delete process.env.RAILRADAR_API_KEY; const r = await call(load(), '/api/ecr/live?station=PNBE'); assert.equal(r.code, 503); assert.equal(r.body.error, 'not_configured'); });
test('validates station, trims, caches, never leaks the key', async () => {
  process.env.RAILRADAR_API_KEY = 'rg_SECRET_KEY_123'; store._reset(); let calls = 0, seen;
  global.fetch = async (u, o) => { calls++; seen = { u, o }; return { ok: true, status: 200, headers: { get: k => (k === 'x-ratelimit-remaining-month' ? '480' : null) }, json: async () => SAMPLE }; };
  const h = load();
  assert.equal((await call(h, '/api/ecr/live?station=../etc')).code, 400);
  const a = await call(h, '/api/ecr/live?station=pnbe');
  assert.equal(a.code, 200); assert.equal(a.body.trains[0].delay_min, 12); assert.equal(a.body.trains[0].number, '12920'); assert.equal(a.body.quota_remaining, 480); assert.equal(a.body.cached, false);
  assert.match(seen.u, /\/v1\/stations\/PNBE\/live/); assert.equal(seen.o.headers.Authorization, 'Bearer rg_SECRET_KEY_123');
  assert.ok(!JSON.stringify(a).includes('SECRET_KEY'));
  const b = await call(h, '/api/ecr/live?station=PNBE'); assert.equal(b.body.cached, true); assert.equal(calls, 1);
});
test('stops calling when the remaining quota is at the reserve', async () => {
  process.env.RAILRADAR_API_KEY = 'k'; store._reset(); await store.set('ecr:live:quota', { remaining: 10, at: Date.now() }); let calls = 0;
  global.fetch = async () => { calls++; return { ok: true, status: 200, headers: { get: () => null }, json: async () => SAMPLE }; };
  const r = await call(load(), '/api/ecr/live?station=GAYA'); assert.equal(r.code, 429); assert.equal(calls, 0);
});
test('maps upstream errors', async () => {
  process.env.RAILRADAR_API_KEY = 'k'; store._reset();
  global.fetch = async () => ({ ok: false, status: 404, headers: { get: () => null }, json: async () => ({}) });
  assert.equal((await call(load(), '/api/ecr/live?station=ZZZZ')).body.error, 'station_not_found');
  store._reset(); global.fetch = async () => { throw new Error('boom'); };
  assert.equal((await call(load(), '/api/ecr/live?station=GAYA')).code, 504);
});

test('login gate: needs a token, an approved profile, and never leaks the key', async () => {
  process.env.ECR_LIVE_REQUIRE_LOGIN = 'true'; process.env.RAILRADAR_API_KEY = 'k'; process.env.SUPABASE_URL = 'https://x.supabase.co'; process.env.SUPABASE_ANON_KEY = 'anon';
  const supa = require('../api/ecr/_lib/supa'); store._reset(); supa.verify._reset(); let upstream = 0;
  global.fetch = async (u, o) => {
    if (u.includes('/auth/v1/user')) return { ok: o.headers.Authorization === 'Bearer good' || o.headers.Authorization === 'Bearer pending', status: 200, json: async () => ({ id: o.headers.Authorization.endsWith('good') ? 'u1' : 'u2' }) };
    if (u.includes('/rest/v1/profiles')) return { ok: true, status: 200, json: async () => [{ role: 'staff', approved: u.includes('id=eq.u1') }] };
    upstream++; return { ok: true, status: 200, headers: { get: () => null }, json: async () => SAMPLE };
  };
  const h = load();
  assert.equal((await call(h, '/api/ecr/live?station=PNBE')).body.error, 'login_required');
  assert.equal((await call(h, '/api/ecr/live?station=PNBE', { authorization: 'Bearer bad' })).code, 401);
  const p = await call(h, '/api/ecr/live?station=PNBE', { authorization: 'Bearer pending' }); assert.equal(p.code, 403); assert.equal(p.body.error, 'not_approved');
  assert.equal(upstream, 0);
  const ok = await call(h, '/api/ecr/live?station=PNBE', { authorization: 'Bearer good' }); assert.equal(ok.code, 200); assert.equal(upstream, 1);
  assert.ok(!JSON.stringify(ok).includes('anon'));
  delete process.env.SUPABASE_URL; supa.verify._reset(); assert.equal((await call(load(), '/api/ecr/live?station=GAYA', { authorization: 'Bearer good' })).code, 503);
  process.env.ECR_LIVE_REQUIRE_LOGIN = 'false';
});

test('status endpoint reports configuration flags without secrets or a login', async () => {
  process.env.ECR_LIVE_REQUIRE_LOGIN = 'true'; process.env.RAILRADAR_API_KEY = 'SECRETKEY'; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_ANON_KEY;
  const r = await call(load(), '/api/ecr/live?status=1');
  assert.equal(r.code, 200); assert.deepEqual([r.body.login_required, r.body.sign_in_configured, r.body.live_feed_configured], [true, false, true]); assert.ok(!JSON.stringify(r).includes('SECRETKEY'));
  process.env.ECR_LIVE_REQUIRE_LOGIN = 'false';
});
