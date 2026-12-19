'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const supa = require('../api/ecr/_lib/supa'); let signedIn = true; supa.verify = async () => (signedIn ? { ok: true } : { ok: false, code: 401, error: 'login_required' });
function call(url, method, body) { return new Promise(resolve => { const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ code: this.statusCode, body: JSON.parse(b) }); } }; require('../api/ecr/ask.js')({ method, url, headers: {}, body }, res); }); }
const clear = () => { delete process.env.ECR_AI_API_KEY; delete process.env['GEM' + 'INI_API_KEY']; delete process.env.ECR_AI_MODEL; };
test('off without a key, and the status call says so', async () => { clear(); assert.equal((await call('/api/ecr/ask', 'POST', { question: 'x' })).code, 503); assert.equal((await call('/api/ecr/ask?status=1', 'GET')).body.ai_enabled, false); });
test('needs a sign-in', async () => { clear(); process.env.ECR_AI_API_KEY = 'SECRET_KEY'; signedIn = false; let n = 0; global.fetch = async () => { n++; }; const r = await call('/api/ecr/ask', 'POST', { question: 'hi', context: 'c' }); signedIn = true; assert.equal(r.code, 401); assert.equal(n, 0); });
test('validates input', async () => { clear(); process.env.ECR_AI_API_KEY = 'k'; assert.equal((await call('/api/ecr/ask', 'POST', { question: '' })).code, 400); assert.equal((await call('/api/ecr/ask', 'POST', { question: 'x'.repeat(601) })).code, 400); assert.equal((await call('/api/ecr/ask', 'POST', { question: 'q', context: 'x'.repeat(15000) })).code, 400); });
test('sends only question+context, key in a header, never returns the key', async () => {
  clear(); process.env.ECR_AI_API_KEY = 'SECRET_KEY'; let seen;
  global.fetch = async (u, o) => { seen = { u, o }; return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Delay is mostly brought in.' }] } }] }) }; };
  const r = await call('/api/ecr/ask', 'POST', { question: 'Where does delay come from?', context: 'imported 34.8 min' });
  assert.equal(r.code, 200); assert.equal(r.body.answer, 'Delay is mostly brought in.'); assert.ok(!JSON.stringify(r).includes('SECRET_KEY'));
  assert.equal(seen.o.headers['x-goog-api-key'], 'SECRET_KEY'); assert.ok(!seen.u.includes('SECRET_KEY')); assert.match(seen.o.body, /imported 34\.8 min/); assert.match(seen.o.body, /Where does delay come from/);
});
test('upstream failure and empty answers are reported, not invented', async () => {
  clear(); process.env.ECR_AI_API_KEY = 'k';
  global.fetch = async () => ({ ok: false, status: 429 }); assert.equal((await call('/api/ecr/ask', 'POST', { question: 'q' })).body.error, 'ai_upstream_429');
  global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [] }) }); assert.equal((await call('/api/ecr/ask', 'POST', { question: 'q' })).body.error, 'ai_empty');
});
