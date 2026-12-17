/* Pure analysis helpers: limit status, baseline deviation, trend regression, time-to-limit forecast. */
(function (g) {
  'use strict';
  const DAY = 86400000;

  /* status of a value against a parameter's limits: 'ok' | 'warn' | 'crit' */
  function status(p, v) {
    if (v == null || isNaN(v)) return 'na';
    if ((p.crit_min != null && v <= p.crit_min) || (p.crit_max != null && v >= p.crit_max)) return 'crit';
    if ((p.warn_min != null && v <= p.warn_min) || (p.warn_max != null && v >= p.warn_max)) return 'warn';
    return 'ok';
  }
  const rank = { na: 0, ok: 1, warn: 2, crit: 3 };
  const worst = (a, b) => (rank[b] > rank[a] ? b : a);

  /* deviation from baseline: absolute and % of the distance between baseline and the nearest critical limit */
  function deviation(p, v) {
    const d = v - p.baseline;
    const lim = d < 0 ? (p.crit_min != null ? p.crit_min : null) : (p.crit_max != null ? p.crit_max : null);
    const span = lim != null ? Math.abs(lim - p.baseline) : Math.abs(p.baseline) || 1;
    return { abs: d, pct: p.baseline ? (d / Math.abs(p.baseline)) * 100 : null, used: Math.min(1, Math.abs(d) / (span || 1)) };
  }

  /* ordinary least squares on (t in days, y). returns slope per day, intercept, r2, n */
  function ols(pts) {
    const n = pts.length;
    if (n < 2) return null;
    let sx = 0, sy = 0;
    pts.forEach(q => { sx += q.x; sy += q.y; });
    const mx = sx / n, my = sy / n;
    let sxx = 0, sxy = 0, syy = 0;
    pts.forEach(q => { sxx += (q.x - mx) ** 2; sxy += (q.x - mx) * (q.y - my); syy += (q.y - my) ** 2; });
    if (sxx === 0) return null;
    const slope = sxy / sxx, icpt = my - slope * mx;
    const r2 = syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
    let sse = 0; pts.forEach(q => { sse += (q.y - (icpt + slope * q.x)) ** 2; });
    return { slope, icpt, r2, n, sd: Math.sqrt(sse / Math.max(1, n - 2)) };
  }

  /* forecast when the trend crosses warn / crit limits.
     series: [{t:ms, v:number}] ascending. Uses the most recent `maxN` points. */
  function forecast(p, series, now, maxN) {
    now = now || Date.now();
    const s = series.slice(-(maxN || 8));
    const out = { n: s.length, ok: false };
    if (s.length < 3) return out;
    const t0 = s[0].t;
    const fit = ols(s.map(q => ({ x: (q.t - t0) / DAY, y: q.v })));
    if (!fit) return out;
    out.ok = true; out.fit = fit; out.t0 = t0;
    out.slopePer30 = fit.slope * 30;
    out.conf = fit.r2 >= 0.75 && s.length >= 4 ? 'high' : fit.r2 >= 0.4 ? 'medium' : 'low';
    const nowX = (now - t0) / DAY;
    const cross = lim => {
      if (lim == null || Math.abs(fit.slope) < 1e-9) return null;
      const x = (lim - fit.icpt) / fit.slope;           // day index where line meets limit
      if (x < nowX - 0.001) return null;                  // already past, or heading away
      return { days: Math.max(0, x - nowX), date: t0 + x * DAY };
    };
    const lim = fit.slope < 0 ? { warn: p.warn_min, crit: p.crit_min } : { warn: p.warn_max, crit: p.crit_max };
    out.warn = cross(lim.warn);
    out.crit = cross(lim.crit);
    out.dir = fit.slope < 0 ? 'falling' : 'rising';
    return out;
  }

  /* residual of the latest reading against the trend of the earlier ones (so normal wear is not flagged) */
  function anomaly(series, p) {
    if (series.length < 5) return null;
    const prev = series.slice(0, -1), t0 = prev[0].t, last = series[series.length - 1];
    const fit = ols(prev.map(q => ({ x: (q.t - t0) / DAY, y: q.v })));
    if (!fit) return null;
    const floor = Math.abs(p && p.baseline ? p.baseline : 1) * 0.01;
    const sd = Math.max(fit.sd, floor);
    const z = (last.v - (fit.icpt + fit.slope * (last.t - t0) / DAY)) / sd;
    return Math.abs(z) >= 3 ? z : null;
  }

  /* Degradation between maintenance visits.
     readings: [{t,v,phase,job}] ascending. A "cycle" is the gap from a reading to the next as-found (before)
     reading of a DIFFERENT job; its rate is the change per day while the coach was in service. Works for
     parameters that maintenance resets (temperatures, pad thickness) and for ones it does not (wear). */
  function cycleForecast(p, readings, now) {
    now = now || Date.now();
    const rates = [];
    for (let i = 1; i < readings.length; i++) {
      const a = readings[i - 1], b = readings[i];
      if (b.phase !== 'before' || a.job === b.job) continue;
      const days = (b.t - a.t) / DAY; if (days < 1) continue;
      rates.push((b.v - a.v) / days);
    }
    const out = { cycles: rates.length, ok: false };
    if (!readings.length) return out;
    const last = readings[readings.length - 1];
    out.last = last;
    if (rates.length < 2) return out;
    const use = rates.slice(-5);
    const w = use.map((_, i) => i + 1);                          // recent cycles weigh more
    const mean = use.reduce((s, r, i) => s + r * w[i], 0) / w.reduce((a, b) => a + b, 0);
    const m0 = use.reduce((a, b) => a + b, 0) / use.length;
    const sd = Math.sqrt(use.reduce((a, b) => a + (b - m0) ** 2, 0) / Math.max(1, use.length - 1));
    out.ok = true; out.rate = mean; out.rate30 = mean * 30; out.sd = sd;
    out.conf = use.length >= 4 && sd <= Math.abs(mean) * 0.5 ? 'high' : use.length >= 3 && sd <= Math.abs(mean) ? 'medium' : 'low';
    out.dir = mean < 0 ? 'falling' : 'rising';
    out.nowV = last.v + mean * ((now - last.t) / DAY);            // expected value today
    const lim = mean < 0 ? { warn: p.warn_min, crit: p.crit_min } : { warn: p.warn_max, crit: p.crit_max };
    const to = l => { if (l == null || Math.abs(mean) < 1e-9) return null; const d = (l - out.nowV) / mean; return d >= 0 ? d : (Math.abs(mean) > 0 && ((mean < 0 && out.nowV <= l) || (mean > 0 && out.nowV >= l)) ? 0 : null); };
    out.warnDays = to(lim.warn); out.critDays = to(lim.crit);
    return out;
  }

  g.DA = { cycleForecast, status, rank, worst, deviation, ols, forecast, anomaly, DAY };
})(window);
