/* Module 05 core: single wheelset hunting - linear stability and non-linear time response (node + browser) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../assets/mathlib.js'), require('../assets/rail.js'));
  else root.M05 = factory(root.ML, root.RAIL);
})(typeof self !== 'undefined' ? self : this, function (ML, RAIL) {
  'use strict';
  function defaults() {
    return { m: 1700, I: 1000, f11: 8e6, f22: 8e6, lam: 0.15, b0: 0.75, r0: 0.46, ky: 2e6, kpsi: 5e6, delta: 0.007, nl: 0, fl: 2.5, mu: 0.3, N: 100e3, kfl: 6e7, cfl: 2e4 };
  }
  /** linear eigenvalues at speed V (m/s) */
  function eig(p, V) { return ML.eigvals(RAIL.wheelsetMatrix(p, V)); }
  /** locus: for speeds array, return list of {V, ev:[{re,im}]} */
  function locus(p, Vs) { return Vs.map(V => ({ V, ev: eig(p, V) })); }
  function maxRe(p, V) { return Math.max.apply(null, eig(p, V).map(e => e.re)); }
  function critical(p, vmax) { return RAIL.wheelsetCritical(p, vmax || 200); }
  /** Non-linear derivatives. Creep forces saturated by mu*N, flange as stiff one-sided spring. */
  function deriv(t, s, p, V) {
    const y = s[0], yd = s[1], ps = s[2], pd = s[3];
    const Fmax = p.mu * p.N;
    const Fy = -2 * p.f22 * (yd / V - ps);
    const dr = RAIL.rollingRadiusDiff(y, p.lam, 1e9, p.nl, 1);              // tread only; flange handled as force
    const Mz = -2 * p.f11 * p.b0 * (p.b0 * pd / V + dr / (2 * p.r0));
    const Fs = Fmax * Math.tanh(Fy / Fmax), Ms = Fmax * p.b0 * Math.tanh(Mz / (Fmax * p.b0));
    let Ff = 0; const ay = Math.abs(y);
    if (ay > p.delta) { Ff = -p.kfl * (ay - p.delta) * Math.sign(y); if (y * yd > 0) Ff -= p.cfl * yd; }
    return [yd, (Fs - p.ky * y + Ff) / p.m, pd, (Ms - p.kpsi * ps) / p.I];
  }
  /** Simulate at constant V from initial offset y0 (m), duration T (s). Returns time, y, psi, and final amplitude (max |y| over last 20% of record). */
  function simulate(p, V, y0, T, dt) {
    dt = dt || 0.0005; const n = Math.ceil(T / dt), rec = Math.max(1, Math.floor(n / 1500));
    let s = [y0, 0, 0, 0]; const t = [], y = [], ps = [];
    for (let i = 0; i <= n; i++) { if (i % rec === 0) { t.push(i * dt); y.push(s[0]); ps.push(s[2]); } if (i < n) s = ML.rk4((tt, ss) => deriv(tt, ss, p, V), i * dt, s, dt); if (!isFinite(s[0])) break; }
    let amp = 0; for (let i = Math.floor(y.length * 0.8); i < y.length; i++) amp = Math.max(amp, Math.abs(y[i]));
    return { t, y, psi: ps, amp };
  }
  /** Bifurcation sweep: for each speed, amplitude reached from a small and a large initial disturbance (T seconds). */
  function bifurcation(p, Vs, T) {
    return Vs.map(V => ({ V, small: simulate(p, V, 0.0003, T, 0.001).amp, large: simulate(p, V, 0.0055, T, 0.001).amp }));
  }
  return { defaults, eig, locus, maxRe, critical, deriv, simulate, bifurcation };
});
