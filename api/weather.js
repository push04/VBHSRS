// Vercel serverless function: OpenWeatherMap proxy. Key comes from the OWM_API_KEY environment variable.
// GET /api/weather?lat=..&lon=..   (or ?points=lat,lon;lat,lon;...  up to 30)
const cache = new Map();            // key -> {t, data}
const TTL = 10 * 60 * 1000;

async function one(lat, lon, key) {
  const k = lat.toFixed(2) + ',' + lon.toFixed(2);
  const hit = cache.get(k);
  if (hit && Date.now() - hit.t < TTL) return hit.data;
  const r = await fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${key}`);
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.message || 'OWM error'), { status: r.status });
  const data = {
    temp: j.main.temp, humidity: j.main.humidity, pressure: j.main.pressure,
    wind: j.wind.speed, gust: j.wind.gust || null, windDeg: j.wind.deg,
    rain1h: (j.rain && j.rain['1h']) || 0, clouds: j.clouds.all, visibility: j.visibility,
    desc: j.weather[0].description, icon: j.weather[0].icon, dt: j.dt, name: j.name
  };
  cache.set(k, { t: Date.now(), data });
  return data;
}

module.exports = async (req, res) => {
  const key = process.env.OWM_API_KEY;
  if (!key) return res.status(503).json({ error: 'OWM_API_KEY is not set on the server' });
  try {
    const q = req.query || {};
    const pts = q.points
      ? String(q.points).split(';').slice(0, 30).map(s => s.split(',').map(Number))
      : [[Number(q.lat), Number(q.lon)]];
    if (pts.some(p => p.length !== 2 || p.some(isNaN))) return res.status(400).json({ error: 'bad coordinates' });
    const out = await Promise.all(pts.map(p => one(p[0], p[1], key)));
    res.setHeader('Cache-Control', 's-maxage=300');
    res.status(200).json({ source: 'OpenWeatherMap', fetched: new Date().toISOString(), data: out });
  } catch (e) {
    res.status(e.status || 502).json({ error: e.message });
  }
};
