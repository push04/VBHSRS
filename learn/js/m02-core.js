/* Module 02 core: longitudinal train dynamics (node + browser) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.M02 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const g = 9.80665, RHO_AIR = 1.225;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /** Indicative parameter sets for teaching (not official specifications). */
  const PRESETS = {
    emu12: { name: 'Suburban EMU, 12 cars', M: 800, Pkw: 4200, TEs: 560, fad: 0.5, rho: 1.06, a0: 1.8, b0: 0.016, CdA: 6, bs: 0.8, vmax: 110 },
    exp: { name: 'Loco-hauled express (electric loco + 22 coaches)', M: 1250, Pkw: 5600, TEs: 323, fad: 0.098, rho: 1.04, a0: 1.7, b0: 0.014, CdA: 9, bs: 0.6, vmax: 130 },
    frt: { name: 'Heavy freight (two electric locomotives + wagons)', M: 3600, Pkw: 11200, TEs: 920, fad: 0.068, rho: 1.03, a0: 1.5, b0: 0.010, CdA: 14, bs: 0.35, vmax: 80 },
    hs: { name: 'High-speed EMU, 16 cars', M: 1000, Pkw: 9600, TEs: 600, fad: 0.5, rho: 1.06, a0: 1.5, b0: 0.012, CdA: 8, bs: 0.9, vmax: 200 }
  };

  /** Route presets: segments {len m, grad permille, R curve radius m (0 = straight), vlim km/h}; stops = positions (m). */
  function seg(len, grad, R, vlim) { return { len, grad, R, vlim }; }
  const ROUTES = {
    plain: { name: 'Plain section, 50 km, one intermediate stop', stopsAt: [25000, 50000], segs: [seg(5000, 0, 0, 100), seg(4000, 2, 2000, 110), seg(8000, 0, 0, 130), seg(3000, -3, 1500, 110), seg(5000, 0, 0, 130), seg(4000, 0, 0, 100), seg(6000, 0, 0, 130), seg(5000, 3, 1800, 110), seg(5000, 0, 0, 100), seg(5000, 0, 0, 130)] },
    ghat: { name: 'Hill section, 24 km (ruling gradient 1 in 83)', stopsAt: [24000], segs: [seg(3000, 0, 0, 80), seg(2000, 6, 800, 70), seg(6000, 12, 600, 60), seg(3000, 0, 700, 60), seg(4000, -12, 600, 60), seg(4000, -6, 800, 70), seg(2000, 0, 0, 80)] },
    sub: { name: 'Suburban line, 18 km, stops every 3.6 km', stopsAt: [3600, 7200, 10800, 14400, 18000], segs: [seg(3000, 0, 0, 80), seg(1200, 4, 1200, 80), seg(3000, 0, 0, 100), seg(1800, -4, 1200, 80), seg(4000, 0, 0, 100), seg(1500, 0, 900, 70), seg(3500, 0, 0, 100)] }
  };

  /** Build per-10 m grid: elevation, gradient, curve radius, limit, allowed speed (braking-curve compatible). */
  function buildRoute(rt, bs, vmaxKmh) {
    const ds = 10; let L = 0; rt.segs.forEach(s => L += s.len);
    const n = Math.round(L / ds) + 1, grad = new Float64Array(n), Rc = new Float64Array(n), lim = new Float64Array(n), h = new Float64Array(n), al = new Float64Array(n);
    let i = 0; for (const s of rt.segs) { const k = Math.round(s.len / ds); for (let j = 0; j < k && i < n; j++, i++) { grad[i] = s.grad; Rc[i] = s.R; lim[i] = Math.min(s.vlim, vmaxKmh) / 3.6; } }
    for (; i < n; i++) { const s = rt.segs[rt.segs.length - 1]; grad[i] = s.grad; Rc[i] = s.R; lim[i] = Math.min(s.vlim, vmaxKmh) / 3.6; }
    for (let k = 1; k < n; k++) h[k] = h[k - 1] + grad[k - 1] / 1000 * ds;
    const stopIdx = rt.stopsAt.map(p => Math.min(n - 1, Math.round(p / ds)));
    // backward pass
    al[n - 1] = 0; const bb = 0.85 * bs;
    for (let k = n - 2; k >= 0; k--) al[k] = Math.min(lim[k], Math.sqrt(al[k + 1] * al[k + 1] + 2 * bb * ds));
    for (const si of stopIdx) { al[si] = 0; for (let k = si - 1; k >= 0; k--) al[k] = Math.min(al[k], Math.sqrt(al[k + 1] * al[k + 1] + 2 * bb * ds)); }
    // forward re-limit to limits (already via min)
    return { ds, n, L, grad, Rc, lim, h, al, stopIdx, stops: stopIdx.map(k => k * ds) };
  }

  /** Davis-type running resistance (N): mechanical (a0 + b0*V) in N/kN with V in km/h, plus aerodynamic 0.5 rho CdA v^2 */
  function resistance(v, P) {
    const W = P.M * 1000 * g, vk = v * 3.6;
    return W * (P.a0 + P.b0 * vk) / 1000 + 0.5 * RHO_AIR * P.CdA * v * v;
  }
  /** Adhesion coefficient (Curtius-Kniffler) times condition factor */
  function mu(v, cond) { return (7.5 / (v * 3.6 + 44) + 0.161) * cond; }
  /** Tractive effort envelope (N) at speed v: min(starting TE, P/v, adhesion limit) ; also returns limiting regime */
  function tractiveEffort(v, P) {
    const Fc = P.TEs * 1000, Fp = P.Pkw * 1000 / Math.max(v, 0.5), Fa = mu(v, P.cond) * P.fad * P.M * 1000 * g;
    const F = Math.min(Fc, Fp, Fa); return { F, regime: F === Fa && Fa < Math.min(Fc, Fp) ? 'adhesion' : F === Fc ? 'current limit' : 'power limit', Fc, Fp, Fa };
  }
  function gradeForce(P, gr) { return P.M * 1000 * g * gr / 1000; }
  function curveForce(P, R) { return R > 0 ? P.M * 1000 * g * (700 / R) / 1000 : 0; }

  /** Speed at which TE equals resistance + grade force (balancing speed), m/s. Returns 0 if cannot move. */
  function balancingSpeed(P, gr) {
    let lo = 0.5, hi = P.vmax / 3.6;
    const f = v => tractiveEffort(v, P).F - resistance(v, P) - gradeForce(P, gr);
    if (f(lo) <= 0) return 0; if (f(hi) >= 0) return hi;
    for (let i = 0; i < 40; i++) { const m = 0.5 * (lo + hi); if (f(m) > 0) lo = m; else hi = m; }
    return 0.5 * (lo + hi);
  }

  /** Simulation state + step function */
  function createRun(P, route) {
    const R = buildRoute(route, P.bs, P.vmax);
    return { P, R, s: 0, v: 0, t: 0, Ft: 0, Fb: 0, Fres: 0, dwell: 0, nextStop: 0, done: false, Eel: 0, Ereg: 0, vmaxSeen: 0, regime: '-', Ftlag: 0, stopsLog: [] };
  }
  function step(S, dt) {
    if (S.done) return;
    const { P, R } = S, rhoM = P.rho * P.M * 1000;
    const idx = clamp(Math.floor(S.s / R.ds), 0, R.n - 2), fr = (S.s - idx * R.ds) / R.ds;
    const lim = R.lim[idx], al = R.al[idx] + (R.al[idx + 1] - R.al[idx]) * fr, gr = R.grad[idx], Rc = R.Rc[idx];
    S.t += dt;
    if (S.dwell > 0) { S.dwell -= dt; S.v = 0; S.Ft = S.Fb = 0; S.Ftlag = 0; if (S.dwell <= 0) S.dwell = 0; return; }
    const va = Math.min(al, lim) * 0.985;
    const aDes = clamp(0.8 * (va - S.v), -P.bs, 0.95 * P.TEs * 1000 / rhoM);
    const Fres = resistance(S.v, P) + gradeForce(P, gr) + curveForce(P, Rc);
    let Freq = rhoM * aDes + Fres, Ft = 0, Fb = 0;
    const te = tractiveEffort(S.v, P);
    if (Freq >= 0) { Ft = Math.min(Freq, te.F); S.regime = Freq > te.F ? te.regime : 'holding'; }
    else { Fb = Math.min(-Freq, 1.25 * P.bs * rhoM); S.regime = 'braking'; }
    // first-order force build-up (drive and brake response)
    const tau = 0.7; S.Ft += (Ft - S.Ft) * Math.min(1, dt / tau); S.Fb += (Fb - S.Fb) * Math.min(1, dt / 0.5);
    S.Fres = Fres;
    const a = (S.Ft - S.Fb - Fres) / rhoM;
    let vn = Math.max(0, S.v + a * dt); const ds = 0.5 * (S.v + vn) * dt;
    S.s += ds; S.v = vn;
    S.Eel += S.Ft * S.v / P.eta * dt / 3.6e6; if (P.regen) S.Ereg += P.regenShare * S.Fb * S.v * P.eta * dt / 3.6e6;
    S.vmaxSeen = Math.max(S.vmaxSeen, S.v);
    // stops
    const target = R.stops[S.nextStop];
    if (target !== undefined && S.s >= target - 1.0 && S.v < 0.6) {
      S.s = target; S.v = 0; S.Ft = S.Fb = 0; S.stopsLog.push({ pos: target, t: S.t });
      S.nextStop++; if (S.nextStop >= R.stops.length) { S.done = true; } else { S.dwell = P.dwell; S.s += 2.5; }
    }
    if (S.t > 6 * 3600) S.done = true;
  }
  /** Run to completion headlessly and return summary (used for tests / quick answers) */
  function runAll(P, route, dt) {
    const S = createRun(P, route); dt = dt || 0.2; let n = 0; while (!S.done && n < 200000) { step(S, dt); n++; }
    return S;
  }
  return { PRESETS, ROUTES, buildRoute, resistance, tractiveEffort, balancingSpeed, gradeForce, curveForce, mu, createRun, step, runAll, g };
});
