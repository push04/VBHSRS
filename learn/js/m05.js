/* Module 05 - Wheelset Hunting (UI) */
(function () {
  'use strict';
  const M = window.M05, D = UI.draw;

  /* ---------- Simulation 5.1: linear stability ---------- */
  const c1 = UI.controls(document.getElementById('c1'), [
    { group: 'Wheelset' },
    { k: 'lam', label: 'Conicity λ', min: 0.03, max: 0.45, step: 0.01, v: 0.15, dec: 2 },
    { k: 'f', label: 'Creep coefficient f₁₁ = f₂₂', min: 2, max: 14, step: 0.5, v: 8, unit: 'MN', dec: 1 },
    { k: 'm', label: 'Wheelset mass', min: 1000, max: 2500, step: 50, v: 1700, unit: 'kg', dec: 0 },
    { group: 'Restraint from frame' },
    { k: 'ky', label: 'Lateral stiffness kʏ', min: 0.2, max: 12, step: 0.2, v: 2, unit: 'MN/m', dec: 1 },
    { k: 'kp', label: 'Yaw stiffness kψ', min: 0.5, max: 30, step: 0.5, v: 5, unit: 'MNm/rad', dec: 1 },
    { group: 'Display' },
    { k: 'vmax', label: 'Speed range', min: 100, max: 700, step: 10, v: 450, unit: 'km/h', dec: 0 }
  ], () => draw1());
  const r1 = UI.readouts(document.getElementById('r1'), [
    { k: 'vc', label: 'Critical speed', unit: 'km/h' }, { k: 'fc', label: 'Hunting frequency at Vc', unit: 'Hz' },
    { k: 'lk', label: 'Kinematic frequency at Vc', unit: 'Hz' }, { k: 'st', label: 'Stability margin', unit: '' }
  ]);
  const a1 = new Plot(document.getElementById('p1'), { title: 'Largest real part of eigenvalues', xlabel: 'Speed (km/h)', ylabel: 'Re(λ) (1/s)', xname: 'V (km/h)', noZero: true });
  const a2 = new Plot(document.getElementById('p2'), { title: 'Frequency and damping of the least-damped mode', xlabel: 'Speed (km/h)', ylabel: 'Damping ratio ζ', xname: 'V (km/h)', xmin: 0, ymin: -0.1 });
  const a3 = new Plot(document.getElementById('p3'), { title: 'Critical speed vs conicity', xlabel: 'Conicity λ', ylabel: 'Critical speed (km/h)', xname: 'λ', ymin: 0 });
  const a4 = new Plot(document.getElementById('p4'), { title: 'Critical speed vs yaw stiffness', xlabel: 'Yaw stiffness kψ (MNm/rad)', ylabel: 'Critical speed (km/h)', xname: 'kψ', ymin: 0 });
  function P1(o) { const v = c1.v, p = M.defaults(); p.lam = v.lam; p.f11 = p.f22 = v.f * 1e6; p.m = v.m; p.ky = v.ky * 1e6; p.kpsi = v.kp * 1e6; return Object.assign(p, o || {}); }
  function draw1() {
    const p = P1(), vm = c1.v.vmax, Vs = ML.linspace(10, vm / 3.6, 70);
    const L = M.locus(p, Vs), mx = [], zeta = [], fr = [];
    L.forEach(l => { let best = null; l.ev.forEach(e => { if (!best || e.re > best.re) best = e; }); mx.push(best.re); const wn = Math.hypot(best.re, best.im); zeta.push(wn > 1e-9 ? -best.re / wn : 1); fr.push(Math.abs(best.im) / (2 * Math.PI)); });
    a1.set([{ name: 'max Re(λ)', x: Vs.map(v => v * 3.6), y: mx, color: '#003FA5', width: 2.2 }]); a1.hlines = [{ y: 0, color: '#B91C1C', dash: [4, 3] }];
    const vc = M.critical(p, 400);
    a2.set([{ name: 'damping ratio', x: Vs.map(v => v * 3.6), y: zeta, color: '#003FA5', width: 2.2 }, { name: 'frequency (Hz) / 10', x: Vs.map(v => v * 3.6), y: fr.map(f => f / 10), color: '#D97706', width: 1.6 }]);
    a2.vlines = vc ? [{ x: vc * 3.6, color: '#B91C1C', label: 'Vc' }] : [];
    const ls = ML.linspace(0.03, 0.45, 18); a3.set([{ name: 'Vc', x: ls, y: ls.map(l => (M.critical(P1({ lam: l }), 250) || 250) * 3.6), color: '#003FA5', width: 2.2 }]); a3.vlines = [{ x: p.lam, color: '#6B849E', label: 'selected' }];
    a3.hlines = [{ y: 250 * 3.6, color: '#9FB6D4', label: 'scan limit' }];
    const ks = ML.linspace(0.5, 30, 18); a4.set([{ name: 'Vc', x: ks, y: ks.map(k => (M.critical(P1({ kpsi: k * 1e6 }), 250) || 250) * 3.6), color: '#003FA5', width: 2.2 }]); a4.vlines = [{ x: c1.v.kp, color: '#6B849E', label: 'selected' }];
    a4.hlines = [{ y: 250 * 3.6, color: '#9FB6D4', label: 'scan limit' }];
    if (vc) {
      const ev = M.eig(p, vc).filter(e => e.im > 0).sort((a, b) => b.re - a.re)[0], fc = ev ? ev.im / (2 * Math.PI) : 0, Lk = 2 * Math.PI * Math.sqrt(p.b0 * p.r0 / p.lam);
      r1.set('vc', (vc * 3.6).toFixed(0)); r1.set('fc', fc.toFixed(2)); r1.set('lk', (vc / Lk).toFixed(2)); r1.set('st', 'unstable above Vc', 'warn');
    } else { r1.set('vc', '> ' + (400 * 3.6 / 3.6).toFixed(0)); r1.set('fc', '-'); r1.set('lk', '-'); r1.set('st', 'stable in range'); }
  }
  draw1();

  /* ---------- Simulation 5.2: nonlinear time response ---------- */
  const c2 = UI.controls(document.getElementById('c2'), [
    { group: 'Operating point' },
    { k: 'V', label: 'Speed', min: 150, max: 400, step: 5, v: 300, unit: 'km/h', dec: 0 },
    { k: 'y0', label: 'Initial offset', min: 0.1, max: 6, step: 0.1, v: 5, unit: 'mm', dec: 1, hint: 'A small disturbance and a large one can lead to different outcomes.' },
    { group: 'Profile' },
    { k: 'nl', label: 'Profile non-linearity', min: -0.3, max: 1, step: 0.05, v: 0.5, dec: 2, hint: 'Positive: conicity rises with amplitude. This gives hunting below the linear critical speed.' },
    { k: 'lam', label: 'Conicity λ (small amplitude)', min: 0.03, max: 0.45, step: 0.01, v: 0.15, dec: 2 },
    { k: 'mu', label: 'Friction coefficient', min: 0.1, max: 0.6, step: 0.05, v: 0.3, dec: 2 },
    { group: 'Playback' },
    { k: 'ps', label: 'Time compression', type: 'select', v: 0.25, opts: [[0.05, '0.05x'], [0.1, '0.1x'], [0.25, '0.25x'], [1, '1x']] }
  ], (k) => { if (k === 'ps') lp.speed = c2.v.ps; else rerun(); });
  const r2 = UI.readouts(document.getElementById('r2'), [
    { k: 'vc', label: 'Linear critical speed', unit: 'km/h' }, { k: 'amp', label: 'Final amplitude', unit: 'mm' },
    { k: 'res', label: 'Outcome', unit: '' }, { k: 'f', label: 'Hunting frequency', unit: 'Hz' }
  ]);
  const cv = document.getElementById('a2');
  const b1 = new Plot(document.getElementById('p5'), { title: 'Lateral displacement', xlabel: 'Time (s)', ylabel: 'y (mm)', xname: 't (s)', xmin: 0 });
  const b2 = new Plot(document.getElementById('p6'), { title: 'Phase plane (y, yaw)', xlabel: 'y (mm)', ylabel: 'ψ (mrad)', xname: 'y (mm)' });
  const b3 = new Plot(document.getElementById('p7'), { title: 'Amplitude reached vs speed', xlabel: 'Speed (km/h)', ylabel: 'Final amplitude (mm)', xname: 'V (km/h)', ymin: 0 });
  let res = null, bif = null, lp, T = 0, bifTimer = null;
  function P2() { const v = c2.v, p = M.defaults(); p.lam = v.lam; p.nl = v.nl; p.mu = v.mu; return p; }
  function rerun() {
    const p = P2(), V = c2.v.V / 3.6, vc = M.critical(p, 250);
    res = M.simulate(p, V, c2.v.y0 / 1e3, 8, 0.0005); T = 0;
    const amp = res.amp * 1e3; let zc = 0, tz = []; for (let i = 1; i < res.y.length; i++) if (res.y[i - 1] < 0 && res.y[i] >= 0) tz.push(res.t[i]);
    const fh = tz.length > 3 ? (tz.length - 1) / (tz[tz.length - 1] - tz[0]) : 0;
    r2.set('vc', vc ? (vc * 3.6).toFixed(0) : '> 900'); r2.set('amp', amp.toFixed(2)); r2.set('f', amp > 0.05 ? fh.toFixed(2) : '-');
    r2.set('res', amp < 0.05 ? 'decays' : (amp >= p.delta * 1e3 - 0.01 ? 'hunting, flange contact' : 'limit cycle'), amp > 0.05 ? 'warn' : '');
    b1.set([{ name: 'y', x: res.t, y: res.y.map(a => a * 1e3), color: '#003FA5', width: 1.8 }]); b1.hlines = [{ y: p.delta * 1e3, color: '#B91C1C', dash: [4, 3] }, { y: -p.delta * 1e3, color: '#B91C1C', dash: [4, 3] }];
    b2.set([{ name: 'trajectory', x: res.y.map(a => a * 1e3), y: res.psi.map(a => a * 1e3), color: '#00724D', width: 1.4 }]);
    clearTimeout(bifTimer); bifTimer = setTimeout(computeBif, 150);
  }
  function computeBif() {
    const p = P2(), Vs = ML.linspace(200, 400, 25).map(v => v / 3.6); bif = M.bifurcation(p, Vs, 6);
    b3.set([{ name: 'from small disturbance (0.3 mm)', x: bif.map(b => b.V * 3.6), y: bif.map(b => b.small * 1e3), color: '#003FA5', width: 2 }, { name: 'from large disturbance (5.5 mm)', x: bif.map(b => b.V * 3.6), y: bif.map(b => b.large * 1e3), color: '#B91C1C', width: 2 }]);
    const vc = M.critical(p, 250); b3.vlines = vc ? [{ x: vc * 3.6, color: '#6B849E', label: 'linear Vc' }] : [];
    b3.marks = [{ x: c2.v.V, y: res ? res.amp * 1e3 : 0, color: '#D97706', label: 'run' }];
  }
  function draw() {
    if (!res) return; const p = P2(), V = c2.v.V / 3.6, { ctx, w, h } = UI.fit(cv), cy = h / 2, view = 40;
    T = (T + 0.016 * (lp.speed || 1) * 1) % 8; const i = Math.min(res.y.length - 1, Math.floor(T / 8 * (res.y.length - 1)));
    const mpp = view / w, s = V * T * 1.0;
    ctx.fillStyle = '#EEF3FB'; ctx.fillRect(0, cy - 46, w, 92);
    ctx.strokeStyle = '#B9C7DA'; ctx.lineWidth = 3; const sp = 0.6 / mpp, off = (s / mpp) % sp; for (let x = -off; x < w + sp; x += sp) { ctx.beginPath(); ctx.moveTo(x, cy - 40); ctx.lineTo(x, cy + 40); ctx.stroke(); }
    ctx.strokeStyle = '#003FA5'; ctx.lineWidth = 3; [-1, 1].forEach(q => { ctx.beginPath(); ctx.moveTo(0, cy + q * 32); ctx.lineTo(w, cy + q * 32); ctx.stroke(); });
    const ex = 2.4;         // px per mm
    const y = res.y[i] * 1e3 * ex, psi = res.psi[i] * 25;
    ctx.save(); ctx.translate(w * 0.5, cy + y); ctx.rotate(-psi); ctx.strokeStyle = '#0B1A2E'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, -32); ctx.lineTo(0, 32); ctx.stroke(); ctx.fillStyle = '#B91C1C'; ctx.fillRect(-9, -38, 18, 9); ctx.fillRect(-9, 29, 18, 9); ctx.restore();
    // trail
    ctx.strokeStyle = 'rgba(0,63,165,.55)'; ctx.lineWidth = 1.4; ctx.beginPath(); for (let k = 0; k <= i; k += 3) { const x = w * 0.5 - (res.t[i] - res.t[k]) * V / mpp; if (x < 0) continue; const yy = cy + res.y[k] * 1e3 * ex; k ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); } ctx.stroke();
    D.label(ctx, 'Plan view relative to track. Lateral motion exaggerated; wheelset travels left to right at ' + c2.v.V + ' km/h.', 12, 15, '#0B1A2E', 'left', 11);
    D.label(ctx, 't = ' + res.t[i].toFixed(2) + ' s, y = ' + (res.y[i] * 1e3).toFixed(1) + ' mm', w - 12, 15, '#4A5F78', 'right', 10.5);
  }
  UI.buttons(document.getElementById('b2'), [{ label: 'Rerun', cls: 'pri', onclick: rerun }]);
  lp = UI.loop(() => {}, draw, 0.016, 1);
  lp.speed = 0.25; rerun();

  UI.quiz(document.getElementById('quiz1'), [
    { q: 'Above the linear critical speed an unrestrained-by-damping wheelset:', opts: ['settles to rest', 'shows growing lateral oscillation until limited by the flange or non-linear creep', 'has constant wavelength and decreasing amplitude', 'loses all conicity'], a: 1, why: 'Positive real part of an eigenvalue means growth; saturation of the creep force or flange contact limits the final amplitude.' },
    { q: 'Increasing the conicity of the wheel profile generally:', opts: ['raises the critical speed', 'lowers the critical speed', 'has no effect', 'only changes the hunting frequency'], a: 1, why: 'A larger conicity increases the steering gain and the energy fed from the forward motion into the lateral oscillation, lowering Vc.' },
    { q: 'A wheel profile whose equivalent conicity increases with oscillation amplitude can show:', opts: ['no hunting at any speed', 'sustained hunting after a large disturbance at a speed below the linear critical speed', 'faster decay of small disturbances', 'a higher critical speed'], a: 1, why: 'The linear analysis only holds for small motions. If the effective conicity at larger amplitude exceeds that at small amplitude, a limit cycle can exist below Vc and is reached only from a large enough disturbance (subcritical bifurcation).' },
    { q: 'Stiffer yaw restraint between wheelset and bogie frame is used mainly to:', opts: ['increase the stability limit speed', 'reduce curve resistance', 'improve vertical ride', 'lower wheel wear on curves'], a: 0, why: 'Yaw restraint raises the critical speed but increases the stiffness opposing steering on curves; this is the central design compromise for bogies.' }
  ]);
  UI.math();
})();
