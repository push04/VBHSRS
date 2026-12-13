/* Module 08 core: vertical ride of a vehicle on random track (node + browser) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../assets/mathlib.js'), require('../assets/rail.js'));
  else root.M08 = factory(root.ML, root.RAIL);
})(typeof self !== 'undefined' ? self : this, function (ML, RAIL) {
  'use strict';
  /** per-axle quarter vehicle: carbody (ms), bogie (mb), wheelset (mw) */
  function defaults() { return { ms: 10000, mb: 1600, mw: 1000, ks: 395e3, cs: 30e3, kp: 2.4e6, cp: 15e3, kt: 1.3e9, sky: 0, csky: 60e3, cmin: 6e3, A: RAIL.trackClasses.low, V: 40 }; }
  const Fs = (p, st) => {
    const dz = st[0] - st[2], dv = st[1] - st[3];
    let c = p.cs;
    if (p.sky) c = (st[1] * dv > 0) ? p.csky * Math.abs(st[1]) / Math.max(Math.abs(dv), 1e-3) : p.cmin;     // skyhook (clipped)
    if (p.sky) c = Math.min(c, 3 * p.csky); if (p.sky) c = Math.max(c, p.cmin);
    return p.ks * dz + c * dv;
  };
  /** state [zs, vs, zb, vb, zw, vw] relative to static equilibrium; track input zt(t) */
  function deriv(st, zt, p) {
    const f2 = Fs(p, st), dz2 = st[2] - st[4], dv2 = st[3] - st[5], f1 = p.kp * dz2 + p.cp * dv2, ft = p.kt * (zt - st[4]);
    return [st[1], -f2 / p.ms, st[3], (f2 - f1) / p.mb, st[5], (f1 + ft) / p.mw];
  }
  /** Simulate T seconds at p.V over a track realisation. Returns carbody acc, suspension travel, tyre force fluctuation (relative), sampling fs. */
  function simulate(p, T, seed, track) {
    const fs = 1000, dt = 1 / fs, n = Math.floor(T * fs), dx = 0.25;
    const z = track || RAIL.synthTrack(p.A, 16384, dx, seed || 3), N = z.length, ac = new Float64Array(n), ztr = new Float64Array(n), ft = new Float64Array(n), zs = new Float64Array(n), zb = new Float64Array(n), zw = new Float64Array(n);
    const zt = t => { const x = (p.V * t / dx) % (N - 1), i = Math.floor(x), f = x - i; return z[i] * (1 - f) + z[i + 1] * f; };
    let st = [0, 0, 0, 0, zt(0), 0];
    for (let i = 0; i < n; i++) {
      const t = i * dt, z0 = zt(t), zh = zt(t + dt / 2), z1 = zt(t + dt);
      const k1 = deriv(st, z0, p), s2 = st.map((a, j) => a + dt / 2 * k1[j]), k2 = deriv(s2, zh, p), s3 = st.map((a, j) => a + dt / 2 * k2[j]), k3 = deriv(s3, zh, p), s4 = st.map((a, j) => a + dt * k3[j]), k4 = deriv(s4, z1, p);
      ac[i] = k1[1]; ztr[i] = st[0] - st[2]; ft[i] = p.kt * (z0 - st[4]); zs[i] = st[0]; zb[i] = st[2]; zw[i] = st[4];
      st = st.map((a, j) => a + dt / 6 * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
    }
    return { fs, ac, trav: ztr, ft, z: z, zs, zb, zw };
  }
  /** rms of an array after discarding first t0 seconds */
  function rms(a, fs, t0) { let s = 0, c = 0; for (let i = Math.floor(t0 * fs); i < a.length; i++) { s += a[i] * a[i]; c++; } return Math.sqrt(s / c); }
  /** complex linear solve (Gaussian elimination) for frequency response */
  function csolve(A, b) {
    const n = b.length; const M = A.map((r, i) => r.map(c => ({ re: c.re, im: c.im })).concat([{ re: b[i].re, im: b[i].im }]));
    const mul = (a, c) => ({ re: a.re * c.re - a.im * c.im, im: a.re * c.im + a.im * c.re }), div = (a, c) => { const d = c.re * c.re + c.im * c.im; return { re: (a.re * c.re + a.im * c.im) / d, im: (a.im * c.re - a.re * c.im) / d }; };
    for (let i = 0; i < n; i++) {
      let p = i; for (let r = i + 1; r < n; r++) if (Math.hypot(M[r][i].re, M[r][i].im) > Math.hypot(M[p][i].re, M[p][i].im)) p = r; [M[i], M[p]] = [M[p], M[i]];
      for (let r = i + 1; r < n; r++) { const f = div(M[r][i], M[i][i]); for (let c = i; c <= n; c++) { const t = mul(f, M[i][c]); M[r][c].re -= t.re; M[r][c].im -= t.im; } }
    }
    const x = new Array(n); for (let i = n - 1; i >= 0; i--) { let s = { re: M[i][n].re, im: M[i][n].im }; for (let c = i + 1; c < n; c++) { const t = mul(M[i][c], x[c]); s.re -= t.re; s.im -= t.im; } x[i] = div(s, M[i][i]); } return x;
  }
  /** Frequency response |a_s / z_t| (m/s2 per m) and carbody displacement transmissibility for passive suspension */
  function frf(p, fHz) {
    return fHz.map(f => {
      const w = 2 * Math.PI * f, c = (re, im) => ({ re, im }), k2 = c(p.ks, w * p.cs), k1 = c(p.kp, w * p.cp), kt = c(p.kt, 0), zero = c(0, 0);
      const A = [[c(-w * w * p.ms + k2.re, k2.im), c(-k2.re, -k2.im), zero], [c(-k2.re, -k2.im), c(-w * w * p.mb + k2.re + k1.re, k2.im + k1.im), c(-k1.re, -k1.im)], [zero, c(-k1.re, -k1.im), c(-w * w * p.mw + k1.re + kt.re, k1.im)]];
      const x = csolve(A, [zero, zero, c(p.kt, 0)]); return { acc: w * w * Math.hypot(x[0].re, x[0].im), disp: Math.hypot(x[0].re, x[0].im) };
    });
  }
  /** natural frequencies (Hz) of the undamped 3-DOF system */
  function naturalFreqs(p) {
    const K = [[p.ks, -p.ks, 0], [-p.ks, p.ks + p.kp, -p.kp], [0, -p.kp, p.kp + p.kt]], m = [p.ms, p.mb, p.mw];
    const A = []; for (let i = 0; i < 3; i++) { A.push([]); for (let j = 0; j < 3; j++) A[i].push(K[i][j] / m[i]); }
    return ML.eigvals(A).map(e => Math.sqrt(Math.max(e.re, 0)) / (2 * Math.PI)).sort((a, b) => a - b);
  }
  return { defaults, simulate, rms, frf, naturalFreqs };
});
