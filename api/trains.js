// Vercel serverless function: live train data proxy. The key is read from the RWE_API_KEY environment variable and never reaches the browser.
// GET /api/trains?station=KOTA     passenger trains due at a station (2 h back, 4 h ahead)
// GET /api/trains?train=12919      live status of one numbered train
// Only numbered passenger services are covered by the provider; freight trains are not.
const BASE = 'https://railway-engine.apkscope.workers.dev/v1';
const cache = new Map();
const TTL = 120 * 1000;

module.exports = async (req, res) => {
  const key = process.env.RWE_API_KEY;
  if (!key) return res.status(503).json({ error: 'RWE_API_KEY is not set on the server' });
  const q = req.query || {};
  let path;
  if (q.station && /^[A-Za-z0-9]{1,6}$/.test(q.station)) path = `/station/${String(q.station).toUpperCase()}/live`;
  else if (q.train && /^\d{5}$/.test(q.train)) path = `/train/${q.train}/status`;
  else return res.status(400).json({ error: 'give ?station=CODE or ?train=12345' });
  const hit = cache.get(path);
  if (hit && Date.now() - hit.t < TTL) return res.status(200).json(hit.body);
  try {
    const r = await fetch(BASE + path, { headers: { 'x-api-key': key } });
    const j = await r.json();
    if (!r.ok || j.status !== 'SUCCESS') return res.status(r.status === 200 ? 502 : r.status).json({ error: (j.error && j.error.message) || 'provider error', code: j.status });
    let body = j.data;
    if (q.station) {
      body = {
        station: j.data.station, window: j.data.window, observedAt: j.data.observedAt,
        trains: (j.data.trains || []).map(t => ({ no: t.trainNumber, name: t.trainName, type: t.trainType, state: t.liveStatus, delay: t.delayMinutes, eta: t.expectedArrival || t.expectedDeparture }))
      };
    }
    cache.set(path, { t: Date.now(), body });
    res.setHeader('Cache-Control', 's-maxage=60');
    return res.status(200).json(body);
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
};
