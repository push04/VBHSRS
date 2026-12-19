'use strict';
/* GET /api/ecr/ntes?train=13237&start=PNBE&date=2026-12-19 : live position and per-stop delay for ONE train run, read from the public
   NTES spot-train page of Indian Railways, on request only.
   Off unless ECR_NTES_ENABLED=true. Needs a depot login. One upstream call per train per 5 minutes (cached), a gap between calls, a daily cap,
   an honest user-agent, and a circuit breaker: on any block, CAPTCHA, error or layout change it stops for 30 minutes. It never retries around a
   block and never solves or avoids a CAPTCHA. Whoever deploys this is responsible for checking NTES's terms of use (see docs/SETUP.md). */
const store = require('./_lib/store'), supa = require('./_lib/supa'), { parseSpot } = require('./_lib/ntesparse');
const URL_ = 'https://enquiry.indianrail.gov.in/mntes/TrnMap', TTL = 5 * 60 * 1000, GAP = 2000, BREAK = 30 * 60 * 1000;
const DAILY = () => Number(process.env.ECR_NTES_DAILY_MAX || 300), MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const UA = 'ECR-OPT student research prototype (open source; on-demand, cached, rate-limited)';
const send = (res, code, obj, extra) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); if (extra) for (const [k, v] of Object.entries(extra)) res.setHeader(k, v); res.end(JSON.stringify(obj)); };

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'method' });
  if (String(process.env.ECR_NTES_ENABLED || '').toLowerCase() !== 'true') return send(res, 503, { error: 'not_enabled', message: 'The NTES reader is off. Set ECR_NTES_ENABLED=true on the server to turn it on (see docs/SETUP.md for the terms-of-use note).' });
  const who = await supa.verify(req);
  if (!who.ok) return send(res, who.code, { error: who.error, message: who.error === 'not_approved' ? 'Your account is not approved yet.' : 'Sign in with your depot account.' });
  const q = new URL(req.url, 'http://x').searchParams, train = String(q.get('train') || ''), start = String(q.get('start') || '').toUpperCase(), date = String(q.get('date') || '');
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!/^\d{5}$/.test(train) || !/^[A-Z]{2,5}$/.test(start) || !dm || +dm[2] < 1 || +dm[2] > 12) return send(res, 400, { error: 'bad_input', message: 'Need a 5-digit train number, a start station code and a date (YYYY-MM-DD).' });
  const ntesDate = `${dm[3]}-${MON[+dm[2] - 1]}-${dm[1]}`, ck = `ecr:ntes:${train}:${start}:${ntesDate}`, hit = await store.get(ck);
  if (hit && Date.now() - hit.at < TTL) return send(res, 200, { ...hit.body, cached: true, age_s: Math.round((Date.now() - hit.at) / 1000) });
  const brk = await store.get('ecr:ntes:breaker');
  if (brk && Date.now() - brk.at < BREAK) return send(res, 503, { error: 'paused', message: 'NTES reads are paused after an error or block. Not retrying until ' + new Date(brk.at + BREAK).toISOString() + '.', reason: brk.reason });
  const day = 'ecr:ntes:day:' + new Date().toISOString().slice(0, 10), used = (await store.get(day)) || { n: 0 };
  if (used.n >= DAILY()) return send(res, 429, { error: 'daily_cap', message: 'Daily NTES read cap reached.', cap: DAILY() });
  const last = await store.get('ecr:ntes:last');
  if (last && Date.now() - last.at < GAP) return send(res, 429, { error: 'slow_down', message: 'One NTES read at a time, a couple of seconds apart.' }, { 'Retry-After': '3' });
  await store.set('ecr:ntes:last', { at: Date.now() }); await store.set(day, { n: used.n + 1 });
  const trip = async reason => { await store.set('ecr:ntes:breaker', { at: Date.now(), reason }); };
  const f = { opt: 'map', subOpt: 'spot', trainNo: train, jStation: start, jDate: ntesDate, arrDepFlag: 'D', from: 'N' }, body = new URLSearchParams(f).toString();
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 10000);
  let r, html;
  try { r = await fetch(URL_ + '?' + body, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: ac.signal }); html = Buffer.from(await r.arrayBuffer()).toString('latin1'); }
  catch (e) { await trip('network or timeout'); return send(res, 504, { error: 'upstream_timeout' }); } finally { clearTimeout(to); }
  if (!r.ok) { await trip('HTTP ' + r.status); return send(res, 502, { error: 'upstream_' + r.status, message: 'NTES refused or failed; reads paused for 30 minutes.' }); }
  if (/captcha/i.test(html)) { await trip('captcha shown'); return send(res, 503, { error: 'captcha', message: 'NTES asked for a CAPTCHA. Reads are paused; this site does not try to get around it.' }); }
  const parsed = parseSpot(html);
  if (!parsed) return send(res, 404, { error: 'no_live_data', message: 'NTES has no live run for that train, start station and date (check them), or its page layout changed.' });
  const out = { ...parsed, source: { name: 'NTES, Indian Railways (public spot-train page, read on request)', url: 'https://enquiry.indianrail.gov.in/mntes/' }, fetched_at: new Date().toISOString() };
  await store.set(ck, { at: Date.now(), body: out });
  return send(res, 200, { ...out, cached: false });
};
