/* Module 03 core: creep-force characteristics and single-wheelset slip dynamics (node + browser) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../assets/mathlib.js'), require('../assets/rail.js'));
  else root.M03 = factory(root.ML, root.RAIL);
})(typeof self !== 'undefined' ? self : this, function (ML, RAIL) {
  'use strict';
  const g = 9.80665;
  /** Friction states (Polach friction law parameters). Indicative values for instruction. */
  const FRICTION = {
    dry: { name: 'Dry rail', mu0: 0.55, A: 0.40, B: 0.60, kA: 1.0, kS: 0.40 },
    wet: { name: 'Wet rail', mu0: 0.30, A: 0.40, B: 0.20, kA: 0.9, kS: 0.35 },
    leaf: { name: 'Leaf film / contamination', mu0: 0.12, A: 0.50, B: 0.20, kA: 0.7, kS: 0.25 }
  };
  /** wheel contact parameter set from normal load */
  function contact(Qw, C, G) {
    const k = Math.cbrt(Qw / 80e3);
    return { Q: Qw, G: G || 8.4e10, a: 6.0e-3 * k, b: 4.0e-3 * k, C: C || 4.1 };
  }
  /** tangential force on one wheel (N) for creepage s at speed V */
  function wheelForce(s, V, ct, fr) { return RAIL.polach(s, V, Object.assign({}, ct, fr)); }
  /** characteristic: array of F/Q vs creepage */
  function curve(ct, fr, V, smax, n) {
    const s = ML.linspace(0, smax, n || 300); return { s, f: s.map(x => wheelForce(x, V, ct, fr) / ct.Q) };
  }
  function peak(c) { let m = 0, i0 = 0; c.f.forEach((v, i) => { if (v > m) { m = v; i0 = i; } }); return { mu: m, s: c.s[i0] }; }

  /** Single driven wheelset with train mass share. State: omega (rad/s), v (m/s), u (torque limiter 0..1) */
  function create(p) { return { t: 0, om: p.v0 / p.r, v: p.v0, u: 1, trip: false, F: 0, s: 0, w: 0, muAvail: 0 }; }
  function muState(t, p) { return (t >= p.tOn && t < p.tOn + p.dur) ? p.low : p.high; }
  function derivs(t, y, p, ctrl) {
    const om = y[0], v = Math.max(y[1], 0.05), u = y[2], w = om * p.r - v, V = Math.max(v, 1), s = w / V;
    const fr = muState(t, p), ct = contact(p.Q, p.C);
    const F = 2 * wheelForce(s, V, ct, fr);
    const Mdem = p.Fdem * p.r, M = ctrl ? Mdem * u : Mdem;
    const dom = (M - F * p.r) / p.J, dv = (F - p.mAx * g * 0.003 - 0) / p.mAx;
    let du = 0;
    if (ctrl) du = w > p.wref ? -p.kd * (w - p.wref) / p.wref * u - 0.0 : p.ku * (1 - u);
    return [dom, dv, du];
  }
  function step(S, p, ctrl, dt) {
    if (S.trip) return;
    const y = ML.rk4((t, yy) => derivs(t, yy, p, ctrl), S.t, [S.om, S.v, S.u], dt);
    S.om = y[0]; S.v = Math.max(0, y[1]); S.u = ML.clamp(y[2], 0, 1); S.t += dt;
    const v = Math.max(S.v, 1); S.w = S.om * p.r - S.v; S.s = S.w / v;
    const fr = muState(S.t, p), ct = contact(p.Q, p.C); S.F = 2 * wheelForce(S.s, v, ct, fr);
    S.muAvail = peak(curve(ct, fr, v, 0.2, 80)).mu;
    if (S.w > 25) S.trip = true;       // wheelset overspeed protection (simulation stop)
  }
  function defaults() {
    return { r: 0.46, J: 420, mAx: 120000, Q: 80e3, C: 4.1, v0: 12, Fdem: 0, high: FRICTION.dry, low: FRICTION.wet, tOn: 3, dur: 4, wref: 1.2, kd: 6, ku: 0.35 };
  }
  return { FRICTION, contact, wheelForce, curve, peak, create, step, defaults, muState };
});
