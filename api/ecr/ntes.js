'use strict';
/* GET /api/ecr/ntes?kind=...  Reads public NTES (Indian Railways) pages on request and returns them as JSON.
   kind=spot    &train=13237&start=PNBE&date=2026-12-19   live position + per-stop delay (spot-train map)
   kind=route   &train=13237&date=2026-12-19              full route incl. platform and km (running status)
   kind=station &station=PNBE[&hours=2|4|8]               trains due at a station with delay and platform (Live Station)
   kind=avg     &train=13237                              historical average delay per stop (Average Delay)
   Off unless ECR_NTES_ENABLED=true. Always needs a depot login. Each read is cached for 5 minutes, calls are spaced at least 2 s apart, there is a
   daily cap, and the user-agent is honest. The pages other than "spot" want the same session cookie and one-time token NTES's own web page uses;
   this takes them the way a browser does. On any block, HTTP error, CAPTCHA, timeout or changed layout it pauses for 30 minutes. It never solves or
   avoids a CAPTCHA. Whoever deploys it must check NTES's terms of use (docs/DATA_SOURCES.md section O). */
const store = require('./_lib/store'), supa = require('./_lib/supa'), P = require('./_lib/ntesparse');
const BASE = 'https://enquiry.indianrail.gov.in/mntes/', TTL = 5 * 60 * 1000, GAP = 2000, BREAK = 30 * 60 * 1000;
const DAILY = () => Number(process.env.ECR_NTES_DAILY_MAX || 300), MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const UA = 'ECR-OPT student research prototype (open source; on-demand, cached, rate-limited)';
const send = (res, code, obj, extra) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); if (extra) for (const [k, v] of Object.entries(extra)) res.setHeader(k, v); res.end(JSON.stringify(obj)); };
class Stop extends Error { constructor(code, error, message, reason) { super(error); this.code = code; this.error = error; this.msg = message; this.reason = reason; } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function http(url, opt, cookie) {
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 10000);
  try {
    const headers = { 'User-Agent': UA, ...(opt.headers || {}), ...(cookie ? { Cookie: cookie } : {}) };
    const r = await fetch(url, { method: opt.method || 'GET', headers, body: opt.body, signal: ac.signal });
    const text = Buffer.from(await r.arrayBuffer()).toString('utf8');
    let sc = []; try { sc = r.headers && r.headers.getSetCookie ? r.headers.getSetCookie() : []; } catch (e) { /* none */ }
    return { ok: r.ok, status: r.status, text, cookies: sc.map(c => c.split(';')[0]) };
  } finally { clearTimeout(to); }
}
const form = f => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(f).toString() });
const check = r => { if (!r.ok) throw new Stop(502, 'upstream_' + r.status, 'NTES refused or failed; reads paused for 30 minutes.', 'HTTP ' + r.status); if (/captcha/i.test(r.text)) throw new Stop(503, 'captcha', 'NTES asked for a CAPTCHA. Reads are paused; this site does not try to get around it.', 'captcha shown'); return r; };

/* the spot-train page needs nothing but the form */
async function getSpot(q) {
  const f = { opt: 'map', subOpt: 'spot', trainNo: q.train, jStation: q.start, jDate: q.ntesDate, arrDepFlag: 'D', from: 'N' };
  return check(await http(BASE + 'TrnMap?' + new URLSearchParams(f).toString(), form(f))).text;
}
/* the other pages: open the site (session cookie), take the one-time token its own page takes, then submit the form */
async function getWithToken(path, fields) {
  const home = check(await http(BASE, {})), jar = home.cookies.join('; ');
  await sleep(1000);
  const tk = check(await http(BASE + 'GetCSRFToken?t=' + Date.now(), {}, jar));
  let pair; try { pair = JSON.parse(tk.text); } catch (e) { /* handled below */ }
  if (!Array.isArray(pair) || pair.length !== 2) throw new Stop(502, 'token_unavailable', 'NTES did not hand out a session token.', 'no token');
  await sleep(1000);
  return check(await http(BASE + path, form({ ...fields, lan: 'en', [pair[0]]: pair[1] }), [jar, ...tk.cookies].filter(Boolean).join('; '))).text;
}

const KINDS = {
  spot: { need: ['train', 'start', 'date'], key: q => `${q.train}:${q.start}:${q.ntesDate}`, get: getSpot, parse: P.parseSpot },
  route: { need: ['train', 'date'], key: q => `${q.train}:${q.ntesDate}`, get: q => getWithToken(`tr?opt=TrainRunning&subOpt=fullR&trainNo=${q.train}&jDate=${q.ntesDate}`, { trainNo: q.train, jDate: q.ntesDate }), parse: P.parseRoute },
  station: { need: ['station'], key: q => `${q.station}:${q.hours}`, get: q => getWithToken('q?opt=LiveStation&subOpt=show', { jFromStationInput: q.station, jToStationInput: '', nHr: q.hours }), parse: P.parseStation },
  avg: { need: ['train'], key: q => q.train, get: q => getWithToken(`q?opt=AverageDelay&subOpt=show&trainNo=${q.train}`, { trainNo: q.train }), parse: P.parseAvg },
};

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'method' });
  const on = String(process.env.ECR_NTES_ENABLED || '').toLowerCase() === 'true';
  if (new URL(req.url, 'http://x').searchParams.get('status')) return send(res, 200, { ntes_enabled: on, login_required: true, sign_in_configured: !!(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY), note: 'Configuration flags only; no secrets.' });
  if (String(process.env.ECR_NTES_ENABLED || '').toLowerCase() !== 'true') return send(res, 503, { error: 'not_enabled', message: 'The NTES reader is off. Set ECR_NTES_ENABLED=true on the server to turn it on (see docs/SETUP.md for the terms-of-use note).' });
  const who = await supa.verify(req);
  if (!who.ok) return send(res, who.code, { error: who.error, message: who.error === 'not_approved' ? 'Your account is not approved yet.' : 'Sign in with your depot account.' });
  const sp = new URL(req.url, 'http://x').searchParams, kind = sp.get('kind') || 'spot', K = KINDS[kind];
  if (!K) return send(res, 400, { error: 'bad_kind', message: 'kind must be spot, route, station or avg.' });
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(sp.get('date') || '')), hours = String(sp.get('hours') || '4');
  const q = { train: String(sp.get('train') || ''), start: String(sp.get('start') || '').toUpperCase(), station: String(sp.get('station') || '').toUpperCase(), hours, ntesDate: dm && +dm[2] >= 1 && +dm[2] <= 12 ? `${dm[3]}-${MON[+dm[2] - 1]}-${dm[1]}` : '' };
  const ok = { train: /^\d{5}$/.test(q.train), start: /^[A-Z]{2,5}$/.test(q.start), station: /^[A-Z]{2,5}$/.test(q.station), date: !!q.ntesDate };
  if (!K.need.every(n => ok[n]) || !['2', '4', '8'].includes(hours)) return send(res, 400, { error: 'bad_input', message: 'Missing or invalid: ' + K.need.filter(n => !ok[n]).join(', ') + (['2', '4', '8'].includes(hours) ? '' : ' hours (2, 4 or 8)') });
  const ck = `ecr:ntes:${kind}:${K.key(q)}`, hit = await store.get(ck);
  if (hit && Date.now() - hit.at < TTL) return send(res, 200, { ...hit.body, cached: true, age_s: Math.round((Date.now() - hit.at) / 1000) });
  const brk = await store.get('ecr:ntes:breaker');
  if (brk && Date.now() - brk.at < BREAK) return send(res, 503, { error: 'paused', message: 'NTES reads are paused after an error or block. Not retrying until ' + new Date(brk.at + BREAK).toISOString() + '.', reason: brk.reason });
  const day = 'ecr:ntes:day:' + new Date().toISOString().slice(0, 10), used = (await store.get(day)) || { n: 0 };
  if (used.n >= DAILY()) return send(res, 429, { error: 'daily_cap', message: 'Daily NTES read cap reached.', cap: DAILY() });
  const last = await store.get('ecr:ntes:last');
  if (last && Date.now() - last.at < GAP) return send(res, 429, { error: 'slow_down', message: 'One NTES read at a time, a couple of seconds apart.' }, { 'Retry-After': '3' });
  await store.set('ecr:ntes:last', { at: Date.now() }); await store.set(day, { n: used.n + 1 });
  let html;
  try { html = await K.get(q); }
  catch (e) {
    const reason = e instanceof Stop ? e.reason : 'network or timeout';
    await store.set('ecr:ntes:breaker', { at: Date.now(), reason });
    return e instanceof Stop ? send(res, e.code, { error: e.error, message: e.msg }) : send(res, 504, { error: 'upstream_timeout' });
  }
  const parsed = K.parse(html);
  if (!parsed) return send(res, 404, { error: 'no_live_data', message: 'NTES has nothing for that request (check the numbers, start station and date), or its page layout changed.' });
  const out = { kind, ...parsed, source: { name: 'NTES, Indian Railways (public page, read on request)', url: 'https://enquiry.indianrail.gov.in/mntes/' }, fetched_at: new Date().toISOString() };
  await store.set(ck, { at: Date.now(), body: out });
  return send(res, 200, { ...out, cached: false });
};
