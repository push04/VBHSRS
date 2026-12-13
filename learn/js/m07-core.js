/* Module 07 core: curving, cant and quasi-static limits (node + browser) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../assets/mathlib.js'));
  else root.M07 = factory(root.ML);
})(typeof self !== 'undefined' ? self : this, function (ML) {
  'use strict';
  const g = 9.80665, G = 1.750;          // G: distance between rail centres, BG (m)
  /** equilibrium cant (mm) for speed V (km/h) on radius R (m): e = G V^2 / (127 R) */
  const eqCant = (V, R) => 1000 * G * V * V / (127 * R);
  /** unbalanced lateral acceleration (m/s^2) for cant e (mm) */
  const aUnb = (V, R, e) => (V / 3.6) ** 2 / R - g * e / 1000 / G;
  /** maximum speed (km/h) for given cant and deficiency (mm) */
  const vMax = (R, e, d) => Math.sqrt((e + d) * 127 * R / (1000 * G));
  /** minimum transition length (m) by three criteria. grad: 1 in N cant gradient; rc: mm/s cant rate; rd: mm/s deficiency rate */
  function transition(V, e, d, lim) {
    const v = V / 3.6;
    return { grad: e / 1000 * lim.grad, rate: e / lim.rc * v, defrate: d / lim.rd * v };
  }
  /** Run through straight - transition - circular curve. Returns time histories at 100 Hz. */
  function runCurve(p) {
    const v = p.V / 3.6, dt = 0.01, T = p.T || 30, n = Math.floor(T / dt), Lt = p.Lt, x0 = p.x0 || v * 4;
    const out = { t: [], cant: [], kap: [], a: [], jerk: [], phi: [], ap: [] };
    const w = 2 * Math.PI * p.fr, z = p.zr, sr = p.sr;
    let phi = 0, phid = 0, ap_prev = 0, a_prev = 0, st = true;
    // steady state of roll filter at start: zero
    for (let i = 0; i <= n; i++) {
      const x = x0 * 0 + v * i * dt - x0;
      let f = x <= 0 ? 0 : x >= Lt ? 1 : x / Lt;               // linear transition
      const e = p.e * f, kap = f / p.R;
      const a = v * v * kap - g * e / 1000 / G;                 // unbalanced acceleration in track plane
      // roll: second-order response to quasi-static roll angle sr*a (outward positive)
      const acc = w * w * (sr * a / g - phi) - 2 * z * w * phid; phid += acc * dt; phi += phid * dt;
      const ap = a + g * phi;                                    // lateral acceleration felt in carbody
      out.t.push(i * dt); out.cant.push(e); out.kap.push(kap * 1000); out.a.push(a); out.phi.push(phi * 1000); out.ap.push(ap);
      out.jerk.push(i ? (ap - ap_prev) / dt : 0); ap_prev = ap;
    }
    // smooth the jerk (0.2 s moving average)
    const k = 20, sm = out.jerk.slice(); for (let i = 0; i < sm.length; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - k); j <= Math.min(sm.length - 1, i + k); j++) { s += out.jerk[j]; c++; } sm[i] = s / c; } out.jerk = sm;
    return out;
  }
  /** Nadal limit on L/Y ratio: Y/Q <= (tan d - mu)/(1 + mu tan d) */
  const nadal = (deltaDeg, mu) => { const t = Math.tan(deltaDeg * Math.PI / 180); return (t - mu) / (1 + mu * t); };
  /** Quasi-static wheel unloading ratio dQ/Q (leeward - windward)/(sum) */
  function unloading(p) {
    const v = p.V / 3.6, vr2 = v * v + p.W * p.W, Fy = 0.5 * 1.225 * Math.sqrt(vr2) * p.W * p.Cy * p.Aside;   // side-force coefficient ~ Cy sin(beta)
    const aq = p.R > 0 ? aUnb(p.V, p.R, p.e) : 0, m = p.m;
    // load transfer from unbalanced acceleration, wind side force (acting at hw above rail), and roll-induced shift
    const Mo = p.m * aq * p.hcg * (1 + p.sr) + Fy * p.hw;      // overturning moment about the line of rail contact (outward positive)
    return { Fy, aq, ratio: Math.abs(2 * Mo / (p.s * p.m * g)) };
  }
  return { g, G, eqCant, aUnb, vMax, transition, runCurve, nadal, unloading };
});
