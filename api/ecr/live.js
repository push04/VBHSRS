'use strict';
/* GET /api/ecr/live?station=PNBE : live arrivals/departures with delay for one station, from RailRadar's keyed API
   (https://railradar.in/docs/station-live-board). RailRadar is an independent third-party service, not Indian Railways/CRIS/IRCTC.
   The key stays on the server (env RAILRADAR_API_KEY). Free plan = 500 calls per billing period, so results are cached 5 min per station
   and the function refuses to call once the remaining quota reported by the provider drops under the reserve. */
const store = require('./_lib/store'), supa = require('./_lib/supa');
const BASE = 'https://api.railradar.in/v1/stations/', TTL_MS = 5 * 60 * 1000, RESERVE = Number(process.env.RAILRADAR_RESERVE || 25);
const send = (res, code, obj, cache) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', cache || 'no-store'); res.end(JSON.stringify(obj)); };

function trim(j) {
  const d = j.data || {};
  return {
    station: d.station ? { code: d.station.code, name: d.station.name, lat: d.station.lat, lng: d.station.lng } : null, window: d.window || null,
    trains: (d.trains || []).slice(0, 60).map(t => ({
      number: t.train && t.train.number, name: t.train && t.train.name, type: t.train && t.train.type, source: t.train && t.train.source, destination: t.train && t.train.destination,
      arrival: t.stop && t.stop.arrival, departure: t.stop && t.stop.departure, platform: t.stop && t.stop.platform, halts: t.stop ? t.stop.isHalt !== false : true,
      state: t.live && t.live.type, delay_min: t.live && typeof t.live.delayMinutes === 'number' ? t.live.delayMinutes : null,
      expected_arrival: t.live && t.live.expectedArrivalTime || null, expected_departure: t.live && t.live.expectedDepartureTime || null,
    })),
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'method' });
  if (new URL(req.url, 'http://x').searchParams.get('status')) return send(res, 200, { login_required: supa.required(), sign_in_configured: !!(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY), live_feed_configured: !!process.env.RAILRADAR_API_KEY, ntes_enabled: String(process.env.ECR_NTES_ENABLED || '').toLowerCase() === 'true', note: 'Configuration flags only; no secrets.' });
  if (supa.required()) { const who = await supa.verify(req); if (!who.ok) return send(res, who.code, { error: who.error, message: who.error === 'login_required' ? 'Sign in with your depot account to use live data.' : who.error === 'not_approved' ? 'Your account is not approved yet. Ask an admin in the depot portal.' : 'Sign-in check is not available on this server.' }); }
  const key = process.env.RAILRADAR_API_KEY;
  if (!key) return send(res, 503, { error: 'not_configured', message: 'Live delay feed is off. Set RAILRADAR_API_KEY on the server (free key at railradar.in, 500 calls per period).' });
  const code = String(new URL(req.url, 'http://x').searchParams.get('station') || '').toUpperCase();
  if (!/^[A-Z]{2,5}$/.test(code)) return send(res, 400, { error: 'station' });
  const ck = 'ecr:live:' + code, hit = await store.get(ck);
  if (hit && Date.now() - hit.at < TTL_MS) return send(res, 200, { ...hit.body, cached: true, age_s: Math.round((Date.now() - hit.at) / 1000) }, 'private, max-age=60');
  const q = await store.get('ecr:live:quota');
  if (q && q.remaining != null && q.remaining <= RESERVE) return send(res, 429, { error: 'budget', message: 'Monthly call budget reserved; try again next billing period.', remaining: q.remaining });
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 8000);
  let r;
  try { r = await fetch(BASE + code + '/live?hours=4', { headers: { Authorization: 'Bearer ' + key }, signal: ac.signal }); }
  catch (e) { return send(res, 504, { error: 'upstream_timeout' }); } finally { clearTimeout(to); }
  const rem = Number(r.headers.get('x-ratelimit-remaining-month'));
  if (Number.isFinite(rem)) await store.set('ecr:live:quota', { remaining: rem, at: Date.now() });
  if (!r.ok) return send(res, r.status === 404 ? 404 : r.status === 429 ? 429 : 502, { error: r.status === 404 ? 'station_not_found' : 'upstream_' + r.status });
  let j; try { j = await r.json(); } catch (e) { return send(res, 502, { error: 'upstream_bad_json' }); }
  if (!j || j.success !== true) return send(res, 502, { error: 'upstream_failed' });
  const body = { ...trim(j), source: { name: 'RailRadar (independent third-party; not Indian Railways)', url: 'https://railradar.in' }, fetched_at: new Date().toISOString(), quota_remaining: Number.isFinite(rem) ? rem : null };
  await store.set(ck, { at: Date.now(), body });
  return send(res, 200, { ...body, cached: false }, 'private, max-age=60');
};
