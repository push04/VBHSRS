/* Module 10 core: longitudinal in-train forces with coupler slack (node + browser) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../assets/mathlib.js'));
  else root.M10 = factory(root.ML);
})(typeof self !== 'undefined' ? self : this, function (ML) {
  'use strict';
  const g = 9.80665;
  function defaults() {
    return { N: 40, m: 80000, mL: 120000, slack: 0.025, k: 15e6, kSolid: 150e6, travel: 0.075, zeta: 0.3, scen: 'traction', FL: 400e3, ramp: 3, tau: 0.10, ab: 0.45, rampB: 2, v0: 20, remote: 0, rr: 2.0, T: 40 };
  }
  /** coupler force (tension positive) for gap x (m) and rate xd (m/s) */
  function coupler(x, xd, p) {
    const s = p.slack; let F = 0;
    const ke = p.k, cc = 2 * p.zeta * Math.sqrt(ke * p.m / 2);
    if (x > s) { const e = x - s; F = ke * Math.min(e, p.travel) + (e > p.travel ? p.kSolid * (e - p.travel) : 0) + cc * xd; if (F < 0) F = 0; }
    else if (x < -s) { const e = x + s; F = ke * Math.max(e, -p.travel) + (e < -p.travel ? p.kSolid * (e + p.travel) : 0) + cc * xd; if (F > 0) F = 0; }
    return F;
  }
  /** build run state */
  function create(p) {
    const N = p.N, u = new Float64Array(N), v = new Float64Array(N), m = new Float64Array(N);
    for (let i = 0; i < N; i++) m[i] = (i === 0 || i === p.remote) ? p.mL : p.m;
    const R = i => m[i] * g * p.rr / 1000;
    for (let i = 0; i < N; i++) { u[i] = -i * 20; v[i] = p.scen === 'traction' ? 0 : p.v0; }       // traction: standing with couplers bunched
    // gaps relative to nominal length 20 m: define gap_i = (u_i - u_{i+1}) - 20 + g0_i
    const g0 = new Float64Array(N - 1); let tail = new Float64Array(N);
    if (p.scen === 'traction') { for (let i = 0; i < N - 1; i++) g0[i] = -p.slack; }
    else { let sum = 0; for (let i = N - 1; i > 0; i--) { sum += R(i); tail[i - 1] = sum; } for (let i = 0; i < N - 1; i++) { const F = tail[i]; g0[i] = p.slack + F / p.k; } }
    return { t: 0, u, v, m, g0, N, F: new Float64Array(N - 1), R, tail };
  }
  function derivs(S, p, t, u, v, a, F) {
    const N = S.N;
    for (let i = 0; i < N - 1; i++) { const x = (u[i] - u[i + 1]) - 20 + S.g0[i], xd = v[i] - v[i + 1]; F[i] = coupler(x, xd, p); }
    for (let i = 0; i < N; i++) {
      let ext = 0; const sg = Math.tanh(v[i] / 0.15);
      const isLoco = (i === 0 || i === p.remote);
      if (p.scen === 'traction') {
        if (isLoco) ext += p.FL * Math.min(1, t / p.ramp) * (p.remote && i === 0 ? 0.5 : (p.remote ? 0.5 : 1));
      } else {
        const tb = 1.0;
        const dist = p.remote ? Math.min(i, Math.abs(i - p.remote)) : i;
        const t0 = tb + p.tau * dist;
        if (t < tb) { if (isLoco) ext += S.tail[0] * (p.remote ? 0.5 : 1) + S.R(0) * 1; }
        const f = Math.max(0, Math.min(1, (t - t0) / p.rampB));
        ext -= S.m[i] * p.ab * f * sg;
      }
      ext -= S.R(i) * sg;
      const Fprev = i > 0 ? F[i - 1] : 0, Fnext = i < N - 1 ? F[i] : 0;
      a[i] = (ext - Fnext + Fprev) / S.m[i];
    }
  }
  /** integrate with RK4 at dt, recording at 100 Hz */
  function run(p, dt) {
    dt = dt || 0.001; const S = create(p), N = S.N, n = Math.floor(p.T / dt), rec = Math.round(0.02 / dt);
    const out = { t: [], F: [], vL: [], vT: [], N, p };
    const u = S.u, v = S.v, a1 = new Float64Array(N), a2 = new Float64Array(N), a3 = new Float64Array(N), a4 = new Float64Array(N), F = new Float64Array(N - 1);
    const tu = new Float64Array(N), tv = new Float64Array(N);
    for (let s = 0; s <= n; s++) {
      const t = s * dt;
      if (s % rec === 0) { derivs(S, p, t, u, v, a1, F); out.t.push(t); out.F.push(Float32Array.from(F)); out.vL.push(v[0]); out.vT.push(v[N - 1]); }
      if (s === n) break;
      derivs(S, p, t, u, v, a1, F);
      for (let i = 0; i < N; i++) { tu[i] = u[i] + 0.5 * dt * v[i]; tv[i] = v[i] + 0.5 * dt * a1[i]; }
      const v1 = Float64Array.from(v); derivs(S, p, t + dt / 2, tu, tv, a2, F);
      const v2 = Float64Array.from(tv); for (let i = 0; i < N; i++) { tu[i] = u[i] + 0.5 * dt * v2[i]; tv[i] = v[i] + 0.5 * dt * a2[i]; }
      const v3 = Float64Array.from(tv); derivs(S, p, t + dt / 2, tu, tv, a3, F);
      for (let i = 0; i < N; i++) { tu[i] = u[i] + dt * v3[i]; tv[i] = v[i] + dt * a3[i]; }
      const v4 = Float64Array.from(tv); derivs(S, p, t + dt, tu, tv, a4, F);
      for (let i = 0; i < N; i++) { u[i] += dt / 6 * (v1[i] + 2 * v2[i] + 2 * v3[i] + v4[i]); v[i] += dt / 6 * (a1[i] + 2 * a2[i] + 2 * a3[i] + a4[i]); if (v[i] < 0 && p.scen !== 'traction') v[i] = 0; }
    }
    // envelopes
    out.maxT = new Float64Array(N - 1); out.maxC = new Float64Array(N - 1);
    for (const f of out.F) for (let i = 0; i < N - 1; i++) { if (f[i] > out.maxT[i]) out.maxT[i] = f[i]; if (-f[i] > out.maxC[i]) out.maxC[i] = -f[i]; }
    return out;
  }
  return { defaults, coupler, create, run };
});
