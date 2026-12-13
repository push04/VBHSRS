/* Module 04 core: wheelset kinematics (node + browser) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../assets/mathlib.js'), require('../assets/rail.js'));
  else root.M04 = factory(root.ML, root.RAIL);
})(typeof self !== 'undefined' ? self : this, function (ML, RAIL) {
  'use strict';
  /** Default geometry. b half contact gauge, r0 nominal rolling radius, delta flange clearance (m). */
  function defaults() { return { b: 0.75, r0: 0.46, lam: 0.15, delta: 0.007, nl: 0, fl: 2.5, V: 30, y0: 0.003, Rc: 0 }; }
  /** Klingel wavelength (m) */
  function klingel(p) { return 2 * Math.PI * Math.sqrt(p.r0 * p.b / p.lam); }
  /** rolling radius difference including flange */
  function dr(y, p) { return RAIL.rollingRadiusDiff(y, p.lam, p.delta, p.nl, p.fl); }
  /** Steady lateral displacement on a curve of radius R (no flange): y = b r0 /(lam R) */
  function curveShift(p, R) { return p.b * p.r0 / (p.lam * R); }
  /** Smallest curve radius negotiated without flange contact */
  function minRadiusNoFlange(p) { return p.b * p.r0 / (p.lam * p.delta); }
  /** Integrate free rolling in distance. state [y, psi]; y'' = psi', psi' = -dr/(2 b r0) + 1/Rc.  Flange impact with restitution handled by steep stiffness plus damping. */
  function run(p, L, ds) {
    ds = ds || 0.01; const n = Math.floor(L / ds), x = new Float64Array(n + 1), y = new Float64Array(n + 1), ps = new Float64Array(n + 1);
    let st = [p.y0, 0]; const kap = p.Rc ? 1 / p.Rc : 0;
    const f = (t, s) => {
      return [s[1], -dr(s[0], p) / (2 * p.b * p.r0) + kap + (Math.abs(s[0]) > p.delta ? -8 * s[1] : 0)];
    };
    for (let i = 0; i <= n; i++) { x[i] = i * ds; y[i] = st[0]; ps[i] = st[1]; if (i < n) st = ML.rk4(f, i * ds, st, ds); }
    return { x, y, psi: ps };
  }
  /** Equivalent conicity by the amplitude-describing-function (harmonic balance) method:  lam_e(A) = (1/(pi A)) * int_0^{2pi} (dr(A sin t)/2) sin t dt */
  function equivConicity(A, p) {
    const N = 360; let s = 0;
    for (let i = 0; i < N; i++) { const t = (i + 0.5) / N * 2 * Math.PI; s += dr(A * Math.sin(t), p) / 2 * Math.sin(t); }
    return s * (2 * Math.PI / N) / (Math.PI * A);
  }
  return { defaults, klingel, dr, curveShift, minRadiusNoFlange, run, equivConicity };
});
