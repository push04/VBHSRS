/* Module 04 - Wheelset Kinematics (UI) */
(function () {
  'use strict';
  const M = window.M04, D = UI.draw;

  /* ---------- Simulation 4.1 ---------- */
  const c1 = UI.controls(document.getElementById('c1'), [
    { group: 'Profile' },
    { k: 'lam', label: 'Tread conicity λ', min: 0.02, max: 0.40, step: 0.01, v: 0.15, dec: 2, hint: 'Rolling-radius difference per unit lateral shift is 2λ.' },
    { k: 'nl', label: 'Profile non-linearity', min: -0.3, max: 1, step: 0.05, v: 0, dec: 2, hint: 'Negative: conicity decreases with amplitude (worn tread). Positive: increases.' },
    { k: 'delta', label: 'Flange clearance δ', min: 3, max: 12, step: 0.5, v: 7, unit: 'mm', dec: 1 },
    { k: 'r0', label: 'Nominal rolling radius r₀', min: 0.35, max: 0.55, step: 0.005, v: 0.46, unit: 'm', dec: 3 },
    { group: 'Wheelset position' },
    { k: 'y', label: 'Lateral shift y', min: -12, max: 12, step: 0.1, v: 3, unit: 'mm', dec: 1 }
  ], () => draw1());
  const r1 = UI.readouts(document.getElementById('r1'), [
    { k: 'rl', label: 'Left rolling radius', unit: 'mm' }, { k: 'rr', label: 'Right rolling radius', unit: 'mm' },
    { k: 'dr', label: 'Difference Δr', unit: 'mm' }, { k: 'le', label: 'Equivalent conicity at this amplitude', unit: '' },
    { k: 'curv', label: 'Path curvature', unit: '1/km' }, { k: 'R', label: 'Corresponding radius', unit: 'm' }
  ]);
  const cv1 = document.getElementById('a1');
  const g1 = new Plot(document.getElementById('p1'), { title: 'Rolling-radius difference', xlabel: 'Lateral shift y (mm)', ylabel: 'Δr (mm)', xname: 'y (mm)', ymin: -25, ymax: 25 });
  const g2 = new Plot(document.getElementById('p2'), { title: 'Equivalent conicity vs amplitude', xlabel: 'Amplitude (mm)', ylabel: 'λₑ', xname: 'A (mm)', xmin: 0, ymin: 0, ymax: 0.8 });
  function P1() { const v = c1.v, p = M.defaults(); p.lam = v.lam; p.nl = v.nl; p.delta = v.delta / 1e3; p.r0 = v.r0; return p; }
  function draw1() {
    const p = P1(), y = c1.v.y / 1e3, ys = ML.linspace(-0.012, 0.012, 241);
    g1.set([{ name: 'Δr(y)', x: ys.map(a => a * 1e3), y: ys.map(a => M.dr(a, p) * 1e3), color: '#003FA5', width: 2.2 }, { name: 'linear, 2λy', x: ys.map(a => a * 1e3), y: ys.map(a => 2 * p.lam * a * 1e3), color: '#9FB6D4', dash: [4, 3], width: 1.4 }]);
    g1.vlines = [{ x: p.delta * 1e3, color: '#B91C1C', label: 'flange' }, { x: -p.delta * 1e3, color: '#B91C1C' }]; g1.marks = [{ x: y * 1e3, y: M.dr(y, p) * 1e3, color: '#D97706', label: 'now' }];
    const As = ML.linspace(0.0005, 0.011, 60);
    g2.set([{ name: 'λₑ(A)', x: As.map(a => a * 1e3), y: As.map(a => M.equivConicity(a, p)), color: '#003FA5', width: 2.2 }]);
    g2.vlines = [{ x: p.delta * 1e3, color: '#B91C1C', label: 'flange' }];
    const d = M.dr(y, p), rl = (p.r0 + d / 2) * 1e3, rr = (p.r0 - d / 2) * 1e3, kap = d / (2 * p.b * p.r0);
    r1.set('rl', rl.toFixed(2)); r1.set('rr', rr.toFixed(2)); r1.set('dr', (d * 1e3).toFixed(2)); r1.set('le', Math.abs(y) > 1e-6 ? M.equivConicity(Math.abs(y), p).toFixed(3) : p.lam.toFixed(3));
    r1.set('curv', (kap * 1e3).toFixed(2)); r1.set('R', Math.abs(kap) > 1e-7 ? Math.abs(1 / kap).toFixed(0) : '∞');
    // schematic: rear view of wheelset on rails, lateral shift exaggerated x25, radius difference exaggerated x
    const { ctx, w, h } = UI.fit(cv1), cx = w / 2, gy = h - 46, sc = 260, ex = 18;
    const xs = y * ex * 1000 / 12 * 1; // visual shift
    const yc = gy - p.r0 * sc * 0.55;
    ctx.strokeStyle = '#6B849E'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(20, gy + 10); ctx.lineTo(w - 20, gy + 10); ctx.stroke();
    const half = 120, shift = y * 1000 * 4;
    // rails
    ctx.fillStyle = '#4A5F78'; [-half, half].forEach(o => ctx.fillRect(cx + o - 14, gy, 28, 10));
    // axle
    const rL = 62 + d * 1e3 * 7, rR = 62 - d * 1e3 * 7, ax = gy - 62 - 2;
    ctx.strokeStyle = '#0B1A2E'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(cx + shift - half, ax); ctx.lineTo(cx + shift + half, ax); ctx.stroke();
    // wheels as cone profiles: simple trapezoids with contact radius
    const cone = (xc, rr_, dir) => { ctx.fillStyle = '#DCE6F4'; ctx.strokeStyle = '#003FA5'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(xc - 30, ax - rr_ - 6 * dir); ctx.lineTo(xc + 30, ax - rr_ + 6 * dir); ctx.lineTo(xc + 30, ax + rr_ - 6 * dir); ctx.lineTo(xc - 30, ax + rr_ + 6 * dir); ctx.closePath(); ctx.fill(); ctx.stroke(); };
    cone(cx + shift - half, Math.max(20, rL), -1); cone(cx + shift + half, Math.max(20, rR), 1);
    D.label(ctx, 'Rear view, schematic: lateral shift and radius difference exaggerated', 12, 16, '#0B1A2E', 'left', 11);
    D.label(ctx, 'left r = ' + rl.toFixed(1) + ' mm', cx + shift - half, ax - Math.max(20, rL) - 12, '#003FA5', 'center', 10.5);
    D.label(ctx, 'right r = ' + rr.toFixed(1) + ' mm', cx + shift + half, ax - Math.max(20, rR) - 12, '#003FA5', 'center', 10.5);
    D.label(ctx, 'centreline', cx, gy + 28, '#6B849E', 'center', 10);
    ctx.setLineDash([3, 3]); ctx.strokeStyle = '#9FB6D4'; ctx.beginPath(); ctx.moveTo(cx, ax - 80); ctx.lineTo(cx, gy + 12); ctx.stroke(); ctx.setLineDash([]);
    if (Math.abs(y) >= p.delta - 1e-9) D.label(ctx, 'flange contact', w - 14, 16, '#B91C1C', 'right', 11);
  }
  draw1();

  /* ---------- Simulation 4.2 ---------- */
  const c2 = UI.controls(document.getElementById('c2'), [
    { group: 'Wheelset' },
    { k: 'lam', label: 'Conicity λ', min: 0.02, max: 0.40, step: 0.01, v: 0.15, dec: 2 },
    { k: 'nl', label: 'Profile non-linearity', min: -0.3, max: 1, step: 0.05, v: 0, dec: 2 },
    { k: 'delta', label: 'Flange clearance δ', min: 3, max: 12, step: 0.5, v: 7, unit: 'mm', dec: 1 },
    { k: 'r0', label: 'Rolling radius r₀', min: 0.35, max: 0.55, step: 0.005, v: 0.46, unit: 'm', dec: 3 },
    { group: 'Track and motion' },
    { k: 'y0', label: 'Initial offset', min: 0, max: 8, step: 0.5, v: 3, unit: 'mm', dec: 1 },
    { k: 'Rc', label: 'Curve radius (0 = straight)', min: 0, max: 2000, step: 25, v: 0, unit: 'm', dec: 0 },
    { k: 'V', label: 'Speed', min: 10, max: 90, step: 1, v: 30, unit: 'm/s', dec: 0 }
  ], () => draw2());
  const r2 = UI.readouts(document.getElementById('r2'), [
    { k: 'Ls', label: 'Klingel wavelength', unit: 'm' }, { k: 'f', label: 'Kinematic frequency', unit: 'Hz' },
    { k: 'ss', label: 'Steady shift on curve', unit: 'mm' }, { k: 'Rm', label: 'Radius at which flange touches', unit: 'm' },
    { k: 'mx', label: 'Max displacement', unit: 'mm' }, { k: 'fl', label: 'Flange contact', unit: '' }
  ]);
  const cv2 = document.getElementById('a2');
  const h1 = new Plot(document.getElementById('p3'), { title: 'Lateral displacement along the track', xlabel: 'Distance (m)', ylabel: 'y (mm)', xname: 'x (m)', xmin: 0 });
  const h2 = new Plot(document.getElementById('p4'), { title: 'Yaw angle along the track', xlabel: 'Distance (m)', ylabel: 'ψ (mrad)', xname: 'x (m)', xmin: 0 });
  const h3 = new Plot(document.getElementById('p5'), { title: 'Steady lateral shift vs curve radius', xlabel: 'Curve radius (m)', ylabel: 'y (mm)', xname: 'R (m)', xmin: 0, ymin: 0 });
  let run = null, T = 0, lp;
  function P2() { const v = c2.v, p = M.defaults(); p.lam = v.lam; p.nl = v.nl; p.delta = v.delta / 1e3; p.r0 = v.r0; p.y0 = v.y0 / 1e3; p.Rc = v.Rc; p.V = v.V; return p; }
  function draw2() {
    const p = P2(); run = M.run(p, 80, 0.02); T = 0;
    const idx = []; for (let i = 0; i < run.x.length; i += 2) idx.push(i);
    h1.set([{ name: 'y', x: idx.map(i => run.x[i]), y: idx.map(i => run.y[i] * 1e3), color: '#003FA5', width: 2 }]); h1.hlines = [{ y: p.delta * 1e3, color: '#B91C1C', label: 'flange' }, { y: -p.delta * 1e3, color: '#B91C1C' }];
    h2.set([{ name: 'ψ', x: idx.map(i => run.x[i]), y: idx.map(i => run.psi[i] * 1e3), color: '#D97706', width: 2 }]);
    const Rs = ML.linspace(150, 3000, 60);
    h3.set([{ name: 'unlimited shift', x: Rs, y: Rs.map(R => M.curveShift(p, R) * 1e3), color: '#003FA5', width: 2 }, { name: 'flange limit', x: Rs, y: Rs.map(() => p.delta * 1e3), color: '#B91C1C', dash: [4, 3], width: 1.4 }]);
    if (p.Rc) h3.vlines = [{ x: p.Rc, color: '#D97706', label: 'current' }]; else h3.vlines = [];
    let mx = 0; for (const y of run.y) mx = Math.max(mx, Math.abs(y));
    r2.set('Ls', M.klingel(p).toFixed(2)); r2.set('f', (p.V / M.klingel(p)).toFixed(2)); r2.set('ss', p.Rc ? (M.curveShift(p, p.Rc) * 1e3).toFixed(1) : '0');
    r2.set('Rm', M.minRadiusNoFlange(p).toFixed(0)); r2.set('mx', (mx * 1e3).toFixed(1)); r2.set('fl', mx >= p.delta - 1e-6 ? 'yes' : 'no', mx >= p.delta - 1e-6 ? 'warn' : '');
  }
  function drawAnim() {
    if (!run) return; const p = P2(), { ctx, w, h } = UI.fit(cv2), cy = h / 2, view = 14, ex = 7000 * 0.06;  // y exaggeration
    T += 0.016 * p.V; const L = run.x[run.x.length - 1]; if (T > L - view) T = 0;
    const i = Math.min(run.x.length - 1, Math.round(T / 0.02)), px = w * 0.5, mpp = view * 2 / w;
    const gauge = 1.5, sy = 8e3 * 0.012, ys = 2.6e3 * 0.012;       // px per metre of lateral scale
    ctx.fillStyle = '#EEF3FB'; ctx.fillRect(0, cy - 44, w, 88);
    // sleepers moving
    ctx.strokeStyle = '#B9C7DA'; ctx.lineWidth = 3; const sp = 0.6 / mpp, off = (T / mpp) % sp; for (let x = -off; x < w + sp; x += sp) { ctx.beginPath(); ctx.moveTo(x, cy - 36); ctx.lineTo(x, cy + 36); ctx.stroke(); }
    ctx.strokeStyle = '#003FA5'; ctx.lineWidth = 3; [-1, 1].forEach(s => { ctx.beginPath(); ctx.moveTo(0, cy + s * 30); ctx.lineTo(w, cy + s * 30); ctx.stroke(); });
    const yy = run.y[i] / p.delta * 4.5, ps = run.psi[i] * 40;      // exaggerated: +/- delta -> 4.5 px (clearance gap)
    ctx.save(); ctx.translate(px, cy + yy * 3); ctx.rotate(-ps);
    ctx.strokeStyle = '#0B1A2E'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 30); ctx.stroke();
    ctx.fillStyle = '#B91C1C'; ctx.fillRect(-9, -36, 18, 9); ctx.fillRect(-9, 27, 18, 9);
    ctx.restore();
    D.label(ctx, 'Plan view, relative to track centreline. Lateral motion and yaw exaggerated.', 12, 15, '#0B1A2E', 'left', 11);
    D.label(ctx, 'x = ' + T.toFixed(1) + ' m   y = ' + (run.y[i] * 1e3).toFixed(1) + ' mm', w - 12, 15, '#4A5F78', 'right', 10.5);
  }
  UI.buttons(document.getElementById('b2'), [{ label: 'Restart', cls: 'pri', onclick: () => { T = 0; } }]);
  lp = UI.loop(() => {}, drawAnim, 0.016, 1);
  draw2();

  UI.quiz(document.getElementById('quiz1'), [
    { q: 'A wheelset with conicity 0.20, r₀ = 0.46 m and b = 0.75 m has a kinematic wavelength of:', opts: ['about 6.8 m', 'about 8.2 m', 'about 13 m', 'about 27 m'], a: 1, why: 'L = 2π √(r₀ b / λ) = 2π √(0.46 × 0.75 / 0.20) = 8.25 m.' },
    { q: 'Increasing the conicity, at fixed speed, causes the kinematic frequency to:', opts: ['fall', 'rise', 'remain unchanged', 'become zero'], a: 1, why: 'The wavelength falls as 1/√λ, and f = V / L, so frequency rises as √λ.' },
    { q: 'On a curve of radius R the wheelset moves outward until the rolling-radius difference equals:', opts: ['2 b δ / R', '2 b r₀ / R', 'b / (r₀ R)', 'λ R / b'], a: 1, why: 'For pure rolling the outer wheel must travel (R + b)/(R - b) times as far as the inner, requiring Δr = 2 b r₀ / R.' },
    { q: 'If the required outward shift on a tight curve exceeds the flange clearance, the wheelset:', opts: ['runs with the outer wheel flange in contact and with creep', 'derails', 'rolls exactly as on the straight', 'reduces its yaw angle to zero'], a: 0, why: 'The flange limits the shift; the remaining difference in path length must be made up by longitudinal creep, which is the origin of wheel and rail wear on tight curves.' }
  ]);
  UI.math();
})();
