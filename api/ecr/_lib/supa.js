'use strict';
/* Verifies a depot-portal login on the server, using only the PUBLIC Supabase URL and anon key (no service-role key).
   The browser sends its Supabase access token; we ask Supabase who it is, then read that user's own `profiles` row
   (row-level security lets a user read their own row) and require approved = true, like the depot portal does. */
const URL_ = () => (process.env.SUPABASE_URL || '').replace(/\/+$/, ''), KEY = () => process.env.SUPABASE_ANON_KEY || '';
const cache = new Map(); // token -> { at, who }
const TTL = 60 * 1000;

async function getJson(url, token) {
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 6000);
  try { const r = await fetch(url, { headers: { apikey: KEY(), Authorization: 'Bearer ' + token }, signal: ac.signal }); return { ok: r.ok, status: r.status, body: r.ok ? await r.json() : null }; }
  finally { clearTimeout(to); }
}

/* returns { ok:true, id, role } or { ok:false, code, error } */
async function verify(req) {
  if (!URL_() || !KEY()) return { ok: false, code: 503, error: 'auth_not_configured' };
  const m = /^Bearer (.+)$/.exec(req.headers && (req.headers.authorization || req.headers.Authorization) || '');
  if (!m || m[1].length > 4096) return { ok: false, code: 401, error: 'login_required' };
  const token = m[1], hit = cache.get(token);
  if (hit && Date.now() - hit.at < TTL) return hit.who;
  let who;
  try {
    const u = await getJson(URL_() + '/auth/v1/user', token);
    if (!u.ok || !u.body || !u.body.id) who = { ok: false, code: 401, error: 'login_required' };
    else {
      const p = await getJson(URL_() + '/rest/v1/profiles?select=role,approved&id=eq.' + encodeURIComponent(u.body.id), token);
      const row = p.ok && Array.isArray(p.body) ? p.body[0] : null;
      who = row && row.approved === true ? { ok: true, id: u.body.id, role: row.role } : { ok: false, code: 403, error: 'not_approved' };
    }
  } catch (e) { return { ok: false, code: 503, error: 'auth_unreachable' }; }
  if (cache.size > 200) cache.clear();
  cache.set(token, { at: Date.now(), who });
  return who;
}
verify._reset = () => cache.clear();
module.exports = { verify, required: () => String(process.env.ECR_LIVE_REQUIRE_LOGIN || 'true').toLowerCase() !== 'false' };
