/* Module 07 - Curving, Cant and Quasi-static Limits (UI) */
(function () {
  'use strict';
  const M = window.M07, D = UI.draw, g = M.g;

  /* ---------- Simulation 7.1 ---------- */
  const c1 = UI.controls(document.getElementById('c1'), [
    { group: 'Curve and operation' },
    { k: 'R', label: 'Curve radius', min: 200, max: 3000, step: 25, v: 800, unit: 'm', dec: 0 },
    { k: 'V', label: 'Speed', min: 40, max: 200, step: 1, v: 110, unit: 'km/h', dec: 0 },
    { k: 'e', label: 'Applied cant', min: 0, max: 165, step: 5, v: 100, unit: 'mm', dec: 0 },
    { group: 'Limits' },
    { k: 'emax', label: 'Maximum cant', min: 100, max: 185, step: 5, v: 165, unit: 'mm', dec: 0, hint: 'Indian Railways broad gauge: 165 mm.' },
    { k: 'd', label: 'Permitted cant deficiency', min: 50, max: 125, step: 5, v: 75, unit: 'mm', dec: 0, hint: '75 mm; up to 100 mm for nominated stock.' },
    { group: 'Transition criteria' },
    { k: 'grad', label: 'Cant gradient 1 in', min: 360, max: 1000, step: 20, v: 720, dec: 0 },
    { k: 'rc', label: 'Rate of change of cant', min: 20, max: 50, step: 1, v: 35, unit: 'mm/s', dec: 0 },
    { k: 'rd', label: 'Rate of change of deficiency', min: 30, max: 80, step: 1, v: 55, unit: 'mm/s', dec: 0 }
  ], () => draw1());
  const r1 = UI.readouts(document.getElementById('r1'), [
    { k: 'eq', label: 'Equilibrium cant at V', unit: 'mm' }, { k: 'cd', label: 'Cant deficiency', unit: 'mm' }, { k: 'ce', label: 'Cant excess at 60 km/h', unit: 'mm' },
    { k: 'a', label: 'Unbalanced acceleration', unit: 'm/s²' }, { k: 'vm', label: 'Maximum speed for this cant', unit: 'km/h' }, { k: 'lt', label: 'Governing transition length', unit: 'm' }
  ]);
  const t1 = new Plot(document.getElementById('p1'), { title: 'Required (equilibrium) cant vs speed', xlabel: 'Speed (km/h)', ylabel: 'Cant (mm)', xname: 'V (km/h)', xmin: 0, ymin: 0 });
  const t2 = new Plot(document.getElementById('p2'), { title: 'Maximum speed vs curve radius', xlabel: 'Curve radius (m)', ylabel: 'Speed (km/h)', xname: 'R (m)', ymin: 0 });
  const t3 = new Plot(document.getElementById('p3'), { title: 'Minimum transition length vs speed', xlabel: 'Speed (km/h)', ylabel: 'Length (m)', xname: 'V (km/h)', xmin: 0, ymin: 0 });
  const t4 = new Plot(document.getElementById('p4'), { title: 'Unbalanced acceleration vs speed', xlabel: 'Speed (km/h)', ylabel: 'a (m/s²)', xname: 'V (km/h)', xmin: 0, noZero: true });
  function draw1() {
    const v = c1.v, Vs = ML.linspace(20, 200, 80), lim = { grad: v.grad, rc: v.rc, rd: v.rd };
    t1.set([{ name: 'equilibrium cant', x: Vs, y: Vs.map(V => M.eqCant(V, v.R)), color: '#003FA5', width: 2.2 }, { name: 'min. cant for deficiency limit', x: Vs, y: Vs.map(V => Math.max(0, M.eqCant(V, v.R) - v.d)), color: '#00724D', width: 1.6, dash: [5, 3] }]);
    t1.hlines = [{ y: v.emax, color: '#B91C1C', label: 'max cant' }, { y: v.e, color: '#D97706', label: 'applied' }]; t1.vlines = [{ x: v.V, color: '#6B849E', label: 'now' }];
    const Rs = ML.linspace(200, 3000, 80);
    t2.set([{ name: 'applied cant + deficiency', x: Rs, y: Rs.map(R => M.vMax(R, v.e, v.d)), color: '#003FA5', width: 2.2 }, { name: 'maximum cant + deficiency', x: Rs, y: Rs.map(R => M.vMax(R, v.emax, v.d)), color: '#00724D', width: 1.6 }, { name: 'equilibrium (no deficiency)', x: Rs, y: Rs.map(R => M.vMax(R, v.e, 0)), color: '#9FB6D4', dash: [4, 3], width: 1.4 }]);
    t2.vlines = [{ x: v.R, color: '#6B849E', label: 'R' }]; t2.hlines = [{ y: v.V, color: '#D97706', label: 'speed' }];
    const mk = k => Vs.map(V => { const eq = M.eqCant(V, v.R), e = Math.min(v.e, v.emax), d = Math.max(0, eq - e); return M.transition(V, e, d, lim)[k]; });
    t3.set([{ name: 'cant gradient', x: Vs, y: mk('grad'), color: '#003FA5', width: 1.8 }, { name: 'cant rate', x: Vs, y: mk('rate'), color: '#00724D', width: 1.8 }, { name: 'deficiency rate', x: Vs, y: mk('defrate'), color: '#D97706', width: 1.8 }]); t3.vlines = [{ x: v.V, color: '#6B849E', label: 'now' }];
    t4.set([{ name: 'a', x: Vs, y: Vs.map(V => M.aUnb(V, v.R, v.e)), color: '#003FA5', width: 2.2 }]);
    t4.hlines = [{ y: g * v.d / 1000 / M.G, color: '#B91C1C', label: 'deficiency limit' }, { y: 0, color: '#6B849E', dash: [2, 3] }]; t4.vlines = [{ x: v.V, color: '#6B849E', label: 'now' }];
    const eq = M.eqCant(v.V, v.R), cd = Math.max(0, eq - v.e), a = M.aUnb(v.V, v.R, v.e), tr = M.transition(v.V, v.e, cd, lim), Lt = Math.max(tr.grad, tr.rate, tr.defrate), vm = M.vMax(v.R, v.e, v.d);
    r1.set('eq', eq.toFixed(0)); r1.set('cd', cd.toFixed(0), cd > v.d ? 'warn' : ''); r1.set('ce', Math.max(0, v.e - M.eqCant(60, v.R)).toFixed(0), v.e - M.eqCant(60, v.R) > 75 ? 'warn' : '');
    r1.set('a', a.toFixed(2)); r1.set('vm', vm.toFixed(0), v.V > vm ? 'warn' : ''); r1.set('lt', Lt.toFixed(0));
  }
  draw1();

  /* ---------- Simulation 7.2 ---------- */
  const c2 = UI.controls(document.getElementById('c2'), [
    { group: 'Curve' },
    { k: 'V', label: 'Speed', min: 40, max: 200, step: 1, v: 120, unit: 'km/h', dec: 0 },
    { k: 'R', label: 'Curve radius', min: 300, max: 3000, step: 25, v: 900, unit: 'm', dec: 0 },
    { k: 'e', label: 'Cant', min: 0, max: 165, step: 5, v: 90, unit: 'mm', dec: 0 },
    { k: 'Lt', label: 'Transition length', min: 10, max: 250, step: 5, v: 100, unit: 'm', dec: 0 },
    { group: 'Carbody roll' },
    { k: 'fr', label: 'Roll natural frequency', min: 0.3, max: 1.2, step: 0.05, v: 0.6, unit: 'Hz', dec: 2 },
    { k: 'zr', label: 'Roll damping ratio', min: 0.05, max: 0.5, step: 0.01, v: 0.2, dec: 2 },
    { k: 'sr', label: 'Roll flexibility', min: 0.05, max: 0.5, step: 0.01, v: 0.2, dec: 2, hint: 'Static roll angle per g of unbalanced lateral acceleration.' }
  ], () => rerun2());
  const r2 = UI.readouts(document.getElementById('r2'), [
    { k: 'ss', label: 'Steady unbalanced accel.', unit: 'm/s²' }, { k: 'pk', label: 'Peak felt lateral accel.', unit: 'm/s²' },
    { k: 'jk', label: 'Peak jerk', unit: 'm/s³' }, { k: 'ph', label: 'Peak roll angle', unit: 'mrad' }, { k: 'os', label: 'Overshoot of felt accel.', unit: '%' }, { k: 'tt', label: 'Time in transition', unit: 's' }
  ]);
  const cv2 = document.getElementById('a2');
  const u1 = new Plot(document.getElementById('p5'), { title: 'Track cant', xlabel: 'Time (s)', ylabel: 'Cant (mm)', xname: 't (s)', xmin: 0, ymin: 0 });
  const u2 = new Plot(document.getElementById('p6'), { title: 'Lateral acceleration', xlabel: 'Time (s)', ylabel: 'Acceleration (m/s²)', xname: 't (s)', xmin: 0, noZero: true });
  const u3 = new Plot(document.getElementById('p7'), { title: 'Carbody roll angle', xlabel: 'Time (s)', ylabel: 'Roll (mrad)', xname: 't (s)', xmin: 0, noZero: true });
  const u4 = new Plot(document.getElementById('p8'), { title: 'Jerk of felt acceleration (0.4 s average)', xlabel: 'Time (s)', ylabel: 'Jerk (m/s³)', xname: 't (s)', xmin: 0, noZero: true });
  let run2 = null, T2 = 0, lp;
  function rerun2() {
    const v = c2.v, p = { V: v.V, R: v.R, e: v.e, Lt: v.Lt, fr: v.fr, zr: v.zr, sr: v.sr, T: 24, x0: v.V / 3.6 * 3 };
    run2 = M.runCurve(p); T2 = 0; const o = run2, f = a => a.filter((_, i) => i % 5 === 0), xs = f(o.t);
    const tt = v.Lt / (v.V / 3.6), ss = M.aUnb(v.V, v.R, v.e);
    u1.set([{ name: 'cant', x: xs, y: f(o.cant), color: '#003FA5', width: 2.2 }]);
    u2.set([{ name: 'unbalanced (track plane)', x: xs, y: f(o.a), color: '#9FB6D4', width: 1.8 }, { name: 'felt in carbody', x: xs, y: f(o.ap), color: '#003FA5', width: 2.2 }]);
    u3.set([{ name: 'roll', x: xs, y: f(o.phi), color: '#D97706', width: 2 }]);
    u4.set([{ name: 'jerk', x: xs, y: f(o.jerk), color: '#B91C1C', width: 1.8 }]);
    const pkA = Math.max.apply(null, o.ap.map(Math.abs)), pkJ = Math.max.apply(null, o.jerk.map(Math.abs)), pkP = Math.max.apply(null, o.phi.map(Math.abs));
    const stat = ss * (1 + v.sr);
    r2.set('ss', ss.toFixed(2)); r2.set('pk', pkA.toFixed(2)); r2.set('jk', pkJ.toFixed(2), pkJ > 0.6 ? 'warn' : ''); r2.set('ph', pkP.toFixed(1)); r2.set('os', Math.abs(stat) > 0.02 ? ((pkA / Math.abs(stat) - 1) * 100).toFixed(0) : '-'); r2.set('tt', tt.toFixed(1));
    [u1, u2, u3, u4].forEach(u => u.vlines = [{ x: 3, color: '#9FB6D4', dash: [3, 3] }, { x: 3 + tt, color: '#9FB6D4', dash: [3, 3] }]);
  }
  function draw() {
    if (!run2) return; const { ctx, w, h } = UI.fit(cv2); T2 = (T2 + 0.016 * 3) % 24; const i = Math.min(run2.t.length - 1, Math.floor(T2 / 0.01));
    const cx = w * 0.5, gy = h - 40, rail = 70, ang = (run2.cant[i] / 1000) / M.G, phi = run2.phi[i] / 1000, ex = 4;
    ctx.fillStyle = '#EEF3FB'; ctx.fillRect(0, gy + 6, w, h - gy);
    ctx.save(); ctx.translate(cx, gy); ctx.rotate(-ang * ex);
    ctx.strokeStyle = '#6B849E'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-rail - 40, 4); ctx.lineTo(rail + 40, 4); ctx.stroke();
    ctx.fillStyle = '#003FA5'; [-rail, rail].forEach(x => ctx.fillRect(x - 6, -6, 12, 10));
    ctx.translate(0, -14); ctx.rotate(-phi * ex * 1.6);
    ctx.fillStyle = 'rgba(159,182,212,.45)'; ctx.strokeStyle = '#003FA5'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.rect(-62, -90, 124, 86); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(-48, -76, 30, 22); ctx.fillRect(-12, -76, 30, 22); ctx.fillRect(24, -76, 24, 22);
    ctx.restore();
    ctx.strokeStyle = '#9FB6D4'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(cx - 140, gy + 4); ctx.lineTo(cx + 140, gy + 4); ctx.stroke(); ctx.setLineDash([]);
    D.label(ctx, 'Rear view, angles exaggerated. Cant ' + run2.cant[i].toFixed(0) + ' mm, roll ' + run2.phi[i].toFixed(1) + ' mrad', 12, 15, '#0B1A2E', 'left', 11);
    D.label(ctx, 't = ' + T2.toFixed(1) + ' s    felt a = ' + run2.ap[i].toFixed(2) + ' m/s²', w - 12, 15, '#4A5F78', 'right', 10.5);
    ctx.fillStyle = '#003FA5'; ctx.fillRect(12, h - 8, (w - 24) * T2 / 24, 3); ctx.fillStyle = '#D5DEEA'; ctx.fillRect(12 + (w - 24) * T2 / 24, h - 8, (w - 24) * (1 - T2 / 24), 3);
  }
  UI.buttons(document.getElementById('b2'), [{ label: 'Restart', cls: 'pri', onclick: () => { T2 = 0; } }]);
  lp = UI.loop(() => {}, draw, 0.016, 1);
  rerun2();

  /* ---------- Simulation 7.3 ---------- */
  const c3 = UI.controls(document.getElementById('c3'), [
    { group: 'Flange contact' },
    { k: 'mu', label: 'Friction coefficient', min: 0.1, max: 0.6, step: 0.05, v: 0.3, dec: 2 },
    { k: 'fa', label: 'Flange angle', min: 55, max: 75, step: 1, v: 68, unit: '°', dec: 0 },
    { group: 'Crosswind' },
    { k: 'V', label: 'Train speed', min: 80, max: 360, step: 5, v: 200, unit: 'km/h', dec: 0 },
    { k: 'W', label: 'Wind speed (perpendicular)', min: 0, max: 45, step: 1, v: 20, unit: 'm/s', dec: 0 },
    { k: 'hcg', label: 'Centre-of-gravity height', min: 1.2, max: 2.2, step: 0.05, v: 1.8, unit: 'm', dec: 2 },
    { k: 'Cy', label: 'Side-force coefficient', min: 1, max: 4, step: 0.1, v: 2.5, dec: 1 },
    { k: 'lim', label: 'Unloading limit', min: 0.6, max: 1.0, step: 0.05, v: 0.9, dec: 2 }
  ], () => draw3());
  const r3 = UI.readouts(document.getElementById('r3'), [
    { k: 'nad', label: 'Nadal limit Y/Q', unit: '' }, { k: 'unl', label: 'Wheel unloading ratio', unit: '' }, { k: 'wc', label: 'Critical wind speed at this V', unit: 'm/s' }
  ]);
  const w1 = new Plot(document.getElementById('p9'), { title: 'Nadal limit vs flange angle', xlabel: 'Flange angle (deg)', ylabel: 'Y/Q limit', xname: 'δ (deg)', ymin: 0 });
  const w2 = new Plot(document.getElementById('p10'), { title: 'Wheel unloading vs crosswind speed', xlabel: 'Wind speed (m/s)', ylabel: 'ΔQ/Q', xname: 'W (m/s)', xmin: 0, ymin: 0 });
  const w3 = new Plot(document.getElementById('p11'), { title: 'Critical crosswind speed vs train speed', xlabel: 'Train speed (km/h)', ylabel: 'Wind speed (m/s)', xname: 'V (km/h)', ymin: 0 });
  const WP = (v, V, W) => ({ V, W, R: 0, e: 0, m: 45000, hcg: v.hcg, hw: 1.6, s: 1.5, Cy: v.Cy, Aside: 70, sr: 0.2 });
  function critWind(v, V) { let lo = 0, hi = 80; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (M.unloading(WP(v, V, m)).ratio < v.lim) lo = m; else hi = m; } return lo; }
  function draw3() {
    const v = c3.v, fa = ML.linspace(55, 75, 21), mus = [0.2, 0.3, 0.4, 0.5];
    w1.set(mus.map((m, i) => ({ name: 'μ = ' + m.toFixed(1), x: fa, y: fa.map(a => M.nadal(a, m)), color: ['#00724D', '#003FA5', '#D97706', '#B91C1C'][i], width: 1.8 })));
    w1.vlines = [{ x: v.fa, color: '#6B849E', label: 'selected' }];
    const Ws = ML.linspace(0, 45, 50);
    w2.set([{ name: 'at selected speed', x: Ws, y: Ws.map(W => M.unloading(WP(v, v.V, W)).ratio), color: '#003FA5', width: 2.2 }, { name: 'at 300 km/h', x: Ws, y: Ws.map(W => M.unloading(WP(v, 300, W)).ratio), color: '#D97706', width: 1.6 }, { name: 'at 120 km/h', x: Ws, y: Ws.map(W => M.unloading(WP(v, 120, W)).ratio), color: '#00724D', width: 1.6 }]);
    w2.hlines = [{ y: v.lim, color: '#B91C1C', label: 'limit' }]; w2.vlines = [{ x: v.W, color: '#6B849E', label: 'selected' }];
    const Vs = ML.linspace(60, 360, 40); w3.set([{ name: 'critical wind speed', x: Vs, y: Vs.map(V => critWind(v, V)), color: '#003FA5', width: 2.2 }]); w3.vlines = [{ x: v.V, color: '#6B849E', label: 'selected' }];
    r3.set('nad', M.nadal(v.fa, v.mu).toFixed(2)); const u = M.unloading(WP(v, v.V, v.W)).ratio; r3.set('unl', u.toFixed(2), u > v.lim ? 'warn' : ''); r3.set('wc', critWind(v, v.V).toFixed(1));
  }
  draw3();

  UI.quiz(document.getElementById('quiz1'), [
    { q: 'Equilibrium cant for a 1750 mm rail-centre spacing at 100 km/h on a 600 m curve is closest to:', opts: ['50 mm', '130 mm', '230 mm', '300 mm'], a: 2, why: 'e = G V² / (127 R) = 1.75 × 10 000 / (127 × 600) = 0.2297 m = 230 mm, well above the 165 mm limit, so a deficiency would be needed or the speed reduced.' },
    { q: 'Cant deficiency is the amount by which:', opts: ['applied cant exceeds equilibrium cant', 'equilibrium cant exceeds applied cant', 'transition length exceeds the minimum', 'the outer rail exceeds the inner rail in height at standstill'], a: 1, why: 'Equilibrium cant at the operating speed minus applied cant. It is positive when the vehicle travels faster than the balancing speed.' },
    { q: 'Adding a longer transition curve at fixed speed will:', opts: ['raise the steady lateral acceleration', 'reduce the jerk and the roll excitation but not the steady value', 'increase the curve radius', 'increase the equilibrium cant'], a: 1, why: 'A longer transition spreads the change in curvature and cant over more time, so the rates fall; the steady-state unbalanced acceleration depends only on speed, radius and cant.' },
    { q: 'A crosswind with the same speed acts more severely on a vehicle that:', opts: ['is heavier with a lower centre of gravity', 'is lighter, taller and has a larger side area', 'runs slower with the same shape', 'has a wider track gauge'], a: 1, why: 'Overturning moment grows with side area and lever arm; the restoring moment is the weight times half the rail spacing.' }
  ]);
  UI.math();
})();
