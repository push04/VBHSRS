/* Module 09 - Wheel-Rail Impact (UI) */
(function () {
  'use strict';
  const M = window.M09, D = UI.draw;
  const c1 = UI.controls(document.getElementById('c1'), [
    { group: 'Defect and speed' },
    { k: 'L', label: 'Wheel flat length', min: 10, max: 120, step: 5, v: 40, unit: 'mm', dec: 0 },
    { k: 'V', label: 'Speed', min: 20, max: 200, step: 5, v: 100, unit: 'km/h', dec: 0 },
    { k: 'rounded', label: 'Rounded (worn-in) flat', type: 'check', v: true, hint: 'Unticked: sharp-edged parabolic flat, more severe.' },
    { group: 'Wheel and vehicle' },
    { k: 'mw', label: 'Unsprung mass per wheel', min: 400, max: 1400, step: 25, v: 600, unit: 'kg', dec: 0 },
    { k: 'mb', label: 'Sprung mass per wheel', min: 2000, max: 8000, step: 100, v: 4500, unit: 'kg', dec: 0 },
    { group: 'Track' },
    { k: 'kpad', label: 'Rail pad stiffness', min: 50, max: 800, step: 10, v: 200, unit: 'MN/m', dec: 0, hint: 'Soft pads lower the high-frequency force.' },
    { k: 'kb', label: 'Ballast / subgrade stiffness', min: 20, max: 300, step: 5, v: 80, unit: 'MN/m', dec: 0 }
  ], () => schedule());
  const r1 = UI.readouts(document.getElementById('r1'), [
    { k: 'P0', label: 'Static wheel load', unit: 'kN' }, { k: 'd', label: 'Flat depth', unit: 'mm' }, { k: 'P1', label: 'P1 peak', unit: 'kN' },
    { k: 'P2', label: 'P2 peak', unit: 'kN' }, { k: 'daf', label: 'Peak / static', unit: '' }, { k: 'lost', label: 'Loss of contact', unit: '' }
  ]);
  const cv = document.getElementById('a1');
  const g1 = new Plot(document.getElementById('p1'), { title: 'Wheel-rail contact force', xlabel: 'Time (ms)', ylabel: 'Force (kN)', xname: 't (ms)', ymin: 0 });
  const g2 = new Plot(document.getElementById('p2'), { title: 'Force transmitted to the sleeper support', xlabel: 'Time (ms)', ylabel: 'Force (kN)', xname: 't (ms)', ymin: 0 });
  const g3 = new Plot(document.getElementById('p3'), { title: 'Peak force vs speed', xlabel: 'Speed (km/h)', ylabel: 'Peak / static', xname: 'V (km/h)', xmin: 0, ymin: 0 });
  const g4 = new Plot(document.getElementById('p4'), { title: 'Peak force vs flat length', xlabel: 'Flat length (mm)', ylabel: 'Peak / static', xname: 'L (mm)', xmin: 0, ymin: 0 });
  let P, res = null, timer = null, lp, tp = 0, sweepTimer = null;
  function params(o) { const v = c1.v, p = M.defaults(); p.L = v.L / 1e3; p.V = v.V / 3.6; p.mw = v.mw; p.mb = v.mb; p.kpad = v.kpad * 1e6; p.kb = v.kb * 1e6; p.rounded = v.rounded ? 1 : 0; return Object.assign(p, o || {}); }
  function schedule() { clearTimeout(timer); timer = setTimeout(compute, 100); }
  function compute() {
    P = params(); res = M.simulate(P, 0.12); tp = 0;
    const T0 = (res.t0 - 0.004) * 1e3, i0 = res.t.findIndex(t => t >= res.t0 - 0.004), i1 = res.t.findIndex(t => t >= res.t0 + P.L / P.V + 0.04);
    const sl = a => a.slice(i0, i1 > 0 ? i1 : undefined), tx = sl(res.t).map(t => (t - res.t0) * 1e3);
    g1.set([{ name: 'contact force', x: tx, y: sl(res.P).map(a => a / 1e3), color: '#003FA5', width: 1.8 }, { name: 'defect depth ×500 kN/mm', x: tx, y: sl(res.r).map(a => a * 1e3 * 100), color: '#D97706', width: 1.2 }]); g1.hlines = [{ y: res.P0 / 1e3, color: '#6B849E', label: 'static' }];
    g2.set([{ name: 'support force', x: tx, y: sl(res.Fr).map(a => a / 1e3), color: '#00724D', width: 1.8 }]);
    r1.set('P0', (res.P0 / 1e3).toFixed(1)); r1.set('d', (M.flatDepth(P.L, P.Rw, P.rounded) * 1e3).toFixed(2)); r1.set('P1', (res.P1 / 1e3).toFixed(0)); r1.set('P2', (res.P2 / 1e3).toFixed(0));
    r1.set('daf', res.daf.toFixed(2), res.daf > 3 ? 'warn' : ''); r1.set('lost', res.lost ? 'yes' : 'no', res.lost ? 'warn' : '');
    clearTimeout(sweepTimer); sweepTimer = setTimeout(sweep, 60);
  }
  function sweep() {
    const Vs = ML.linspace(20, 200, 13), Ls = ML.linspace(10, 120, 12), a = [], b = []; let i = 0, j = 0;
    (function nx() {
      if (i < Vs.length) { a.push(M.simulate(params({ V: Vs[i++] / 3.6 }), 0.1, 6e-5).daf); return setTimeout(nx, 0); }
      if (j < Ls.length) { b.push(M.simulate(params({ L: Ls[j++] / 1e3 }), 0.1, 6e-5).daf); return setTimeout(nx, 0); }
      g3.set([{ name: 'peak / static', x: Vs, y: a, color: '#003FA5', width: 2.2 }]); g3.vlines = [{ x: c1.v.V, color: '#6B849E', label: 'selected' }];
      g4.set([{ name: 'peak / static', x: Ls, y: b, color: '#003FA5', width: 2.2 }]); g4.vlines = [{ x: c1.v.L, color: '#6B849E', label: 'selected' }];
    })();
  }
  function draw() {
    if (!res) return; const { ctx, w, h } = UI.fit(cv), cx = w / 2, R = 62, cy = h - 34 - R;
    const T = res.t[res.t.length - 1]; tp = (tp + 0.0008) % 0.07; const i = Math.min(res.t.length - 1, Math.floor((res.t0 - 0.004 + tp) / 2e-4));
    const ang = (res.t[i] * P.V / P.Rw);
    ctx.fillStyle = '#EEF3FB'; ctx.fillRect(0, h - 34, w, 34); ctx.strokeStyle = '#003FA5'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, h - 34); ctx.lineTo(w, h - 34); ctx.stroke();
    ctx.save(); ctx.translate(cx, cy - 0); ctx.rotate(ang);
    ctx.fillStyle = '#DCE6F4'; ctx.strokeStyle = '#0B1A2E'; ctx.lineWidth = 2; ctx.beginPath();
    const aF = P.L / P.Rw, a0 = Math.PI / 2 - aF / 2, a1 = Math.PI / 2 + aF / 2; const ex = 3;       // flat exaggerated in the picture
    ctx.arc(0, 0, R, a1, a0 + 2 * Math.PI); const fy = R * Math.cos(aF / 2 * ex) * 0 + R - 6; ctx.lineTo(R * Math.cos(a0), R * Math.sin(a0) - 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#6B849E'; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R * 0.8 * Math.cos(k * 1.047), R * 0.8 * Math.sin(k * 1.047)); ctx.stroke(); }
    ctx.restore();
    const F = res.P[i] / 1e3, Fmax = Math.max(res.Pmax / 1e3, 1);
    ctx.fillStyle = '#B91C1C'; ctx.fillRect(cx - 5, h - 34 - 4, 10, 4); ctx.fillStyle = 'rgba(185,28,28,.8)'; ctx.fillRect(w - 60, h - 40 - F / Fmax * (h - 70), 20, F / Fmax * (h - 70)); ctx.strokeStyle = '#6B849E'; ctx.strokeRect(w - 60, 30, 20, h - 70);
    D.label(ctx, 'Wheel with flat (flat exaggerated). Playback slowed. Contact force bar at right.', 12, 15, '#0B1A2E', 'left', 11); D.label(ctx, 'F = ' + F.toFixed(0) + ' kN', w - 12, 15, '#4A5F78', 'right', 10.5);
  }
  lp = UI.loop(() => {}, draw, 0.016, 1);
  compute();

  /* ---------- Simulation 9.2: rail as beam on elastic foundation ---------- */
  const c2 = UI.controls(document.getElementById('c2'), [
    { k: 'P', label: 'Vertical wheel load', min: 20, max: 500, step: 5, v: 90, unit: 'kN', dec: 0 },
    { k: 'u', label: 'Foundation modulus', min: 10, max: 100, step: 1, v: 40, unit: 'MN/m²', dec: 0, hint: 'Stiffness per unit length of rail.' },
    { k: 'EI', label: 'Rail bending stiffness EI', min: 4, max: 9, step: 0.1, v: 6.4, unit: 'MNm²', dec: 1, hint: 'About 6.4 MNm² for a 60 kg/m rail.' },
    { k: 'W', label: 'Section modulus at foot', min: 250, max: 450, step: 5, v: 377, unit: 'cm³', dec: 0 }
  ], () => draw2());
  const r2 = UI.readouts(document.getElementById('r2'), [
    { k: 'be', label: 'β', unit: '1/m' }, { k: 'w0', label: 'Max deflection', unit: 'mm' }, { k: 'M0', label: 'Max bending moment', unit: 'kNm' }, { k: 'sg', label: 'Foot bending stress', unit: 'MPa' }, { k: 'Ls', label: 'Characteristic length 1/β', unit: 'm' }
  ]);
  const b1 = new Plot(document.getElementById('p5'), { title: 'Rail deflection under a point load', xlabel: 'Distance along rail (m)', ylabel: 'Deflection (mm)', xname: 'x (m)' });
  const b2 = new Plot(document.getElementById('p6'), { title: 'Rail bending moment', xlabel: 'Distance along rail (m)', ylabel: 'Moment (kNm)', xname: 'x (m)' });
  function draw2() {
    const v = c2.v, P = v.P * 1e3, EI = v.EI * 1e6, u = v.u * 1e6, wb = M.winkler(P, EI, u), xs = ML.linspace(-4, 4, 200);
    b1.set([{ name: 'y(x)', x: xs, y: xs.map(x => wb.y(x) * 1e3), color: '#003FA5', width: 2.2 }]); b1.hlines = [{ y: 0, color: '#9FB6D4', dash: [3, 3] }];
    b2.set([{ name: 'M(x)', x: xs, y: xs.map(x => wb.M(x) / 1e3), color: '#D97706', width: 2.2 }]); b2.hlines = [{ y: 0, color: '#9FB6D4', dash: [3, 3] }];
    r2.set('be', wb.beta.toFixed(3)); r2.set('w0', (wb.w0 * 1e3).toFixed(2)); r2.set('M0', (wb.M0 / 1e3).toFixed(1)); r2.set('sg', (wb.M0 / (v.W * 1e-6) / 1e6).toFixed(0), wb.M0 / (v.W * 1e-6) / 1e6 > 150 ? 'warn' : ''); r2.set('Ls', (1 / wb.beta).toFixed(2));
  }
  draw2();

  UI.quiz(document.getElementById('quiz1'), [
    { q: 'A fresh chordal wheel flat of length L on a wheel of radius R has a depth (below the circle) of approximately:', opts: ['L / (2R)', 'L² / (8 R)', 'L² / R', '2 L R'], a: 1, why: 'The sagitta of a chord of length L is R - √(R² - L²/4) ≈ L² / (8R). After running the edges round off and the effective depth used in simulation is often taken as about half of this, L² / (16 R).' },
    { q: 'The P2 force is associated with:', opts: ['the high-frequency response of the Hertz contact', 'the lower-frequency resonance of the unsprung mass on the track support', 'the carbody bounce', 'the lateral hunting motion'], a: 1, why: 'The P2 peak is at 30 - 100 Hz where wheel and track vibrate together on the track stiffness. It is the force that damages ballast and sleepers.' },
    { q: 'A softer rail pad is expected to:', opts: ['raise P1 and lower P2', 'reduce the high-frequency P1 force transmitted to the sleeper but raise rail deflection', 'have no effect', 'always raise peak wheel-rail force'], a: 1, why: 'Softer pads isolate the sleeper from high-frequency rail vibration, reducing force transmitted to the support, at the cost of greater rail deflection.' },
    { q: 'Doubling the foundation modulus of a rail on an elastic foundation changes the maximum bending moment by:', opts: ['a factor of about 0.84', 'a factor of 2', 'a factor of 0.5', 'no change'], a: 0, why: 'M₀ = P / (4β) with β ∝ u^(1/4), so doubling u reduces M₀ by 2^(-1/4) = 0.84.' }
  ]);
  UI.math();
})();
