/* Module 01 - Mechanical Vibration Fundamentals */
(function () {
  'use strict';
  const D = UI.draw;

  /* =========================================================
     Simulation 1.1 : SDOF base excitation
     ========================================================= */
  (function sim1() {
    const T = (r, z) => Math.sqrt((1 + Math.pow(2 * z * r, 2)) / (Math.pow(1 - r * r, 2) + Math.pow(2 * z * r, 2)));
    const ctl = UI.controls(document.getElementById('c1'), [
      { group: 'System' },
      { k: 'm', label: 'Sprung mass', min: 2000, max: 40000, step: 500, v: 16000, unit: 'kg', dec: 0 },
      { k: 'k', label: 'Suspension stiffness', min: 0.2, max: 8, step: 0.05, v: 0.8, unit: 'MN/m', dec: 2 },
      { k: 'zeta', label: 'Damping ratio ζ', min: 0.01, max: 1.2, step: 0.01, v: 0.15, dec: 2 },
      { group: 'Excitation' },
      { k: 'mode', label: 'Input type', type: 'select', v: 'harm', opts: [['harm', 'Harmonic base motion'], ['step', 'Step in base height'], ['init', 'Initial displacement'], ['sweep', 'Frequency sweep']] },
      { k: 'Z', label: 'Base amplitude Z', min: 1, max: 40, step: 1, v: 10, unit: 'mm', dec: 0 },
      { k: 'f', label: 'Excitation frequency', min: 0.1, max: 12, step: 0.05, v: 1.0, unit: 'Hz', dec: 2 },
      { k: 'speed', label: 'Playback speed', type: 'select', v: 1, opts: [[0.5, '0.5x'], [1, '1x'], [2, '2x'], [4, '4x']] }
    ], () => reset(false));
    const ro = UI.readouts(document.getElementById('r1'), [
      { k: 'fn', label: 'Natural frequency', unit: 'Hz' }, { k: 'c', label: 'Damping coeff. c', unit: 'kNs/m' },
      { k: 'dst', label: 'Static deflection', unit: 'mm' }, { k: 'r', label: 'Frequency ratio r', unit: '' },
      { k: 'Ta', label: 'T analytical', unit: '' }, { k: 'Tm', label: 'T measured', unit: '' }
    ]);
    UI.buttons(document.getElementById('b1'), [
      { label: 'Restart', cls: 'pri', onclick: () => reset(true) },
      { label: 'Pause / Resume', onclick: () => { if (lp.running) lp.pause(); else lp.resume(); } }
    ]);
    const pA = new Plot(document.getElementById('p1a'), { title: 'Time response', xlabel: 'Time (s)', ylabel: 'Displacement (mm)', xname: 't', noZero: true });
    const pB = new Plot(document.getElementById('p1b'), { title: 'Displacement transmissibility |X/Z|', xlabel: 'Frequency (Hz)', ylabel: 'T', logx: true, xname: 'f (Hz)', xmin: 0.1, xmax: 15, ymin: 0 });
    const cv = document.getElementById('a1');

    let t, x, v, buf, sweepPts, scale = 20, win = 12;
    const dtS = 0.002;
    function par() { const m = ctl.v.m, k = ctl.v.k * 1e6, c = 2 * ctl.v.zeta * Math.sqrt(k * m); return { m, k, c, fn: Math.sqrt(k / m) / 2 / Math.PI }; }
    function fSweepEnd(p) { return Math.max(4, 3 * p.fn); }
    const Tsw = 60;
    function exc(tt, p) {
      const Z = ctl.v.Z / 1000, md = ctl.v.mode;
      if (md === 'harm') { const w = 2 * Math.PI * ctl.v.f; return [Z * Math.sin(w * tt), Z * w * Math.cos(w * tt)]; }
      if (md === 'step') { const t0 = 1, tr = 0.05, u = Math.min(1, Math.max(0, (tt - t0) / tr)); return [Z * u * u * (3 - 2 * u), (u > 0 && u < 1) ? Z * 6 * u * (1 - u) / tr : 0]; }
      if (md === 'sweep') { const f0 = 0.15, f1 = fSweepEnd(p), ph = 2 * Math.PI * (f0 * tt + (f1 - f0) * tt * tt / (2 * Tsw)), fi = f0 + (f1 - f0) * tt / Tsw; return [Z * Math.sin(ph), Z * Math.cos(ph) * 2 * Math.PI * fi]; }
      return [0, 0];
    }
    function reset(hard) {
      const p = par();
      if (hard || t === undefined) { t = 0; x = ctl.v.mode === 'init' ? ctl.v.Z / 1000 : 0; v = 0; buf = { t: [], z: [], x: [] }; sweepPts = { f: [], T: [] }; }
      else if (ctl.v.mode === 'init') { t = 0; x = ctl.v.Z / 1000; v = 0; buf = { t: [], z: [], x: [] }; }
      else { t = 0; x = 0; v = 0; buf = { t: [], z: [], x: [] }; sweepPts = { f: [], T: [] }; }
      lastSample = 0; rec = [];
      lp.speed = ctl.v.speed; redrawStatic();
    }
    let lastSample = 0, rec = [];
    function deriv(tt, s, p) { const e = exc(tt, p); return [s[1], (-p.k * (s[0] - e[0]) - p.c * (s[1] - e[1])) / p.m]; }
    function step(dt) {
      const p = par();
      let s = ML.rk4((tt, y) => deriv(tt, y, p), t, [x, v], dt); x = s[0]; v = s[1]; t += dt;
      if (t - lastSample >= 0.01) {
        lastSample = t; const e = exc(t, p);
        buf.t.push(t); buf.z.push(e[0] * 1000); buf.x.push(x * 1000);
        const lim = ctl.v.mode === 'sweep' ? Tsw : win;
        if (ctl.v.mode !== 'sweep') while (buf.t.length && buf.t[0] < t - win) { buf.t.shift(); buf.z.shift(); buf.x.shift(); }
        rec.push({ t, x: x * 1000, z: e[0] * 1000 }); while (rec.length && rec[0].t < t - 4) rec.shift();
        if (ctl.v.mode === 'sweep' && buf.t.length % 8 === 0) {
          const f0 = 0.15, f1 = fSweepEnd(p), fi = f0 + (f1 - f0) * t / Tsw, per = 1 / fi, seg = rec.filter(q => q.t > t - per);
          if (seg.length > 6) { let mx = 0; seg.forEach(q => mx = Math.max(mx, Math.abs(q.x))); sweepPts.f.push(fi); sweepPts.T.push(mx / ctl.v.Z); }
        }
        if (ctl.v.mode === 'sweep' && t > Tsw) reset(true);
      }
    }
    function measuredT() {
      if (ctl.v.mode !== 'harm' || rec.length < 20) return null;
      const per = 1 / ctl.v.f; if (t < 6 * per && t < 8) return null;
      let mx = 0; rec.filter(q => q.t > t - per).forEach(q => mx = Math.max(mx, Math.abs(q.x)));
      return mx / ctl.v.Z;
    }
    function redrawStatic() {
      const p = par(), z = ctl.v.zeta, fs = ML.logspace(0.1, 15, 260);
      const mk = (zz, name, color, w, dash) => ({ name, x: fs, y: fs.map(f => T(f / p.fn, zz)), color, width: w, dash });
      const cur = mk(z, 'ζ = ' + z.toFixed(2), '#003FA5', 2.4);
      const ser = [cur, mk(0.05, 'ζ = 0.05', '#9FB6D4', 1.2, [4, 3]), mk(0.3, 'ζ = 0.30', '#9FB6D4', 1.2, [4, 3]), mk(1, 'ζ = 1.00', '#9FB6D4', 1.2, [4, 3])];
      if (ctl.v.mode === 'sweep') ser.push({ name: 'measured', x: sweepPts.f, y: sweepPts.T, points: true, color: '#B45309', r: 2.2 });
      pB.o.ymax = Math.min(8, Math.max(2.2, 1.12 * Math.max(...cur.y)));
      pB.vlines = [{ x: p.fn, label: 'fₙ', color: '#00724D' }, { x: p.fn * Math.SQRT2, label: '√2 fₙ', color: '#B45309' }];
      pB.hlines = [{ y: 1, color: '#6B849E', dash: [2, 3] }];
      pB.marks = ctl.v.mode === 'harm' ? [{ x: ctl.v.f, y: T(ctl.v.f / p.fn, z), label: 'operating point', color: '#B91C1C' }] : [];
      pB.set(ser);
      const r = ctl.v.f / p.fn;
      ro.set('fn', p.fn.toFixed(3)); ro.set('c', (p.c / 1000).toFixed(1)); ro.set('dst', (p.m * 9.80665 / p.k * 1000).toFixed(0));
      ro.set('r', ctl.v.mode === 'harm' ? r.toFixed(2) : '-'); ro.set('Ta', ctl.v.mode === 'harm' ? T(r, z).toFixed(3) : '-');
    }
    function draw() {
      const p = par(), { ctx, w, h } = UI.fit(cv), e = exc(t, p), zmm = e[0] * 1000, xmm = x * 1000;
      const target = 52 / Math.max(15, Math.abs(zmm), Math.abs(xmm)); scale += (Math.min(2.2, target) - scale) * 0.03;
      const cx = w * 0.5, y0 = h - 26, yb = y0 - zmm * scale, ym0 = 58, ym = ym0 - xmm * scale, bw = 130, bh = 34;
      D.ground(ctx, cx - 110, cx + 110, y0 + 4);
      ctx.fillStyle = '#C8D4E8'; ctx.fillRect(cx - 90, yb - 4, 180, 8); ctx.strokeStyle = '#6B849E'; ctx.strokeRect(cx - 90, yb - 4, 180, 8);
      D.spring(ctx, cx - 45, yb - 4, cx - 45, ym + bh / 2, 9, 9, D.BLUE); D.damper(ctx, cx + 45, yb - 4, cx + 45, ym + bh / 2, 6, D.AMBER);
      ctx.fillStyle = '#EEF3FB'; ctx.strokeStyle = D.BLUE; ctx.lineWidth = 1.6; ctx.fillRect(cx - bw / 2, ym - bh / 2, bw, bh); ctx.strokeRect(cx - bw / 2, ym - bh / 2, bw, bh);
      D.label(ctx, 'm = ' + (ctl.v.m / 1000).toFixed(1) + ' t', cx, ym + 4, D.BLUE, 'center', 12);
      D.label(ctx, 'k', cx - 70, (yb + ym) / 2, D.BLUE, 'right', 12); D.label(ctx, 'c', cx + 70, (yb + ym) / 2, D.AMBER, 'left', 12);
      D.label(ctx, 'rail / bogie  z(t) = ' + zmm.toFixed(1) + ' mm', cx + 100, yb + 4, D.GREY, 'left');
      D.label(ctx, 'mass  x(t) = ' + xmm.toFixed(1) + ' mm', cx + bw / 2 + 12, ym + 4, D.BLUE, 'left');
      D.label(ctx, 't = ' + t.toFixed(2) + ' s', 10, 16, D.GREY);
      // plots
      const ser = [{ name: 'base z', x: buf.t, y: buf.z, color: '#9FB6D4', width: 1.4 }, { name: 'mass x', x: buf.t, y: buf.x, color: '#003FA5', width: 1.8 }];
      pA.o.xmin = ctl.v.mode === 'sweep' ? 0 : Math.max(0, t - win); pA.o.xmax = ctl.v.mode === 'sweep' ? Tsw : Math.max(win, t); pA.set(ser);
      if (ctl.v.mode === 'sweep') { const f0 = 0.15, f1 = fSweepEnd(p); const fi = f0 + (f1 - f0) * t / Tsw; pB.marks = [{ x: fi, y: T(fi / p.fn, ctl.v.zeta), color: '#B91C1C', label: fi.toFixed(2) + ' Hz' }]; pB.series[4] && (pB.series[4].x = sweepPts.f, pB.series[4].y = sweepPts.T); pB.draw(); }
      const Tm = measuredT(); ro.set('Tm', Tm == null ? '-' : Tm.toFixed(3));
    }
    const lp = UI.loop(step, draw, dtS, 400);
    reset(true);
  })();

  /* =========================================================
     Simulation 1.2 : 2-DOF carbody-bogie (quarter vehicle)
     ========================================================= */
  (function sim2() {
    const ctl = UI.controls(document.getElementById('c2'), [
      { group: 'Carbody and secondary suspension' },
      { k: 'mc', label: 'Carbody mass (per bogie)', min: 6000, max: 30000, step: 500, v: 16000, unit: 'kg', dec: 0 },
      { k: 'ks', label: 'Secondary stiffness kₛ', min: 0.3, max: 3, step: 0.05, v: 0.9, unit: 'MN/m', dec: 2 },
      { k: 'cs', label: 'Secondary damping cₛ', min: 0, max: 120, step: 1, v: 40, unit: 'kNs/m', dec: 0 },
      { group: 'Bogie and primary suspension' },
      { k: 'mb', label: 'Bogie mass (with wheelsets)', min: 2000, max: 9000, step: 100, v: 5000, unit: 'kg', dec: 0 },
      { k: 'kp', label: 'Primary stiffness kₚ', min: 1, max: 15, step: 0.25, v: 5, unit: 'MN/m', dec: 2 },
      { k: 'cp', label: 'Primary damping cₚ', min: 0, max: 60, step: 1, v: 10, unit: 'kNs/m', dec: 0 }
    ], () => update());
    const ro = UI.readouts(document.getElementById('r2'), [
      { k: 'f1', label: 'Mode 1 frequency', unit: 'Hz' }, { k: 'z1', label: 'Mode 1 damping', unit: '' },
      { k: 'f2', label: 'Mode 2 frequency', unit: 'Hz' }, { k: 'z2', label: 'Mode 2 damping', unit: '' },
      { k: 'sep', label: 'Frequency ratio f2/f1', unit: '' }, { k: 'pk', label: 'Carbody |T| at 6 Hz', unit: '' }
    ]);
    const plot = new Plot(document.getElementById('p2'), { title: 'Frequency response to rail input (displacement ratio)', xlabel: 'Frequency (Hz)', ylabel: '|Z / z_rail|', logx: true, logy: true, xname: 'f (Hz)', xmin: 0.2, xmax: 30, ymin: 0.003, ymax: 12 });
    const cvs = [document.getElementById('a2a'), document.getElementById('a2b')];
    let modes = [];

    function frf(f, P) {
      const w = 2 * Math.PI * f, ks = P.ks, cs = P.cs, kp = P.kp, cp = P.cp;
      const cm = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
      const cd = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
      const D11 = [ks - w * w * P.mc, w * cs], D12 = [-ks, -w * cs], D22 = [ks + kp - w * w * P.mb, w * (cs + cp)], F2 = [kp, w * cp];
      const det = (a => [a[0] - cm(D12, D12)[0], a[1] - cm(D12, D12)[1]])(cm(D11, D22));
      const q1 = cd(cm([-D12[0], -D12[1]], F2), det), q2 = cd(cm(D11, F2), det);
      return { c: Math.hypot(q1[0], q1[1]), b: Math.hypot(q2[0], q2[1]) };
    }
    function update() {
      const v = ctl.v, P = { mc: v.mc, mb: v.mb, ks: v.ks * 1e6, cs: v.cs * 1e3, kp: v.kp * 1e6, cp: v.cp * 1e3 };
      const A = [[0, 0, 1, 0], [0, 0, 0, 1],
        [-P.ks / P.mc, P.ks / P.mc, -P.cs / P.mc, P.cs / P.mc],
        [P.ks / P.mb, -(P.ks + P.kp) / P.mb, P.cs / P.mb, -(P.cs + P.cp) / P.mb]];
      const ev = ML.eigvals(A).filter(e => e.im > 1e-6).sort((a, b) => a.im - b.im);
      modes = ev.map(e => { const wn = Math.hypot(e.re, e.im), sh = ML.eigvec(A, e); return { f: e.im / 2 / Math.PI, z: -e.re / wn, wd: e.im, sh }; });
      const fs = ML.logspace(0.2, 30, 300), yc = [], yb = [];
      fs.forEach(f => { const r = frf(f, P); yc.push(r.c); yb.push(r.b); });
      plot.vlines = [{ x: 4, color: '#B45309', label: '4 Hz' }, { x: 8, color: '#B45309', label: '8 Hz' }];
      plot.hlines = [{ y: 1, color: '#6B849E', dash: [2, 3] }];
      plot.set([{ name: 'carbody', x: fs, y: yc, color: '#003FA5', width: 2.4 }, { name: 'bogie', x: fs, y: yb, color: '#D97706', width: 1.6 }]);
      const m1 = modes[0], m2 = modes[1];
      ro.set('f1', m1.f.toFixed(3)); ro.set('z1', m1.z.toFixed(3), m1.z < 0.1 ? 'warn' : ''); ro.set('f2', m2.f.toFixed(3)); ro.set('z2', m2.z.toFixed(3));
      ro.set('sep', (m2.f / m1.f).toFixed(2), m2.f / m1.f < 4 ? 'warn' : 'ok'); ro.set('pk', frf(6, P).c.toFixed(4));
    }
    function draw(ts) {
      const ph = 2 * Math.PI * 0.4 * ts / 1000;
      cvs.forEach((cv, i) => {
        const m = modes[i]; if (!m) return; const { ctx, w, h } = UI.fit(cv);
        const sh = m.sh, zc = sh.re[0] * Math.cos(ph) - sh.im[0] * Math.sin(ph), zb = sh.re[1] * Math.cos(ph) - sh.im[1] * Math.sin(ph);
        const nrm = Math.max(Math.hypot(sh.re[0], sh.im[0]), Math.hypot(sh.re[1], sh.im[1]), 1e-9), amp = 34 / nrm;
        const cx = w / 2, gy = h - 18, yb0 = gy - 54, yc0 = gy - 128, yb = yb0 - zb * amp, yc = yc0 - zc * amp;
        D.ground(ctx, cx - 70, cx + 70, gy);
        D.spring(ctx, cx - 30, gy, cx - 30, yb + 9, 6, 7, D.BLUE); D.damper(ctx, cx + 30, gy, cx + 30, yb + 9, 5, D.AMBER);
        ctx.fillStyle = '#FEF6E7'; ctx.strokeStyle = D.AMBER; ctx.lineWidth = 1.5; ctx.fillRect(cx - 55, yb - 9, 110, 18); ctx.strokeRect(cx - 55, yb - 9, 110, 18);
        D.spring(ctx, cx - 30, yb - 9, cx - 30, yc + 15, 7, 7, D.BLUE); D.damper(ctx, cx + 30, yb - 9, cx + 30, yc + 15, 5, D.AMBER);
        ctx.fillStyle = '#EEF3FB'; ctx.strokeStyle = D.BLUE; ctx.fillRect(cx - 70, yc - 15, 140, 30); ctx.strokeRect(cx - 70, yc - 15, 140, 30);
        D.label(ctx, 'carbody', cx, yc + 4, D.BLUE, 'center', 11); D.label(ctx, 'bogie', cx, yb + 4, D.AMBER, 'center', 10.5);
        D.label(ctx, 'Mode ' + (i + 1) + ':  ' + m.f.toFixed(2) + ' Hz,  ζ = ' + m.z.toFixed(3), 8, 15, '#0B1A2E', 'left', 11.5);
        const rc = Math.hypot(sh.re[0], sh.im[0]), rb = Math.hypot(sh.re[1], sh.im[1]);
        const same = (sh.re[0] * sh.re[1] + sh.im[0] * sh.im[1]) >= 0;
        D.label(ctx, '|z_b|/|z_c| = ' + (rb / rc).toFixed(2) + (same ? '  (in phase)' : '  (anti-phase)'), 8, 30, D.GREY, 'left', 10.5);
        D.label(ctx, 'displayed in slow motion', w - 8, h - 5, D.GREY, 'right', 9.5);
      });
    }
    update();
    UI.loop(() => {}, () => draw(performance.now()), 0.05, 1);
  })();

  UI.quiz(document.getElementById('quiz1'), [
    { q: 'A suspension has a natural frequency of 1.0 Hz and a damping ratio of 0.3. For 2.0 Hz base excitation, the displacement transmissibility is closest to:', opts: ['0.2', '0.48', '1.0', '1.9'], a: 1, why: 'With r = 2, T = sqrt((1 + (2*0.3*2)^2) / ((1 - 4)^2 + (2*0.3*2)^2)) = sqrt(2.44 / 10.44) = 0.48.' },
    { q: 'At a frequency ratio r = 3, increasing the damping ratio from 0.1 to 0.5 will:', opts: ['reduce transmissibility from about 0.37 to 0.15', 'increase transmissibility from about 0.15 to 0.37', 'leave transmissibility unchanged', 'move the natural frequency upward'], a: 1, why: 'Above r = sqrt(2) damping adds a force path through the dashpot that bypasses the spring, so transmissibility rises. T(3, 0.1) = 0.145 and T(3, 0.5) = 0.37.' },
    { q: 'The static deflection of a secondary suspension with f_n = 1.25 Hz is approximately:', opts: ['64 mm', '159 mm', '248 mm', '400 mm'], a: 1, why: 'delta_st = g / omega_n^2 = (0.498 / f_n)^2 = (0.498 / 1.25)^2 = 0.159 m.' },
    { q: 'Why is a frequency ratio of at least about 4 maintained between the bogie mode and the carbody mode?', opts: ['To increase the critical hunting speed', 'To keep the two modes dynamically decoupled so the carbody is isolated across the bogie resonance band', 'To reduce wheel wear', 'To minimise the static deflection'], a: 1, why: 'If the modes are close, energy is exchanged between them and the carbody no longer sits in the isolation region of the bogie motion.' }
  ]);
  UI.math();
})();
