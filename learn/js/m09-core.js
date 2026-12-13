/* Module 09 core: wheel-flat impact on a three-layer track with Hertzian contact (node + browser) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../assets/mathlib.js'), require('../assets/rail.js'));
  else root.M09 = factory(root.ML, root.RAIL);
})(typeof self !== 'undefined' ? self : this, function (ML, RAIL) {
  'use strict';
  const g = 9.80665;
  /** per-wheel model. y down-positive from static equilibrium. wheel (mw), sprung mass (mb), rail (mr), sleeper (ms) */
  function defaults() { return { Rw: 0.46, mw: 600, mb: 4500, kp: 1.2e6, cp: 10e3, mr: 120, kpad: 2.0e8, cpad: 6e4, ms: 130, kb: 8e7, cb: 7e4, L: 60e-3, V: 100 / 3.6, rounded: 1 }; }
  const G = p => RAIL.hertzG(p.Rw);
  function staticLoad(p) { return (p.mw + p.mb) * g; }
  /** flat depth (m) for chordal flat of length L */
  const flatDepth = (L, R, rounded) => L * L / ((rounded ? 16 : 8) * R);
  function irr(t, t0, p) {
    const T = p.L / p.V, d = flatDepth(p.L, p.Rw, p.rounded); if (t < t0 || t > t0 + T) return 0;
    const s = (t - t0) / T; return p.rounded ? d / 2 * (1 - Math.cos(2 * Math.PI * s)) : d * 4 * s * (1 - s);
  }
  function simulate(p, Tend, dt) {
    dt = dt || 4e-5; const P0 = staticLoad(p), Gh = G(p), d0 = Gh * Math.pow(P0, 2 / 3), t0 = 0.02, n = Math.floor(Tend / dt);
    // state: [yw, vw, yb, vb, yr, vr, ys, vs]
    const stat = (k, mass) => 0; let st = new Array(8).fill(0);
    const f = (t, s) => {
      const r = irr(t, t0, p), delta = d0 + s[0] - s[4] - r, P = delta > 0 ? Math.pow(delta / Gh, 1.5) : 0;
      const Fp = p.kp * (s[2] - s[0]) + p.cp * (s[3] - s[1]);                 // sprung mass pulls wheel down (relative to static)
      const Fpad = p.kpad * (s[4] - s[6]) + p.cpad * (s[5] - s[7]), Fb = p.kb * s[6] + p.cb * s[7];
      // dynamic equations about equilibrium: use force minus static P0 and weights
      return [s[1], (Fp - (P - P0)) / p.mw, s[3], -Fp / p.mb, s[5], ((P - P0) - Fpad) / p.mr, s[7], (Fpad - Fb) / p.ms];
    };
    const out = { t: [], P: [], Fr: [], r: [], P0, d0, t0, dt }, rec = Math.max(1, Math.floor(2e-4 / dt));
    for (let i = 0; i <= n; i++) {
      const t = i * dt; if (i % rec === 0) { const r = irr(t, t0, p), delta = d0 + st[0] - st[4] - r; out.t.push(t); out.P.push(delta > 0 ? Math.pow(delta / Gh, 1.5) : 0); out.r.push(r); out.Fr.push(p.kb * st[6] + p.cb * st[7] + P0); }
      if (i < n) st = ML.rk4(f, t, st, dt);
    }
    // peaks
    const ti = t0 + p.L / p.V; let p1 = 0, p2 = 0, pm = 0, lost = false;
    for (let i = 0; i < out.t.length; i++) { const t = out.t[i]; if (t > t0 - 1e-6) { pm = Math.max(pm, out.P[i]); if (out.P[i] < 1e-3 * P0 && t < ti + 0.01) lost = true; if (t >= t0 + p.L / p.V * 0.5 && t <= ti + 0.003) p1 = Math.max(p1, out.P[i]); else if (t > ti + 0.003 && t <= ti + 0.030) p2 = Math.max(p2, out.P[i]); } }
    out.Pmax = pm; out.P1 = p1; out.P2 = p2; out.daf = pm / P0; out.lost = lost; return out;
  }
  /** rail on elastic foundation: beta, deflection, moment for a point load */
  function winkler(P, EI, u) {
    const be = Math.pow(u / (4 * EI), 0.25);
    return { beta: be, w0: P * be / (2 * u), M0: P / (4 * be), y: x => P * be / (2 * u) * Math.exp(-be * Math.abs(x)) * (Math.cos(be * x) + Math.sin(be * Math.abs(x))), M: x => P / (4 * be) * Math.exp(-be * Math.abs(x)) * (Math.cos(be * x) - Math.sin(be * Math.abs(x))) };
  }
  return { defaults, simulate, staticLoad, flatDepth, winkler };
});
