/* Module 02 - Longitudinal Train Dynamics (UI) */
(function () {
  'use strict';
  const M = window.M02, D = UI.draw, g = 9.80665;
  const COND = [[1, 'Dry rail'], [0.7, 'Damp rail'], [0.45, 'Wet, light contamination'], [0.25, 'Leaf film / heavy contamination']];

  const ctl = UI.controls(document.getElementById('c1'), [
    { group: 'Train and route' },
    { k: 'preset', label: 'Train type', type: 'select', v: 'exp', opts: Object.keys(M.PRESETS).map(k => [k, M.PRESETS[k].name]) },
    { k: 'route', label: 'Route', type: 'select', v: 'plain', opts: Object.keys(M.ROUTES).map(k => [k, M.ROUTES[k].name]) },
    { group: 'Mass and traction' },
    { k: 'M', label: 'Train mass (loaded)', min: 200, max: 6000, step: 50, v: 1250, unit: 't', dec: 0 },
    { k: 'Pkw', label: 'Power at rail', min: 1000, max: 16000, step: 100, v: 5600, unit: 'kW', dec: 0 },
    { k: 'TEs', label: 'Starting tractive effort', min: 100, max: 1000, step: 10, v: 323, unit: 'kN', dec: 0 },
    { k: 'fad', label: 'Adhered weight fraction', min: 0.02, max: 1, step: 0.01, v: 0.098, dec: 3, hint: 'Share of train weight on driven axles.' },
    { k: 'cond', label: 'Rail condition', type: 'select', v: 1, opts: COND },
    { k: 'rho', label: 'Rotating mass factor', min: 1.0, max: 1.12, step: 0.01, v: 1.04, dec: 2 },
    { group: 'Resistance' },
    { k: 'a0', label: 'Rolling resistance a', min: 0.8, max: 3, step: 0.1, v: 1.7, unit: 'N/kN', dec: 1 },
    { k: 'b0', label: 'Speed term b', min: 0, max: 0.03, step: 0.001, v: 0.014, unit: 'N/kN per km/h', dec: 3 },
    { k: 'CdA', label: 'Aerodynamic area CᴅA', min: 2, max: 25, step: 0.5, v: 9, unit: 'm²', dec: 1 },
    { group: 'Braking and energy' },
    { k: 'bs', label: 'Service deceleration', min: 0.2, max: 1.1, step: 0.05, v: 0.6, unit: 'm/s²', dec: 2 },
    { k: 'regen', label: 'Regenerative braking', type: 'check', v: true },
    { k: 'regenShare', label: 'Regenerated share of brake energy', min: 0.1, max: 0.9, step: 0.05, v: 0.6, dec: 2 },
    { group: 'Playback' },
    { k: 'speed', label: 'Time compression', type: 'select', v: 20, opts: [[5, '5x'], [20, '20x'], [60, '60x'], [150, '150x']] }
  ], (k) => { if (k === 'preset') applyPreset(); else if (k === 'route') restart(); else if (k === 'speed') lp.speed = ctl.v.speed; else { static_(); applyToRun(); } });

  const ro = UI.readouts(document.getElementById('r1'), [
    { k: 'v', label: 'Speed', unit: 'km/h' }, { k: 's', label: 'Distance', unit: 'km' }, { k: 't', label: 'Elapsed', unit: 'min' },
    { k: 'regime', label: 'Limiting factor', unit: '' }, { k: 'E', label: 'Net energy', unit: 'kWh' }, { k: 'sp', label: 'Specific energy', unit: 'Wh/t-km' }
  ]);

  const pSpeed = new Plot(document.getElementById('p1'), { title: 'Speed profile', xlabel: 'Distance (km)', ylabel: 'Speed (km/h)', xname: 's (km)', ymin: 0 });
  const pForce = new Plot(document.getElementById('p2'), { title: 'Forces on the train', xlabel: 'Distance (km)', ylabel: 'Force (kN)', xname: 's (km)', noZero: true });
  const pDiag = new Plot(document.getElementById('p3'), { title: 'Traction - resistance diagram', xlabel: 'Speed (km/h)', ylabel: 'Force (kN)', xname: 'v (km/h)', xmin: 0, ymin: 0 });
  const pEn = new Plot(document.getElementById('p4'), { title: 'Cumulative energy', xlabel: 'Time (min)', ylabel: 'Energy (kWh)', xname: 't (min)', noZero: true });
  const cv = document.getElementById('a1');

  let S, hist, route, lp, P;
  function params() {
    const v = ctl.v;
    return { name: M.PRESETS[v.preset].name, M: v.M, Pkw: v.Pkw, TEs: v.TEs, fad: v.fad, rho: v.rho, a0: v.a0, b0: v.b0, CdA: v.CdA, bs: v.bs, vmax: M.PRESETS[v.preset].vmax, cond: v.cond, eta: 0.87, regen: v.regen, regenShare: v.regenShare, dwell: 30 };
  }
  function applyPreset() {
    const p = M.PRESETS[ctl.v.preset];
    ctl.setMany({ M: p.M, Pkw: p.Pkw, TEs: p.TEs, fad: p.fad, rho: p.rho, a0: p.a0, b0: p.b0, CdA: p.CdA, bs: p.bs });
    restart();
  }
  function restart() {
    P = params(); route = M.ROUTES[ctl.v.route]; S = M.createRun(P, route);
    hist = { s: [], v: [], lim: [], al: [], Ft: [], Fr: [], Fb: [], t: [], E: [], lastS: -1e9 };
    static_(); if (lp) { lp.speed = ctl.v.speed; lp.resume(); }
  }
  function applyToRun() { if (!S) return; P = params(); Object.assign(S.P, P); const R = M.buildRoute(route, P.bs, P.vmax); S.R = R; }

  function static_() {
    P = params();
    const R = M.buildRoute(route || M.ROUTES[ctl.v.route], P.bs, P.vmax), vs = ML.linspace(1, P.vmax * 1.2 / 3.6 * 3.6, 120);
    let gmax = 0; for (let i = 0; i < R.n; i++) gmax = Math.max(gmax, R.grad[i]);
    const TE = [], AD = [], R0 = [], R1 = [], R2 = [];
    vs.forEach(vk => { const v = vk / 3.6, te = M.tractiveEffort(v, P); TE.push(te.F / 1000); AD.push(te.Fa / 1000); const r = M.resistance(v, P); R0.push(r / 1000); R1.push((r + M.gradeForce(P, gmax)) / 1000); R2.push((r + M.gradeForce(P, gmax * 2)) / 1000); });
    const bal0 = M.balancingSpeed(P, 0) * 3.6, bal1 = M.balancingSpeed(P, gmax) * 3.6;
    pDiag.vlines = []; pDiag.marks = [];
    if (bal0 > 0) pDiag.marks.push({ x: bal0, y: M.resistance(bal0 / 3.6, P) / 1000, label: 'level: ' + bal0.toFixed(0) + ' km/h', color: '#00724D' });
    if (bal1 > 0 && gmax > 0) pDiag.marks.push({ x: bal1, y: (M.resistance(bal1 / 3.6, P) + M.gradeForce(P, gmax)) / 1000, label: gmax + ' ‰: ' + bal1.toFixed(0) + ' km/h', color: '#B91C1C' });
    pDiag.set([{ name: 'Tractive effort', x: vs, y: TE, color: '#003FA5', width: 2.4 }, { name: 'Adhesion limit', x: vs, y: AD, color: '#9FB6D4', dash: [5, 3] }, { name: 'Resistance, level', x: vs, y: R0, color: '#6B849E' }, { name: 'Resistance, ' + gmax + ' ‰', x: vs, y: R1, color: '#D97706' }, { name: '2x ruling grade', x: vs, y: R2, color: '#B91C1C', dash: [3, 3] }]);
    // static speed profile reference
    const sk = [], lim = [], al = []; for (let i = 0; i < R.n; i += 2) { sk.push(i * R.ds / 1000); lim.push(R.lim[i] * 3.6); al.push(R.al[i] * 3.6); }
    hist && (hist.ref = { sk, lim, al });
  }

  function sample() {
    if (S.s - hist.lastS < 25 && !S.done) return; hist.lastS = S.s;
    const R = S.R, i = Math.min(R.n - 1, Math.floor(S.s / R.ds));
    hist.s.push(S.s / 1000); hist.v.push(S.v * 3.6); hist.Ft.push(S.Ft / 1000); hist.Fr.push(S.Fres / 1000); hist.Fb.push(S.Fb / 1000); hist.t.push(S.t / 60); hist.E.push(S.Eel - S.Ereg);
  }
  function step(dt) {
    if (S.done) return; M.step(S, dt); sample();
  }
  function draw() {
    const R = S.R, ref = hist.ref;
    const tm = S.t / 60, en = S.Eel - S.Ereg, km = S.s / 1000;
    ro.set('v', (S.v * 3.6).toFixed(0)); ro.set('s', km.toFixed(2)); ro.set('t', tm.toFixed(1));
    ro.set('regime', S.dwell > 0 ? 'dwell' : S.regime, S.regime === 'adhesion' ? 'warn' : ''); ro.set('E', en.toFixed(0));
    ro.set('sp', km > 0.2 ? (en * 1000 / (P.M * km)).toFixed(1) : '-');
    pSpeed.series = []; pSpeed.set([{ name: 'speed limit', x: ref.sk, y: ref.lim, color: '#B91C1C', dash: [4, 3], width: 1.4 }, { name: 'braking-curve limit', x: ref.sk, y: ref.al, color: '#9FB6D4', width: 1.2 }, { name: 'train', x: hist.s, y: hist.v, color: '#003FA5', width: 2.2 }]);
    pForce.set([{ name: 'tractive', x: hist.s, y: hist.Ft, color: '#003FA5', width: 1.8 }, { name: 'brake', x: hist.s, y: hist.Fb.map(x => -x), color: '#B91C1C', width: 1.4 }, { name: 'resistance + grade', x: hist.s, y: hist.Fr, color: '#D97706', width: 1.4 }]);
    pEn.set([{ name: 'net energy from supply', x: hist.t, y: hist.E, color: '#00724D', width: 2 }]);
    // profile animation
    const { ctx, w, h } = UI.fit(cv), padL = 46, padR = 14, top = 26, bot = 26, pw = w - padL - padR;
    let hmin = 1e9, hmax = -1e9; for (let i = 0; i < R.n; i++) { hmin = Math.min(hmin, R.h[i]); hmax = Math.max(hmax, R.h[i]); } const hr = Math.max(10, hmax - hmin);
    const X = s => padL + s / R.L * pw, Y = hh => h - bot - (hh - hmin) / hr * (h - top - bot - 14) - 4;
    ctx.fillStyle = '#EEF3FB'; ctx.beginPath(); ctx.moveTo(X(0), h - bot); for (let i = 0; i < R.n; i += 3) ctx.lineTo(X(i * R.ds), Y(R.h[i])); ctx.lineTo(X(R.L), h - bot); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#003FA5'; ctx.lineWidth = 1.6; ctx.beginPath(); for (let i = 0; i < R.n; i += 3) { const x = X(i * R.ds), y = Y(R.h[i]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
    R.stops.forEach(s => { ctx.strokeStyle = '#6B849E'; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(X(s), top - 6); ctx.lineTo(X(s), h - bot); ctx.stroke(); ctx.setLineDash([]); D.label(ctx, 'stop', X(s), top - 9, D.GREY, 'center', 9.5); });
    const idx = Math.min(R.n - 1, Math.floor(S.s / R.ds)), tx = X(S.s), ty = Y(R.h[idx]);
    ctx.fillStyle = '#B91C1C'; ctx.fillRect(tx - 7, ty - 9, 14, 8); ctx.fillStyle = '#0B1A2E'; ctx.beginPath(); ctx.arc(tx - 4, ty, 2, 0, 6.3); ctx.arc(tx + 4, ty, 2, 0, 6.3); ctx.fill();
    D.label(ctx, 'Elevation profile (' + hr.toFixed(0) + ' m range)', padL, 14, '#0B1A2E', 'left', 11); D.label(ctx, 'gradient ' + R.grad[idx] + ' ‰' + (R.Rc[idx] ? ', curve R = ' + R.Rc[idx] + ' m' : ''), w - padR, 14, D.GREY, 'right', 10.5);
    D.label(ctx, '0', padL, h - 9, D.GREY, 'center', 9.5); D.label(ctx, (R.L / 1000).toFixed(0) + ' km', w - padR, h - 9, D.GREY, 'right', 9.5);
    if (S.done) D.label(ctx, 'Run complete: ' + (S.t / 60).toFixed(1) + ' min, ' + (S.Eel - S.Ereg).toFixed(0) + ' kWh', w / 2, h - 9, D.GREEN, 'center', 11);
  }
  UI.buttons(document.getElementById('b1'), [{ label: 'Restart run', cls: 'pri', onclick: restart }, { label: 'Pause / Resume', onclick: () => { lp.running ? lp.pause() : lp.resume(); } }]);
  lp = UI.loop(step, draw, 0.2, 800);
  applyPreset();

  UI.quiz(document.getElementById('quiz1'), [
    { q: 'A 1250 t train with total resistance of 45 kN on the level climbs a 1 in 100 (10 permille) gradient. The gradient force is approximately:', opts: ['12 kN', '45 kN', '123 kN', '1225 kN'], a: 2, why: 'F = m g G / 1000 = 1250 000 x 9.81 x 10 / 1000 = 122.6 kN, nearly three times the level running resistance.' },
    { q: 'Above the speed at which the power limit is reached, tractive effort varies with speed as:', opts: ['constant', 'proportional to v', 'inversely proportional to v', 'proportional to v squared'], a: 2, why: 'At constant power P, F = P / v.' },
    { q: 'On a wet rail the adhesion coefficient falls. For a locomotive-hauled train this primarily limits:', opts: ['maximum speed on the level', 'starting tractive effort and gradient capability', 'aerodynamic drag', 'braking distance only'], a: 1, why: 'Usable tractive effort is bounded by mu x (adhered weight) at low speed, where the power limit is not yet active.' },
    { q: 'Regenerative braking reduces net energy consumption most on routes with:', opts: ['long level sections at constant speed', 'frequent stops and long descents', 'high aerodynamic drag', 'low gradients and no stops'], a: 1, why: 'Regeneration recovers kinetic and potential energy that would otherwise be dissipated, so it is most valuable where there is much braking.' }
  ]);
  UI.math();
})();
