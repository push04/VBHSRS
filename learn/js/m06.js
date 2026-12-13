/* Module 06 - Lateral stability of the complete vehicle (UI) */
(function () {
  'use strict';
  const D = UI.draw;
  const c1 = UI.controls(document.getElementById('c1'), [
    { group: 'Operating condition' },
    { k: 'V', label: 'Speed for mode analysis', min: 60, max: 450, step: 5, v: 250, unit: 'km/h', dec: 0 },
    { k: 'lam', label: 'Equivalent conicity λ', min: 0.03, max: 0.40, step: 0.01, v: 0.15, dec: 2 },
    { k: 'f', label: 'Creep coefficient f₁₁ = f₂₂', min: 2, max: 14, step: 0.5, v: 8, unit: 'MN', dec: 1 },
    { group: 'Primary suspension' },
    { k: 'kpx', label: 'Longitudinal stiffness kpx', min: 2, max: 60, step: 1, v: 14, unit: 'MN/m', dec: 0, hint: 'Per axlebox. This is the main source of wheelset yaw restraint.' },
    { k: 'kpy', label: 'Lateral stiffness kpy', min: 1, max: 20, step: 0.5, v: 6, unit: 'MN/m', dec: 1 },
    { group: 'Secondary suspension and yaw dampers' },
    { k: 'ksy', label: 'Secondary lateral stiffness', min: 0.1, max: 1.2, step: 0.05, v: 0.35, unit: 'MN/m', dec: 2 },
    { k: 'csy', label: 'Secondary lateral damping', min: 5, max: 80, step: 1, v: 25, unit: 'kNs/m', dec: 0 },
    { k: 'yd', label: 'Yaw dampers fitted', type: 'check', v: true },
    { k: 'cyd', label: 'Yaw damper coefficient (each)', min: 20, max: 1000, step: 10, v: 250, unit: 'kNs/m', dec: 0 }
  ], (k) => { if (k === 'V') { drawModes(); } else schedule(); });
  const ro = UI.readouts(document.getElementById('r1'), [
    { k: 'vc', label: 'Critical speed', unit: 'km/h' }, { k: 'fc', label: 'Frequency at Vc', unit: 'Hz' }, { k: 'mode', label: 'Unstable mode', unit: '' },
    { k: 'zeta', label: 'Damping ratio at selected speed', unit: '' }, { k: 'f', label: 'Frequency at selected speed', unit: 'Hz' }, { k: 'cl', label: 'Margin to design speed 160 km/h', unit: '' }
  ]);
  const cv = document.getElementById('a1');
  const s1 = new Plot(document.getElementById('p1'), { title: 'Largest real part of the 28 eigenvalues', xlabel: 'Speed (km/h)', ylabel: 'Re(λ) (1/s)', xname: 'V (km/h)', noZero: true });
  const s2 = new Plot(document.getElementById('p2'), { title: 'Damping ratio of the three least-damped modes', xlabel: 'Speed (km/h)', ylabel: 'Damping ratio ζ', xname: 'V (km/h)', xmin: 0, ymin: -0.1, ymax: 0.6 });
  const s3 = new Plot(document.getElementById('p3'), { title: 'Critical speed vs conicity', xlabel: 'Conicity λ', ylabel: 'Critical speed (km/h)', xname: 'λ', ymin: 0, ymax: 700 });
  const s4 = new Plot(document.getElementById('p4'), { title: 'Critical speed vs primary longitudinal stiffness', xlabel: 'kpx (MN/m)', ylabel: 'Critical speed (km/h)', xname: 'kpx', ymin: 0, ymax: 700 });
  const s5 = new Plot(document.getElementById('p5'), { title: 'Critical speed vs yaw damper coefficient', xlabel: 'Yaw damper coefficient (kNs/m)', ylabel: 'Critical speed (km/h)', xname: 'cyd', ymin: 0, ymax: 700 });
  let P, mdl, modes = null, timer = null, lp, ph = 0;
  const SMAX = 200, SCAN = 28;
  function params(o) {
    const v = c1.v, p = RAIL.defaultVehicle();
    p.lam = v.lam; p.f11 = p.f22 = v.f * 1e6; p.kpx = v.kpx * 1e6; p.kpy = v.kpy * 1e6; p.ksy = v.ksy * 1e6; p.csy = v.csy * 1e3; p.cyd = v.cyd * 1e3; p.ydOn = v.yd ? 1 : 0;
    return Object.assign(p, o || {});
  }
  const vcOf = p => { const m = RAIL.buildLateral(p), vc = RAIL.criticalSpeed(p, m, 20, SMAX, SCAN); return vc == null ? null : vc * 3.6; };
  function schedule() { clearTimeout(timer); timer = setTimeout(compute, 120); }
  function compute() {
    P = params(); mdl = RAIL.buildLateral(P);
    const Vs = ML.linspace(20, 160, 57), mx = [], z = [[], [], []];
    Vs.forEach(V => { const ms = RAIL.lateralModes(P, mdl, V); mx.push(ms[0].re); const byz = ms.filter(m => m.f > 0.05).sort((a, b) => a.zeta - b.zeta).slice(0, 3); for (let i = 0; i < 3; i++) z[i].push(byz[i] ? byz[i].zeta : null); });
    const xs = Vs.map(v => v * 3.6);
    s1.set([{ name: 'max Re(λ)', x: xs, y: mx, color: '#003FA5', width: 2.2 }]); s1.hlines = [{ y: 0, color: '#B91C1C', dash: [4, 3] }];
    s2.set([0, 1, 2].map(i => ({ name: 'mode ' + (i + 1), x: xs, y: z[i].map(a => a == null ? NaN : a), color: ['#B91C1C', '#003FA5', '#00724D'][i], width: 1.8 })));
    const vc = vcOf(P); s1.vlines = s2.vlines = vc ? [{ x: vc, color: '#B91C1C', label: 'Vc' }] : [];
    ro.set('vc', vc ? vc.toFixed(0) : '> ' + (SMAX * 3.6).toFixed(0)); ro.set('cl', vc ? (vc / 160).toFixed(2) + ' x' : 'large');
    if (vc) { const ms = RAIL.lateralModes(P, mdl, vc / 3.6 * 1.001); ro.set('fc', ms[0].f.toFixed(2)); ro.set('mode', classify(vc / 3.6 * 1.001)); } else { ro.set('fc', '-'); ro.set('mode', '-'); }
    drawModes();
    // sweeps (deferred so the page stays responsive)
    setTimeout(() => {
      const ls = ML.linspace(0.04, 0.4, 13); s3.set([{ name: 'Vc', x: ls, y: ls.map(l => vcOf(params({ lam: l })) || 720), color: '#003FA5', width: 2.2 }]); s3.vlines = [{ x: c1.v.lam, color: '#6B849E', label: 'selected' }]; s3.hlines = [{ y: 720, color: '#9FB6D4', label: 'scan limit' }];
    }, 10);
    setTimeout(() => {
      const ks = ML.linspace(2, 60, 13); s4.set([{ name: 'with yaw dampers', x: ks, y: ks.map(k => vcOf(params({ kpx: k * 1e6, ydOn: 1 })) || 720), color: '#003FA5', width: 2.2 }, { name: 'without yaw dampers', x: ks, y: ks.map(k => vcOf(params({ kpx: k * 1e6, ydOn: 0 })) || 720), color: '#B91C1C', width: 2 }]); s4.vlines = [{ x: c1.v.kpx, color: '#6B849E', label: 'selected' }]; s4.hlines = [{ y: 720, color: '#9FB6D4', label: 'scan limit' }];
    }, 40);
    setTimeout(() => {
      const cs = ML.linspace(20, 1000, 12); s5.set([{ name: 'Vc', x: cs, y: cs.map(c => vcOf(params({ cyd: c * 1e3, ydOn: 1 })) || 720), color: '#003FA5', width: 2.2 }, { name: 'without dampers', x: cs, y: cs.map(() => vcOf(params({ ydOn: 0 })) || 720), color: '#B91C1C', dash: [5, 3], width: 1.6 }]); s5.vlines = [{ x: c1.v.cyd, color: '#6B849E', label: 'selected' }]; s5.hlines = [{ y: 720, color: '#9FB6D4', label: 'scan limit' }];
    }, 70);
  }
  function classify(V) {
    const A = RAIL.stateMatrix(P, mdl, V), ev = ML.eigvals(A); let b = ev[0]; ev.forEach(e => { if (e.re > b.re) b = e; });
    const v = ML.eigvec(A, b), n = 14; const ke = [0, 0, 0]; const M = mdl.M;
    for (let i = 0; i < n; i++) { const idx = n + i, a = Math.hypot(v.re[idx], v.im[idx]), e = M[i][i] * a * a; if (i < 2) ke[0] += e; else if (i < 6) ke[1] += e; else ke[2] += e; }
    const t = ke[0] + ke[1] + ke[2]; if (ke[0] / t > 0.5) return 'carbody'; if (ke[1] / t > 0.4) return 'bogie'; return 'wheelset';
  }
  function drawModes() {
    if (!mdl) return; const V = c1.v.V / 3.6, ms = RAIL.lateralModes(P, mdl, V); const crit = ms[0];
    ro.set('zeta', crit.zeta.toFixed(3), crit.re > 0 ? 'warn' : ''); ro.set('f', crit.f.toFixed(2));
    modes = { V, A: RAIL.stateMatrix(P, mdl, V), lam: ms[0] };
    const ev = ML.eigvals(modes.A); let b = ev[0]; ev.forEach(e => { if (e.re > b.re) b = e; });
    modes.lam = b; modes.vec = ML.eigvec(modes.A, b);
  }
  function anim() {
    if (!modes) return; const { ctx, w, h } = UI.fit(cv), n = 14, vec = modes.vec, om = Math.abs(modes.lam.im);
    ph += 0.016 * Math.min(om, 25) * 0.25; const cph = Math.cos(ph), sph = Math.sin(ph);
    const q = []; let mxy = 1e-9; for (let i = 0; i < n; i++) { q.push(vec.re[i] * cph - vec.im[i] * sph); }
    for (const i of [0, 2, 4, 6, 8, 10, 12]) mxy = Math.max(mxy, Math.hypot(vec.re[i], vec.im[i]));
    const yS = 26 / mxy;                                // px for largest lateral amplitude
    let mxp = 1e-9; for (const i of [1, 3, 5, 7, 9, 11, 13]) mxp = Math.max(mxp, Math.hypot(vec.re[i], vec.im[i])); const pS = 0.22 / mxp;
    const P0 = RAIL.defaultVehicle(), cy = h / 2, cx = w / 2, sx = Math.min(16, (w - 160) / 28);
    ctx.fillStyle = '#EEF3FB'; ctx.fillRect(0, cy - 50, w, 100);
    ctx.strokeStyle = '#003FA5'; ctx.lineWidth = 2; [-1, 1].forEach(s => { ctx.beginPath(); ctx.moveTo(10, cy + s * 36); ctx.lineTo(w - 10, cy + s * 36); ctx.stroke(); });
    const body = (x0, yy, psi, len, wid, fill, stroke) => { ctx.save(); ctx.translate(x0, cy + yy); ctx.rotate(psi); ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.fillRect(-len / 2, -wid / 2, len, wid); ctx.strokeRect(-len / 2, -wid / 2, len, wid); ctx.restore(); };
    const xb = [P0.lb, -P0.lb], xw = [P0.lw, -P0.lw];
    body(cx, q[0] * yS, -q[1] * pS * 0.4, 26 * sx * 0.9, 34, 'rgba(159,182,212,.35)', '#6B849E');
    for (let i = 0; i < 2; i++) {
      const bx = cx - xb[i] * sx, by = q[[2, 4][i]] * yS, bp = q[[3, 5][i]] * pS;
      body(bx, by, -bp, 5 * sx, 40, 'rgba(0,63,165,.12)', '#003FA5');
      for (let j = 0; j < 2; j++) { const wy = q[[[6, 8], [10, 12]][i][j]] * yS, wp = q[[[7, 9], [11, 13]][i][j]] * pS; const wx = cx - (xb[i] + xw[j]) * sx; ctx.save(); ctx.translate(wx, cy + wy); ctx.rotate(-wp); ctx.strokeStyle = '#0B1A2E'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 30); ctx.stroke(); ctx.fillStyle = '#B91C1C'; ctx.fillRect(-4, -34, 8, 7); ctx.fillRect(-4, 27, 8, 7); ctx.restore(); }
    }
    D.label(ctx, 'Least-damped mode at ' + c1.v.V + ' km/h (plan view, motion exaggerated)', 12, 15, '#0B1A2E', 'left', 11);
    D.label(ctx, (Math.abs(modes.lam.im) / 6.2832).toFixed(2) + ' Hz   Re(λ) = ' + modes.lam.re.toFixed(2) + ' 1/s' + (modes.lam.re > 0 ? '   unstable' : '   stable'), w - 12, 15, modes.lam.re > 0 ? '#B91C1C' : '#4A5F78', 'right', 10.5);
  }
  lp = UI.loop(() => {}, anim, 0.016, 1);
  UI.buttons(document.getElementById('b1'), [{ label: 'Recompute', cls: 'pri', onclick: compute }]);
  compute();


  /* ---------- Simulation 6.2: time-domain response of the linear vehicle model ---------- */
  const c2 = UI.controls(document.getElementById('c2'), [
    { k: 'V', label: 'Speed', min: 100, max: 600, step: 5, v: 300, unit: 'km/h', dec: 0, hint: 'Parameters are those set in Simulation 6.1.' },
    { k: 'y0', label: 'Initial wheelset offset', min: 0.5, max: 6, step: 0.5, v: 3, unit: 'mm', dec: 1 },
    { k: 'T', label: 'Duration', min: 4, max: 20, step: 1, v: 10, unit: 's', dec: 0 }
  ], () => run2());
  const r2 = UI.readouts(document.getElementById('r2'), [
    { k: 'g', label: 'Growth rate of motion', unit: '1/s' }, { k: 'o', label: 'Outcome', unit: '' }, { k: 'ac', label: 'Peak carbody accel.', unit: 'm/s²' }
  ]);
  const cv2 = document.getElementById('a2');
  const q1 = new Plot(document.getElementById('p6'), { title: 'Wheelset lateral displacement (leading axle)', xlabel: 'Time (s)', ylabel: 'y (mm)', xname: 't (s)', xmin: 0, noZero: true });
  const q2 = new Plot(document.getElementById('p7'), { title: 'Carbody lateral acceleration', xlabel: 'Time (s)', ylabel: 'a (m/s²)', xname: 't (s)', xmin: 0, noZero: true });
  const q3 = new Plot(document.getElementById('p8'), { title: 'Bogie yaw angle', xlabel: 'Time (s)', ylabel: 'ψ (mrad)', xname: 't (s)', xmin: 0, noZero: true });
  let tr = null, tAn = 0;
  function run2() {
    if (!P) compute(); const V = c2.v.V / 3.6, A = RAIL.stateMatrix(P, mdl, V), n = 14, N = 28, dt = 0.002, steps = Math.floor(c2.v.T / dt);
    let x = new Array(N).fill(0); [6, 8, 10, 12].forEach(i => x[i] = c2.v.y0 / 1e3);
    const f = s => { const o = new Array(N); for (let i = 0; i < N; i++) { let a = 0; const r = A[i]; for (let j = 0; j < N; j++) a += r[j] * s[j]; o[i] = a; } return o; };
    const rec = { t: [], q: [], ac: [] }, every = 5;
    for (let s = 0; s <= steps; s++) {
      if (s % every === 0) { rec.t.push(s * dt); rec.q.push(x.slice(0, n)); rec.ac.push(f(x)[n]); }
      const k1 = f(x), k2 = f(x.map((a, i) => a + dt / 2 * k1[i])), k3 = f(x.map((a, i) => a + dt / 2 * k2[i])), k4 = f(x.map((a, i) => a + dt * k3[i]));
      x = x.map((a, i) => a + dt / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    }
    tr = rec; tAn = 0;
    q1.set([{ name: 'y', x: rec.t, y: rec.q.map(q => q[6] * 1e3), color: '#003FA5', width: 1.8 }]);
    q2.set([{ name: 'a', x: rec.t, y: rec.ac, color: '#D97706', width: 1.6 }]);
    q3.set([{ name: 'bogie 1', x: rec.t, y: rec.q.map(q => q[3] * 1e3), color: '#00724D', width: 1.6 }]);
    const mx = RAIL.maxRealPart(P, mdl, V).re; r2.set('g', mx.toFixed(2)); r2.set('o', mx > 0 ? 'unstable: grows' : 'stable: decays', mx > 0 ? 'warn' : ''); r2.set('ac', Math.max.apply(null, rec.ac.map(Math.abs)).toFixed(2));
  }
  function anim2() {
    if (!tr) return; const { ctx, w, h } = UI.fit(cv2), n = 14, cy = h / 2, cx = w / 2, sx = Math.min(16, (w - 160) / 28), P0 = RAIL.defaultVehicle();
    tAn = (tAn + 0.016 * 0.8) % tr.t[tr.t.length - 1]; const i = Math.min(tr.t.length - 1, Math.floor(tAn / tr.t[tr.t.length - 1] * (tr.t.length - 1))), q = tr.q[i];
    let mx = 1e-6; tr.q.forEach(r => { mx = Math.max(mx, Math.abs(r[0]), Math.abs(r[6])); }); const sc = Math.min(30 / mx, 12 / 1e-3 * 1e-3 * 0 + 30 / mx);
    const yS = Math.min(sc, 9000), pS = 22 / Math.max(1e-6, Math.max.apply(null, tr.q.map(r => Math.abs(r[3])))) * 0.5;
    ctx.fillStyle = '#EEF3FB'; ctx.fillRect(0, cy - 50, w, 100); ctx.strokeStyle = '#003FA5'; ctx.lineWidth = 2; [-1, 1].forEach(s => { ctx.beginPath(); ctx.moveTo(10, cy + s * 36); ctx.lineTo(w - 10, cy + s * 36); ctx.stroke(); });
    const xb = [P0.lb, -P0.lb], xw = [P0.lw, -P0.lw];
    const body = (x0, yy, psi, len, wid, fill, stroke) => { ctx.save(); ctx.translate(x0, cy + yy); ctx.rotate(psi); ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.fillRect(-len / 2, -wid / 2, len, wid); ctx.strokeRect(-len / 2, -wid / 2, len, wid); ctx.restore(); };
    body(cx, q[0] * yS, -q[1] * pS * 0.4, 26 * sx * 0.9, 34, 'rgba(159,182,212,.35)', '#6B849E');
    for (let a = 0; a < 2; a++) { body(cx - xb[a] * sx, q[[2, 4][a]] * yS, -q[[3, 5][a]] * pS, 5 * sx, 40, 'rgba(0,63,165,.12)', '#003FA5'); for (let b = 0; b < 2; b++) { const wy = q[[[6, 8], [10, 12]][a][b]] * yS, wp = q[[[7, 9], [11, 13]][a][b]] * pS; ctx.save(); ctx.translate(cx - (xb[a] + xw[b]) * sx, cy + wy); ctx.rotate(-wp); ctx.strokeStyle = '#0B1A2E'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 30); ctx.stroke(); ctx.fillStyle = '#B91C1C'; ctx.fillRect(-4, -34, 8, 7); ctx.fillRect(-4, 27, 8, 7); ctx.restore(); } }
    D.label(ctx, 'Time response at ' + c2.v.V + ' km/h (plan view, motion exaggerated and scaled to the record maximum)', 12, 15, '#0B1A2E', 'left', 11); D.label(ctx, 't = ' + tr.t[i].toFixed(2) + ' s', w - 12, 15, '#4A5F78', 'right', 10.5);
  }
  UI.loop(() => {}, anim2, 0.016, 1);
  UI.buttons(document.getElementById('b2'), [{ label: 'Run', cls: 'pri', onclick: run2 }]);
  run2();

  UI.quiz(document.getElementById('quiz1'), [
    { q: 'A vehicle has a critical speed of 278 km/h with yaw dampers removed and 463 km/h with them fitted. The yaw dampers act mainly on:', opts: ['vertical bounce', 'the relative yaw between bogie and carbody', 'wheel profile wear', 'secondary vertical stiffness'], a: 1, why: 'Yaw dampers add damping to the bogie hunting mode, which is a relative yaw of the bogie against the carbody.' },
    { q: 'For a bogie vehicle the unstable mode closest to the critical speed is normally:', opts: ['a carbody bounce mode', 'a bogie or wheelset hunting mode at several Hz', 'a pitch mode below 1 Hz', 'a bending mode of the carbody above 8 Hz'], a: 1, why: 'The kinematic frequency at 300 - 450 km/h lies at several Hz, which is the range of bogie hunting.' },
    { q: 'Increasing primary longitudinal stiffness with the yaw dampers fitted, at the speeds and values in this model:', opts: ['always increases Vc', 'lowers Vc beyond an intermediate value, because the bogie becomes a rigid frame with high effective steering gain', 'has no effect', 'changes only the carbody modes'], a: 1, why: 'Stiffer primary suspension restrains the wheelset yaw but also couples the wheelset to the frame more strongly; beyond an optimum the stability limit falls again. This appears in the sweep above and is the reason bogie parameters are optimised and not simply stiffened.' },
    { q: 'Wear of the wheel profile usually raises the equivalent conicity. The effect on critical speed is to:', opts: ['raise it', 'lower it', 'leave it unchanged', 'make it independent of dampers'], a: 1, why: 'Critical speed falls with conicity. Wheel reprofiling intervals are set partly by the need to restore conicity to an acceptable range.' }
  ]);
  UI.math();
})();
