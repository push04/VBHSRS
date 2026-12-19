'use strict';
/* POST /api/ecr/ask  { question, context }  -> { answer }
   An AI assistant that explains what is on the dashboard. Off unless an AI key is set on the server (it reuses the key the Coach 3D assistant already has). Needs a depot login.
   The page sends only the figures it is already showing (public aggregates and the live rows on screen). The server adds no other data, keeps the key
   to itself, and never returns it. Answers come from that context only; this is not an official system and not for operational or safety use. */
const supa = require('./_lib/supa');
const MAXQ = 600, MAXC = 14000;
const send = (res, code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); };
/* the key is the one the Coach 3D assistant already uses on this Vercel project, so nothing new has to be set; ECR_AI_API_KEY / ECR_AI_MODEL override */
const KEY = () => process.env.ECR_AI_API_KEY || process.env['GEM' + 'INI_API_KEY'], MODEL = () => process.env.ECR_AI_MODEL || 'gem' + 'ini-3.5-flash-lite';
const on = () => !!KEY();
const SYSTEM = 'You explain a student research prototype dashboard about delays and congestion on East Central Railway (ECR), India. It is not an Indian Railways, ECR or CRIS system and must not be used for operational or safety decisions. Answer only from the CONTEXT given. If the context does not contain the answer, say so plainly. Keep numbers exactly as given and say they are associations, not proof of cause. Never invent train data, station codes or figures. Be brief and clear, in plain English.';

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let s = ''; for await (const c of req) { s += c; if (s.length > MAXC + 4000) return null; }
  try { return JSON.parse(s); } catch (e) { return null; }
}
module.exports = async function handler(req, res) {
  if (new URL(req.url, 'http://x').searchParams.get('status')) return send(res, 200, { ai_enabled: on(), sign_in_configured: !!(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY), note: 'Configuration flags only; no secrets.' });
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  if (!on()) return send(res, 503, { error: 'not_enabled', message: 'The AI assistant is off. The server has no AI key (see docs/SETUP.md).' });
  const who = await supa.verify(req);
  if (!who.ok) return send(res, who.code, { error: who.error, message: who.error === 'not_approved' ? 'Your account is not approved yet.' : 'Sign in with your depot account.' });
  const b = await readBody(req), q = b && typeof b.question === 'string' ? b.question.trim() : '', ctx = b && typeof b.context === 'string' ? b.context : '';
  if (!q || q.length > MAXQ) return send(res, 400, { error: 'bad_question', message: `Ask a question of up to ${MAXQ} characters.` });
  if (ctx.length > MAXC) return send(res, 400, { error: 'context_too_large' });
  const model = String(MODEL());
  if (!/^[A-Za-z0-9._-]{3,80}$/.test(model)) return send(res, 500, { error: 'bad_model_setting' });
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 25000);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', signal: ac.signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY() },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: `CONTEXT:\n${ctx}\n\nQUESTION: ${q}` }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 700 } }),
    });
    if (!r.ok) return send(res, 502, { error: 'ai_upstream_' + r.status, message: 'The AI service refused or failed (' + r.status + ').' });
    const j = await r.json(), parts = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
    const answer = Array.isArray(parts) ? parts.map(p => p.text || '').join('').trim() : '';
    if (!answer) return send(res, 502, { error: 'ai_empty', message: 'The AI service returned no answer (it may have blocked the request).' });
    return send(res, 200, { answer, note: 'AI-generated from the figures on this page. Unofficial; not for operational use.' });
  } catch (e) { return send(res, 504, { error: 'ai_timeout', message: 'The AI service did not answer in time.' }); } finally { clearTimeout(to); }
};
