'use strict';
/* POST /api/ecr/ingest?type=network|mech|depot  (HMAC signed by the PC agent). */
const store = require('./_lib/store'), { verify, readRaw } = require('./_lib/auth'), { validate } = require('./_lib/validate');
const MAX = 1024 * 1024, TYPES = ['network', 'mech', 'depot'];
const out = (res, code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); };

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return out(res, 405, { error: 'method' });
  const type = new URL(req.url, 'http://x').searchParams.get('type');
  if (!TYPES.includes(type)) return out(res, 400, { error: 'type' });
  if (!/^application\/json/i.test(req.headers['content-type'] || '')) return out(res, 415, { error: 'content-type' });
  let raw;
  try { raw = await readRaw(req, MAX); } catch (e) { return out(res, e.code === 413 ? 413 : 400, { error: e.message }); }
  if (raw.length > MAX) return out(res, 413, { error: 'too large' });
  if (!verify(process.env.ECR_INGEST_SECRET, raw, req.headers['x-ecr-timestamp'], req.headers['x-ecr-signature'])) return out(res, 401, { error: 'bad signature' });
  let doc; try { doc = JSON.parse(raw.toString('utf8')); } catch (e) { return out(res, 400, { error: 'json' }); }
  if (doc.schema_version !== '1.0.0') return out(res, 422, { error: 'unsupported schema_version' });
  if (doc.snapshot_type !== type) return out(res, 422, { error: 'type mismatch' });
  const errs = validate(type, doc); if (errs.length) return out(res, 422, { error: 'schema', details: errs });
  const key = req.headers['idempotency-key'] || doc.snapshot_id;
  if (!(await store.setNX(`ecr:idem:${type}:${key}`, 600))) return out(res, 200, { ok: true, duplicate: true });
  const now = Date.now();
  await store.set(`ecr:${type}:latest`, { received_at: now, doc });
  await store.pushHistory(`ecr:${type}:history`, { received_at: now, snapshot_id: doc.snapshot_id, generated_at: doc.generated_at, kpis: doc.kpis || null }, 200);
  await store.set('ecr:heartbeat', { at: now, agent: doc.agent, mode: doc.mode });
  return out(res, 200, { ok: true });
};
module.exports.config = { api: { bodyParser: false } };
