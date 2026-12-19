/* Pure functions shared by the dashboard and the node tests. Mirrors agent/ecr_agent/dynamics (Python) and config/dynamics.yaml.
   All coefficients are PLACEHOLDER assumptions (unvalidated); the weather inputs are real. */
export const FACTOR = { dry: 1.0, damp: 0.7, wet: 0.55, dew_or_fog: 0.4, leaf_or_oil: 0.2 };
export const P = { dewSpreadC: 1.0, dewRh: 95, dampRh: 85, wetPrecip: 0.2, fogRisk: 0.5, fogVisM: 1000 };
const G = 9.81;
export const BRAKE = { LHB: { svc: 0.7, emg: 1.1, build: 4.0, v: 130 }, ICF: { svc: 0.6, emg: 0.9, build: 6.0, v: 110 }, MEMU: { svc: 0.8, emg: 1.1, build: 3.0, v: 100 } };

/* derived fog-risk index, same formula as scripts/fetch_weather.py */
export function fogRisk(t, dp, rh, wind) {
  const spread = t - dp, c = x => Math.max(0, x);
  return +((Math.min(2.5, c(2.5 - spread)) / 2.5) * (Math.min(10, c(rh - 90)) / 10) * Math.sqrt(Math.min(12, c(12 - wind)) / 12)).toFixed(3);
}
/* logistic fog model fitted in Python on real METAR visibility vs ERA5 weather (ecr/data/fog_model.json) */
export const logistic = (x, m) => 1 / (1 + Math.exp(-(m.intercept + m.coef.reduce((a, c, i) => a + c * x[i], 0))));
export function fogProb(o, m) {
  const t = o.time || '', hr = +t.slice(11, 13), mo = +t.slice(5, 7), tau = Math.PI * 2;
  return logistic([o.relative_humidity_2m, o.temperature_2m - o.dew_point_2m, o.wind_speed_10m, o.cloud_cover ?? 50, o.temperature_2m, o.precipitation || 0, Math.sin(tau * hr / 24), Math.cos(tau * hr / 24), Math.sin(tau * mo / 12), Math.cos(tau * mo / 12)], m);
}
export function classify(o, model) {
  const fr = o.fog_risk ?? fogRisk(o.temperature_2m, o.dew_point_2m, o.relative_humidity_2m, o.wind_speed_10m);
  if ((o.precipitation || 0) >= P.wetPrecip) return 'wet';
  if (model && (fogProb(o, model) >= model.threshold || (o.visibility != null && o.visibility < P.fogVisM))) return 'dew_or_fog';
  if (!model && (fr >= P.fogRisk || (o.visibility != null && o.visibility < P.fogVisM) || (o.relative_humidity_2m >= P.dewRh && o.temperature_2m - o.dew_point_2m <= P.dewSpreadC))) return 'dew_or_fog';
  if (o.relative_humidity_2m >= P.dampRh) return 'damp';
  return 'dry';
}
export const curtiusKniffler = v => 7.5 / (v + 44) + 0.161;
export const muAvailable = (v, cond) => curtiusKniffler(v) * FACTOR[cond];
export function stoppingM(v, decel, build, mu) {
  const ms = v / 3.6, a = Math.max(Math.min(decel, mu * G), 0.05);
  return ms * build + (ms * ms) / (2 * a);
}
