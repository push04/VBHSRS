'use strict';
const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), fs = require('fs'), path = require('path');
process.env.ECR_INGEST_SECRET = 's'.repeat(40);
const { makeServer } = require('./ecr-dev-server.js');
const demo = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'ecr', 'data', 'demo_network.json'), 'utf8'));
let srv, base;
const sign = (body, ts) => 'sha256=' + crypto.createHmac('sha256', process.env.ECR_INGEST_SECRET).update(ts + '.' + body).digest('hex');
const post = (body, o = {}) => { const ts = o.ts || String(Math.floor(Date.now() / 1000)); return fetch(base + '/api/ecr/ingest?type=' + (o.type || 'network'), { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-ECR-Timestamp': ts, 'X-ECR-Signature': o.sig || sign(body, ts) } }); };
test.before(async () => { srv = makeServer(); await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());
test('good signature stored and readable', async () => {
  const body = JSON.stringify({ ...demo, snapshot_id: 'unique-aaaa-1' });
  assert.equal((await post(body)).status, 200);
  const j = await (await fetch(base + '/api/ecr/state?type=network')).json();
  assert.equal(j.snapshot.snapshot_id, 'unique-aaaa-1'); assert.ok(j.age_s >= 0);
});
test('duplicate snapshot_id is idempotent', async () => {
  const body = JSON.stringify({ ...demo, snapshot_id: 'unique-aaaa-1' });
  assert.equal((await (await post(body)).json()).duplicate, true);
});
test('tampered body rejected', async () => {
  const body = JSON.stringify({ ...demo, snapshot_id: 'unique-bbbb-2' }), ts = String(Math.floor(Date.now() / 1000));
  assert.equal((await post(body + ' ', { ts, sig: sign(body, ts) })).status, 401);
});
test('replay outside window rejected', async () => {
  const body = JSON.stringify({ ...demo, snapshot_id: 'unique-cccc-3' });
  assert.equal((await post(body, { ts: String(Math.floor(Date.now() / 1000) - 1000) })).status, 401);
});
test('schema failure and type mismatch rejected', async () => {
  const bad = JSON.stringify({ ...demo, snapshot_id: 'unique-dddd-4', trains: 'x' });
  assert.equal((await post(bad)).status, 422);
  assert.equal((await post(JSON.stringify({ ...demo, snapshot_id: 'unique-eeee-5' }), { type: 'mech' })).status, 422);
});
test('oversize body rejected', async () => {
  assert.equal((await post(JSON.stringify({ pad: 'x'.repeat(1100000) }))).status, 413);
});
test('health reports store kind', async () => { assert.equal((await (await fetch(base + '/api/ecr/health')).json()).store, 'memory'); });
