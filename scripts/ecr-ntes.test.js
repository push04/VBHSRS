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
test('a block is reported with its reason and does not pause later reads', async () => {
  process.env.ECR_NTES_ENABLED = 'true'; store._reset(); const log = []; mockFetch(403, 'blocked', log); const h = load();
  const a = await call(h, '/api/ecr/ntes?train=13237&start=PNBE&date=2026-12-19'); assert.equal(a.code, 502); assert.match(a.body.message, /HTTP 403/);
  mockFetch(200, HTML, log); const b = await call(h, '/api/ecr/ntes?train=12301&start=HWH&date=2026-12-19'); assert.equal(b.code, 200); assert.equal(log.length, 2);
});
test('a CAPTCHA page is reported and never bypassed', async () => {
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

const fx = n => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');
const { parseStation, parseRoute, parseAvg, labelMin } = require('../api/ecr/_lib/ntesparse');
test('labelMin reads every delay wording', () => { assert.equal(labelMin('On Time'), 0); assert.equal(labelMin('01:19 Hrs.'), 79); assert.equal(labelMin('30 Mins.'), 30); assert.equal(labelMin('9 Mins'), 9); assert.equal(labelMin('??'), null); });
test('parseStation reads the board', () => {
  const b = parseStation(fx('ntes_station_sample.html')); assert.equal(b.trains.length, 6);
  const t = b.trains[0]; assert.match(t.number, /^\d{5}$/); assert.equal(t.platform, '8*'); assert.ok(t.arr.kind === 'source' || t.arr.delay_min != null);
  assert.ok(b.trains.some(x => x.arr && x.arr.delay_min > 0 || x.dep && x.dep.delay_min > 0));
});
test('parseRoute reads stops, km, platforms and delays', () => {
  const r = parseRoute(fx('ntes_route_sample.html')); assert.equal(r.train.number, '13237'); assert.equal(r.stops[0].code, 'PNBE'); assert.equal(r.stops[0].arr, null);
  assert.equal(r.stops[1].km, 10); assert.equal(r.stops[1].arr.delay_min, 9); assert.equal(r.stops[1].dep.delay_min, 10); assert.equal(r.stops[1].platform, '3'); assert.match(r.current, /Departed/);
});
test('parseAvg reads average delays', () => { const a = parseAvg(fx('ntes_avg_sample.html')); assert.equal(a.train.number, '13237'); assert.equal(a.stops[1].avg_arr_delay_min, 9); assert.equal(a.stops[0].avg_arr_delay_min, null); });
test('token pages: opens the site, takes the token, submits it with the cookie; caches', async () => {
  process.env.ECR_NTES_ENABLED = 'true'; store._reset(); const log = [];
  global.fetch = async (u, o) => {
    log.push({ u, o }); const hd = { getSetCookie: () => (/GetCSRFToken/.test(u) ? [] : ['JSESSIONID=abc; Path=/']) };
    const body = /GetCSRFToken/.test(u) ? '["tkname","tkvalue"]' : /LiveStation/.test(u) ? fx('ntes_station_sample.html') : /AverageDelay/.test(u) ? fx('ntes_avg_sample.html') : /fullR/.test(u) ? fx('ntes_route_sample.html') : '<html>home</html>';
    return { ok: true, status: 200, headers: hd, arrayBuffer: async () => Buffer.from(body) };
  };
  const h = load(), r = await call(h, '/api/ecr/ntes?kind=station&station=pnbe&hours=4'); assert.equal(r.code, 200); assert.equal(r.body.kind, 'station'); assert.equal(r.body.trains.length, 6);
  const post = log[log.length - 1]; assert.equal(post.o.method, 'POST'); assert.match(post.o.body, /tkname=tkvalue/); assert.match(post.o.body, /jFromStationInput=PNBE/); assert.match(post.o.headers.Cookie, /JSESSIONID=abc/); assert.equal(log.length, 3);
  assert.equal((await call(h, '/api/ecr/ntes?kind=station&station=PNBE&hours=4')).body.cached, true); assert.equal(log.length, 3);
  await store.set('ecr:ntes:last', { at: 0 });
  const rt = await call(h, '/api/ecr/ntes?kind=route&train=13237&date=2026-12-19'); assert.equal(rt.code, 200); assert.equal(rt.body.stops[1].code, 'DNR');
  await store.set('ecr:ntes:last', { at: 0 });
  const av = await call(h, '/api/ecr/ntes?kind=avg&train=13237'); assert.equal(av.code, 200); assert.equal(av.body.stops[1].avg_dep_delay_min, 9);
});
test('a missing token pauses instead of guessing', async () => {
  process.env.ECR_NTES_ENABLED = 'true'; store._reset(); let n = 0;
  global.fetch = async () => { n++; return { ok: true, status: 200, headers: { getSetCookie: () => [] }, arrayBuffer: async () => Buffer.from('not json') }; };
  const r = await call(load(), '/api/ecr/ntes?kind=avg&train=13237'); assert.equal(r.body.error, 'token_unavailable'); assert.equal(n, 2);
});
test('rejects bad kind and bad hours', async () => { process.env.ECR_NTES_ENABLED = 'true'; store._reset(); const h = load(); assert.equal((await call(h, '/api/ecr/ntes?kind=x')).code, 400); assert.equal((await call(h, '/api/ecr/ntes?kind=station&station=PNBE&hours=9')).code, 400); });

test('a timeout says why', async () => {
  process.env.ECR_NTES_ENABLED = 'true'; store._reset(); global.fetch = async () => { throw new Error('socket hang up'); };
  const a = await call(load(), '/api/ecr/ntes?train=13237&start=PNBE&date=2026-12-19'); assert.equal(a.code, 504); assert.match(a.body.message, /socket hang up/);
});
