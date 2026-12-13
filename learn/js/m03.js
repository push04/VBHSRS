/* Module 03 - Wheel-Rail Adhesion (UI) */
(function () {
  'use strict';
  const M = window.M03, D = UI.draw, FR = M.FRICTION, COL = { dry: '#003FA5', wet: '#D97706', leaf: '#B91C1C' };

  /* ---------- Simulation 3.1: creep curves ---------- */
  const c1 = UI.controls(document.getElementById('c1'), [
    { group: 'Contact' },
    { k: 'Q', label: 'Wheel load', min: 30, max: 125, step: 1, v: 80, unit: 'kN', dec: 0, hint: 'Per wheel; axle load is twice this value.' },
    { k: 'C', label: 'Kalker reduction factor', min: 0.4, max: 1.0, step: 0.05, v: 1.0, dec: 2, hint: 'Scales the linear creep coefficient to allow for surface condition and profile.' },
    { k: 'V', label: 'Vehicle speed', min: 5, max: 90, step: 1, v: 20, unit: 'm/s', dec: 0 },
    { group: 'Friction state' },
    { k: 'mu0', label: 'Friction at zero slip, dry', min: 0.3, max: 0.7, step: 0.01, v: FR.dry.mu0, dec: 2 },
    { k: 'B', label: 'Slip-velocity decay, dry', min: 0.1, max: 1.2, step: 0.05, v: FR.dry.B, unit: 's/m', dec: 2, hint: 'Larger values give a stronger fall of friction with slip velocity.' },
    { k: 'show', label: 'Overlay all three conditions', type: 'check', v: true }
  ], () => draw1());
  const r1 = UI.readouts(document.getElementById('r1'), [
    { k: 'pk', label: 'Peak F/Q, selected', unit: '' }, { k: 'ps', label: 'Creepage at peak', unit: '%' },
    { k: 'ks', label: 'Initial slope', unit: 'MN/unit' }, { k: 'pw', label: 'Peak traction force, axle', unit: 'kN' },
    { k: 'ratio', label: 'Wet / dry peak', unit: '' }, { k: 'ratio2', label: 'Leaf / dry peak', unit: '' }
  ]);
  const pC = new Plot(document.getElementById('p1'), { title: 'Creep curve: traction coefficient vs creepage', xlabel: 'Creepage (%)', ylabel: 'F / Q', xname: 'creepage (%)', xmin: 0, ymin: 0 });
  const pV = new Plot(document.getElementById('p2'), { title: 'Peak adhesion vs speed', xlabel: 'Speed (km/h)', ylabel: 'Peak F / Q', xname: 'v (km/h)', xmin: 0, ymin: 0 });
  const pS = new Plot(document.getElementById('p3'), { title: 'Force on one axle vs slip velocity', xlabel: 'Slip velocity (m/s)', ylabel: 'Axle force (kN)', xname: 'w (m/s)', xmin: 0, ymin: 0 });
  const pL = new Plot(document.getElementById('p4'), { title: 'Peak adhesion vs wheel load', xlabel: 'Wheel load (kN)', ylabel: 'Peak F / Q', xname: 'Q (kN)', ymin: 0 });
  function fric1() {
    const v = c1.v, dry = Object.assign({}, FR.dry, { mu0: v.mu0, B: v.B });
    // keep wet and leaf in constant proportion to the dry setting
    const kk = v.mu0 / FR.dry.mu0;
    return { dry, wet: Object.assign({}, FR.wet, { mu0: FR.wet.mu0 * kk }), leaf: Object.assign({}, FR.leaf, { mu0: FR.leaf.mu0 * kk }) };
  }
  function draw1() {
    const v = c1.v, fr = fric1(), ct = M.contact(v.Q * 1e3, v.C), keys = ['dry', 'wet', 'leaf'], sel = v.show ? keys : ['dry'];
    const sm = 0.12, cv = {}, pk = {};
    keys.forEach(k => { cv[k] = M.curve(ct, fr[k], v.V, sm, 260); pk[k] = M.peak(cv[k]); });
    pC.set(sel.map(k => ({ name: FR[k].name, x: cv[k].s.map(x => x * 100), y: cv[k].f, color: COL[k], width: 2.2 })));
    pC.marks = sel.map(k => ({ x: pk[k].s * 100, y: pk[k].mu, label: pk[k].mu.toFixed(3), color: COL[k] }));
    // peak vs speed
    const vs = ML.linspace(5, 100, 40), series = sel.map(k => ({ name: FR[k].name, x: vs.map(a => a * 3.6), y: vs.map(a => M.peak(M.curve(ct, fr[k], a, 0.2, 120)).mu), color: COL[k], width: 2 }));
    pV.set(series); pV.vlines = [{ x: v.V * 3.6, color: '#6B849E', label: 'selected' }];
    // force vs slip velocity at selected speed
    const ws = ML.linspace(0, 6, 160);
    pS.set(sel.map(k => ({ name: FR[k].name, x: ws, y: ws.map(w => 2 * M.wheelForce(w / v.V, v.V, ct, fr[k]) / 1e3), color: COL[k], width: 2 })));
    // peak vs load
    const qs = ML.linspace(30, 125, 24);
    pL.set(sel.map(k => ({ name: FR[k].name, x: qs, y: qs.map(q => M.peak(M.curve(M.contact(q * 1e3, v.C), fr[k], v.V, 0.15, 120)).mu), color: COL[k], width: 2 })));
    pL.vlines = [{ x: v.Q, color: '#6B849E', label: 'selected' }];
    // readouts
    const dsl = cv.dry.f[1] / cv.dry.s[1] * ct.Q / 1e6;
    r1.set('pk', pk.dry.mu.toFixed(3)); r1.set('ps', (pk.dry.s * 100).toFixed(2)); r1.set('ks', dsl.toFixed(1));
    r1.set('pw', (2 * pk.dry.mu * ct.Q / 1e3).toFixed(0)); r1.set('ratio', (pk.wet.mu / pk.dry.mu).toFixed(2)); r1.set('ratio2', (pk.leaf.mu / pk.dry.mu).toFixed(2));
  }
  draw1();

  /* ---------- Simulation 3.2: wheel slip control ---------- */
  const c2 = UI.controls(document.getElementById('c2'), [
    { group: 'Demand and rail' },
    { k: 'F', label: 'Demanded tractive force (axle)', min: 20, max: 80, step: 1, v: 50, unit: 'kN', dec: 0, hint: 'Held constant. Compare with the force the contact can transmit on each surface.' },
    { k: 'low', label: 'Low-adhesion patch', type: 'select', v: 'wet', opts: [['wet', 'Wet rail'], ['leaf', 'Leaf film']] },
    { k: 'tOn', label: 'Patch begins at', min: 1, max: 8, step: 0.5, v: 3, unit: 's', dec: 1 },
    { k: 'dur', label: 'Patch duration', min: 1, max: 8, step: 0.5, v: 4, unit: 's', dec: 1 },
    { group: 'Slip limiter' },
    { k: 'wref', label: 'Permitted slip velocity', min: 0.3, max: 3, step: 0.1, v: 1.2, unit: 'm/s', dec: 1 },
    { k: 'kd', label: 'Torque reduction gain', min: 1, max: 15, step: 0.5, v: 6, dec: 1 },
    { k: 'ku', label: 'Torque recovery rate', min: 0.05, max: 1, step: 0.05, v: 0.35, unit: '1/s', dec: 2 },
    { group: 'Playback' },
    { k: 'speed', label: 'Time compression', type: 'select', v: 1, opts: [[0.25, '0.25x'], [0.5, '0.5x'], [1, '1x'], [3, '3x']] }
  ], (k) => { if (k === 'speed') lp.speed = c2.v.speed; else restart(); });
  const r2 = UI.readouts(document.getElementById('r2'), [
    { k: 't', label: 'Time', unit: 's' }, { k: 'wA', label: 'Slip velocity, no limiter', unit: 'm/s' }, { k: 'wB', label: 'Slip velocity, limiter', unit: 'm/s' },
    { k: 'FB', label: 'Force, limiter', unit: 'kN' }, { k: 'uB', label: 'Torque level', unit: '%' }, { k: 'st', label: 'Status', unit: '' }
  ]);
  const cv2 = document.getElementById('a2');
  const q1 = new Plot(document.getElementById('p5'), { title: 'Slip velocity', xlabel: 'Time (s)', ylabel: 'Slip velocity (m/s)', xname: 't (s)', xmin: 0, ymin: 0, ymax: 8 });
  const q2 = new Plot(document.getElementById('p6'), { title: 'Wheelset speed minus train speed, no limiter', xlabel: 'Time (s)', ylabel: 'Speed (m/s)', xname: 't (s)', xmin: 0, noZero: true });
  const q3 = new Plot(document.getElementById('p7'), { title: 'Tractive force against force available', xlabel: 'Time (s)', ylabel: 'Axle force (kN)', xname: 't (s)', xmin: 0, ymin: 0 });
  const q4 = new Plot(document.getElementById('p8'), { title: 'Torque limiter level', xlabel: 'Time (s)', ylabel: 'Torque level (%)', xname: 't (s)', xmin: 0, ymin: 0, ymax: 105 });
  let P, A, B, H, lp, ang = [0, 0], ofs = [0, 0];
  function restart() {
    P = M.defaults(); const v = c2.v;
    P.Fdem = v.F * 1e3; P.low = FR[v.low]; P.tOn = v.tOn; P.dur = v.dur; P.wref = v.wref; P.kd = v.kd; P.ku = v.ku;
    A = M.create(P); B = M.create(P); ang = [0, 0]; ofs = [0, 0];
    H = { t: [], wA: [], wB: [], vA: [], vwA: [], FA: [], FB: [], avA: [], avB: [], uB: [], last: -1 };
    if (lp) lp.resume();
  }
  function sample() {
    if (B.t - H.last < 0.05) return; H.last = B.t;
    H.t.push(B.t); H.wA.push(A.w); H.wB.push(B.w); H.vA.push(A.v); H.vwA.push(A.om * P.r);
    H.FA.push(A.F / 1e3); H.FB.push(B.F / 1e3); H.avA.push(2 * A.muAvail * P.Q / 1e3); H.avB.push(2 * B.muAvail * P.Q / 1e3); H.uB.push(B.u * 100);
  }
  function step(dt) {
    if (!A.trip) M.step(A, P, false, dt); else A.t += dt;
    M.step(B, P, true, dt);
    ang[0] += A.om * dt; ang[1] += B.om * dt; ofs[0] += A.v * dt; ofs[1] += B.v * dt;
    // hold A frozen at trip so charts keep their last sample
    sample();
    if (B.t > 14) lp.pause();
  }
  function wheel(ctx, x, y, r, a, col) {
    ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.stroke();
    ctx.lineWidth = 1.2; for (let i = 0; i < 6; i++) { const t = a + i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + r * Math.cos(t), y + r * Math.sin(t)); ctx.stroke(); }
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + r * 0.82 * Math.cos(a), y + r * 0.82 * Math.sin(a), 3.2, 0, 6.2832); ctx.fill();
  }
  function row(ctx, w, y0, hh, S, i, label, col) {
    const r = 24, cy = y0 + hh / 2 - 6, gy = cy + r + 1, inPatch = M.muState(S.t, P) === P.low;
    ctx.fillStyle = inPatch ? '#FDF3E3' : '#EEF3FB'; ctx.fillRect(0, gy, w, 10);
    ctx.strokeStyle = '#6B849E'; ctx.lineWidth = 1;
    const sp = 40, o = (-(ofs[i] * 10) % sp + sp) % sp; for (let x = -sp + o; x < w; x += sp) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x, gy + 10); ctx.stroke(); }
    ctx.strokeStyle = '#003FA5'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    const x = w * 0.5; wheel(ctx, x, cy, r, ang[i], col);
    D.label(ctx, label, 12, y0 + 14, '#0B1A2E', 'left', 11);
    const slipping = S.trip || Math.abs(S.w) > 2;
    D.label(ctx, S.trip ? 'wheelset overspeed - trip' : 'slip velocity ' + S.w.toFixed(2) + ' m/s', w - 12, y0 + 14, slipping ? '#B91C1C' : '#4A5F78', 'right', 10.5);
    D.label(ctx, inPatch ? 'low-adhesion patch: ' + P.low.name.toLowerCase() : 'dry rail', w - 12, y0 + hh - 6, inPatch ? '#B45309' : '#4A5F78', 'right', 10.5);
    D.label(ctx, 'rim speed ' + (S.om * P.r).toFixed(2) + ' | train ' + S.v.toFixed(2) + ' m/s', 12, y0 + hh - 6, '#4A5F78', 'left', 10.5);
  }
  function draw() {
    const { ctx, w, h } = UI.fit(cv2), hh = h / 2;
    row(ctx, w, 0, hh, A, 0, 'A  Without slip limiter', '#B91C1C'); ctx.strokeStyle = '#D5DEEA'; ctx.beginPath(); ctx.moveTo(0, hh); ctx.lineTo(w, hh); ctx.stroke();
    row(ctx, w, hh, hh, B, 1, 'B  With slip limiter', '#00724D');
    r2.set('t', B.t.toFixed(1)); r2.set('wA', A.w.toFixed(2), A.trip ? 'warn' : ''); r2.set('wB', B.w.toFixed(2)); r2.set('FB', (B.F / 1e3).toFixed(1)); r2.set('uB', (B.u * 100).toFixed(0));
    r2.set('st', A.trip ? 'A tripped' : (B.t > 14 ? 'complete' : 'running'));
    q1.set([{ name: 'A, no limiter', x: H.t, y: H.wA, color: '#B91C1C', width: 2 }, { name: 'B, with limiter', x: H.t, y: H.wB, color: '#00724D', width: 2 }]);
    q1.hlines = [{ y: P.wref, color: '#6B849E', label: 'permitted ' + P.wref + ' m/s' }]; q1.vlines = [{ x: P.tOn, color: '#D97706', dash: [3, 3] }, { x: P.tOn + P.dur, color: '#D97706', dash: [3, 3] }];
    q2.set([{ name: 'wheel rim speed', x: H.t, y: H.vwA, color: '#B91C1C', width: 2 }, { name: 'train speed', x: H.t, y: H.vA, color: '#003FA5', width: 2 }]);
    q2.vlines = q1.vlines;
    q3.set([{ name: 'demanded', x: H.t, y: H.t.map(() => P.Fdem / 1e3), color: '#6B849E', dash: [5, 3], width: 1.4 }, { name: 'available (peak of curve)', x: H.t, y: H.avB, color: '#D97706', width: 1.6 }, { name: 'transmitted, A', x: H.t, y: H.FA, color: '#B91C1C', width: 1.6 }, { name: 'transmitted, B', x: H.t, y: H.FB, color: '#00724D', width: 2.2 }]);
    q3.vlines = q1.vlines;
    q4.set([{ name: 'torque level, B', x: H.t, y: H.uB, color: '#00724D', width: 2 }]); q4.vlines = q1.vlines;
  }
  UI.buttons(document.getElementById('b2'), [{ label: 'Restart', cls: 'pri', onclick: restart }, { label: 'Pause / Resume', onclick: () => { lp.running ? lp.pause() : lp.resume(); } }]);
  lp = UI.loop(step, draw, 0.01, 60);
  restart();

  UI.quiz(document.getElementById('quiz1'), [
    { q: 'On a creep curve, the force reaches a maximum at a creepage of a few per cent. Beyond that point, if the wheel is torque-controlled, the wheel:', opts: ['continues to transmit more force', 'accelerates relative to the train because the force falls while torque remains', 'stops slipping', 'is unaffected'], a: 1, why: 'Past the peak the transmitted force decreases with slip, so the same torque produces net acceleration of the wheel; slip grows without bound unless torque is reduced.' },
    { q: 'Compared with dry rail, a leaf film mainly changes the creep curve by:', opts: ['raising the initial slope', 'lowering the peak and moving it to a similar creepage', 'removing the peak', 'increasing the saturation force'], a: 1, why: 'Contamination lowers the available friction, so the saturation level and peak fall while the linear region is only mildly affected.' },
    { q: 'The empirical adhesion coefficient falls with speed because:', opts: ['the axle load changes', 'slip velocity at a given creepage increases, and friction decreases with slip velocity', 'rail temperature rises', 'the contact patch becomes larger'], a: 1, why: 'At fixed creepage the slip velocity is creepage x speed, so higher speed gives a larger slip velocity and a lower friction coefficient in the Polach friction law.' },
    { q: 'A slip limiter is set to permit about 1 m/s of slip velocity rather than zero. This is because:', opts: ['zero slip is impossible to measure', 'creep is needed to transmit tangential force, and the peak occurs at non-zero slip', 'it saves energy', 'wheels cannot roll without slip'], a: 1, why: 'Force depends on creepage. Operating near the peak, which corresponds to a small controlled slip, maximises the usable traction.' }
  ]);
  UI.math();
})();
