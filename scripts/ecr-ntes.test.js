'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const store = require('../api/ecr/_lib/store'), { parseSpot, delayMin } = require('../api/ecr/_lib/ntesparse');
const HTML = fs.readFileSync(path.join(__dirname, 'fixtures', 'ntes_spot_sample.html'), 'utf8');
const supa = require('../api/ecr/_lib/supa'); let signedIn = true; const realVerify = supa.verify; supa.verify = async () => (signedIn ? { ok: true } : realVerify({ headers: {} }));
function call(h, url) { return new Promise(resolve => { const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ code: this.statusCode, body: JSON.parse(b) }); } }; h({ method: 'GET', url, headers: {} }, res); }); }
const load = () => { delete require.cache[require.resolve('../api/ecr/ntes.js')]; return require('../api/ecr/ntes.js'); };
const mockFetch = (status, body, log) => { global.fetch = async (u, o) => { log && log.push({ u, o }); return { ok: status < 400, status, arrayBuffer: async () => Buffer.from(body, 'latin1') }; }; };

test('delayMin', () => { assert.equal(delayMin('On Time'), 0); assert.equal(delayMin('01:10'), 70); assert.equal(delayMin('00:08'), 8); assert.equal(delayMin('--'), null); });
test('parseSpot reads the train, position and per-stop delays', () => {
  const p = parseSpot(HTML);
  assert.equal(p.train.number, '13237'); assert.equal(p.train.from_code, 'PNBE'); assert.equal(p.stops.length, 30);
  assert.equal(p.current.code, 'GGJ'); assert.match(p.current.next, /Ayodhya Dham/);
  const jnu = p.stops.find(s => s.code === 'JNU'); assert.equal(jnu.arr.delay_min, 70); assert.equal(jnu.passed, true);
  assert.equal(p.stops[0].arr, null); assert.equal(p.stops[29].dep, null); assert.equal(p.stops.find(s => s.code === 'KOTA').passed, false);
});
test('parseSpot returns null for junk or an empty run', () => { assert.equal(parseSpot('<html>nothing</html>'), null); assert.equal(parseSpot(null), null); assert.equal(parseSpot('x'.repeat(5000)), null); });
test('off unless enabled', async () => { delete process.env.ECR_NTES_ENABLED; assert.equal((await call(load(), '/api/ecr/ntes?train=13237&start=PNBE&date=2026-12-19')).code, 503); });
test('validates input, POSTs once, caches, honest UA', async () => {
  process.env.ECR_NTES_ENABLED = 'true'; store._reset(); const log = []; mockFetch(200, HTML, log); const h = load();
  assert.equal((await call(h, '/api/ecr/ntes?train=abc&start=PNBE&date=2026-12-19')).code, 400);
  assert.equal((await call(h, '/api/ecr/ntes?train=13237&start=PNBE&date=2026-13-19')).code, 400);
  const a = await call(h, '/api/ecr/ntes?train=13237&start=pnbe&date=2026-12-19');
  assert.equal(a.code, 200); assert.equal(a.body.cached, false); assert.equal(a.body.train.name, 'PNBE KOTA EXP');
  assert.equal(log[0].o.method, 'POST'); assert.match(log[0].u, /jDate=19-Dec-2026/); assert.match(log[0].o.headers['User-Agent'], /student research/);
  const b = await call(h, '/api/ecr/ntes?train=13237&start=PNBE&date=2026-12-19'); assert.equal(b.body.cached, true); assert.equal(log.length, 1);
});
test('a block trips the breaker and stops further calls', async () => {
  process.env.ECR_NTES_ENABLED = 'true'; store._reset(); const log = []; mockFetch(403, 'blocked', log); const h = load();
  assert.equal((await call(h, '/api/ecr/ntes?train=13237&start=PNBE&date=2026-12-19')).code, 502);
  await store.set('ecr:ntes:last', { at: 0 });
  const r = await call(h, '/api/ecr/ntes?train=12301&start=HWH&date=2026-12-19'); assert.equal(r.code, 503); assert.equal(r.body.error, 'paused'); assert.equal(log.length, 1);
});
test('a CAPTCHA page pauses and is never bypassed', async () => {
  process.env.ECR_NTES_ENABLED = 'true'; store._reset(); const log = []; mockFetch(200, '<html>Please solve the CAPTCHA</html>', log); const h = load();
  const r = await call(h, '/api/ecr/ntes?train=13237&start=PNBE&date=2026-12-19'); assert.equal(r.body.error, 'captcha'); assert.equal(log.length, 1);
});
test('unknown run gives 404, not a guess', async () => {
  process.env.ECR_NTES_ENABLED = 'true'; store._reset(); mockFetch(200, '<html>' + 'x'.repeat(5000) + '</html>');
  assert.equal((await call(load(), '/api/ecr/ntes?train=13237&start=PNBE&date=2026-12-19')).code, 404);
});
test('needs a sign-in even when enabled', async () => {
  process.env.ECR_NTES_ENABLED = 'true'; store._reset(); signedIn = false; let calls = 0; global.fetch = async () => { calls++; throw new Error('no'); };
  const r = await call(load(), '/api/ecr/ntes?train=13237&start=PNBE&date=2026-12-19'); signedIn = true;
  assert.ok(r.code === 401 || r.code === 503); assert.equal(calls, 0);
});
