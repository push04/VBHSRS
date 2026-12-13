/* Module 08 - Vertical Ride (UI) */
(function () {
  'use strict';
  const M = window.M08, D = UI.draw;
  const CLS = [[RAIL.trackClasses.low, 'Good (low irregularity)'], [RAIL.trackClasses.high, 'Fair (high irregularity)'], [RAIL.trackClasses.poor, 'Poor']];

  const c1 = UI.controls(document.getElementById('c1'), [
    { group: 'Operation' },
    { k: 'V', label: 'Speed', min: 10, max: 100, step: 1, v: 40, unit: 'm/s', dec: 0 },
    { k: 'A', label: 'Track quality', type: 'select', v: CLS[0][0], opts: CLS },
    { group: 'Vehicle (per axle)' },
    { k: 'ms', label: 'Carbody mass share', min: 6000, max: 16000, step: 250, v: 10000, unit: 'kg', dec: 0, hint: 'Empty to crush-loaded.' },
    { k: 'fs', label: 'Carbody bounce frequency', min: 0.6, max: 1.6, step: 0.05, v: 1.0, unit: 'Hz', dec: 2, hint: 'Sets the secondary vertical stiffness.' },
    { k: 'zs', label: 'Secondary damping ratio', min: 0.05, max: 0.5, step: 0.01, v: 0.24, dec: 2 },
    { k: 'kp', label: 'Primary vertical stiffness', min: 0.8, max: 6, step: 0.1, v: 2.4, unit: 'MN/m', dec: 1 },
    { group: 'Semi-active control' },
    { k: 'sky', label: 'Skyhook secondary damper', type: 'check', v: false },
    { k: 'csky', label: 'Skyhook gain', min: 20, max: 150, step: 5, v: 60, unit: 'kNs/m', dec: 0 }
  ], () => schedule());
  const ro = UI.readouts(document.getElementById('r1'), [
    { k: 'f1', label: 'Bounce frequency', unit: 'Hz' }, { k: 'f2', label: 'Bogie frequency', unit: 'Hz' }, { k: 'rms', label: 'Carbody accel. rms', unit: 'm/s²' },
    { k: 'wz', label: 'Sperling Wz', unit: '' }, { k: 'wk', label: 'ISO 2631 Wk rms', unit: 'm/s²' }, { k: 'lab', label: 'Ride quality', unit: '' }
  ]);
  const cv = document.getElementById('a1');
  const g1 = new Plot(document.getElementById('p1'), { title: 'Carbody displacement transmissibility (passive)', xlabel: 'Frequency (Hz)', ylabel: '|zs / zt|', logx: true, logy: true, xname: 'f (Hz)', xmin: 0.2, xmax: 30, ymin: 0.002, ymax: 10 });
  const g2 = new Plot(document.getElementById('p2'), { title: 'Carbody vertical acceleration', xlabel: 'Time (s)', ylabel: 'a (m/s²)', xname: 't (s)', xmin: 0, noZero: true });
  const g3 = new Plot(document.getElementById('p3'), { title: 'Acceleration spectrum', xlabel: 'Frequency (Hz)', ylabel: 'Amplitude (m/s²)', logx: true, logy: true, xname: 'f (Hz)', xmin: 0.3, xmax: 40, ymin: 1e-4, ymax: 1 });
  const g4 = new Plot(document.getElementById('p4'), { title: 'Ride index Wz vs speed', xlabel: 'Speed (m/s)', ylabel: 'Wz', xname: 'V (m/s)', xmin: 10, ymin: 1 });
  const g5 = new Plot(document.getElementById('p5'), { title: 'Track vertical PSD', xlabel: 'Wavenumber (rad/m)', ylabel: 'S (m²/(rad/m))', logx: true, logy: true, xname: 'Ω (rad/m)', xmin: 0.02, xmax: 6, ymin: 1e-9, ymax: 1e-3 });
  let P, res = null, timer = null, lp, ti = 0, sweep = null;
  function params(o) {
    const v = c1.v, p = M.defaults();
    p.ms = v.ms; p.ks = p.ms * Math.pow(2 * Math.PI * v.fs, 2); p.cs = 2 * v.zs * Math.sqrt(p.ks * p.ms); p.kp = v.kp * 1e6; p.sky = v.sky ? 1 : 0; p.csky = v.csky * 1e3; p.A = v.A; p.V = v.V;
    return Object.assign(p, o || {});
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(compute, 120); }
  function compute() {
    P = params(); res = M.simulate(P, 20, 3); ti = 0;
    const fr = ML.logspace(0.2, 30, 140), H = M.frf(Object.assign({}, P, { sky: 0 }), fr);
    g1.set([{ name: 'transmissibility', x: fr, y: H.map(h => h.disp), color: '#003FA5', width: 2.2 }]); g1.hlines = [{ y: 1, color: '#9FB6D4', dash: [3, 3] }];
    const nf = M.naturalFreqs(P); ro.set('f1', nf[0].toFixed(2)); ro.set('f2', nf[1].toFixed(1));
    const n0 = 3000, ac = Array.from(res.ac), idx = []; for (let i = n0; i < Math.min(ac.length, n0 + 10000); i += 10) idx.push(i);
    g2.set([{ name: 'a', x: idx.map(i => (i - n0) / 1000), y: idx.map(i => ac[i]), color: '#003FA5', width: 1.4 }]);
    const sp = ML.spectrum(ac, 1000), fx = [], ay = []; for (let i = 0; i < sp.f.length; i++) if (sp.f[i] >= 0.3 && sp.f[i] <= 40) { fx.push(sp.f[i]); ay.push(sp.amp[i]); }
    g3.set([{ name: 'spectrum', x: fx, y: ay, color: '#003FA5', width: 1.4 }, { name: 'weighted (Wk)', x: fx, y: fx.map((f, i) => ay[i] * RAIL.Wk(f)), color: '#D97706', width: 1.4 }]);
    const wz = RAIL.sperlingWz(ac.slice(3000), 1000, true), wk = RAIL.weightedRms(ac.slice(3000), 1000, RAIL.Wk), rm = M.rms(res.ac, 1000, 3);
    ro.set('rms', rm.toFixed(3)); ro.set('wz', wz.toFixed(2), wz > 3 ? 'warn' : ''); ro.set('wk', wk.toFixed(3)); ro.set('lab', RAIL.wzLabel(wz));
    const Om = ML.logspace(0.02, 6, 100); g5.set(CLS.map((c, i) => ({ name: c[1], x: Om, y: Om.map(o => RAIL.trackPSD(o, c[0])), color: ['#00724D', '#D97706', '#B91C1C'][i], width: P.A === c[0] ? 2.6 : 1.2 })));
    g5.vlines = [{ x: 2 * Math.PI * nf[0] / P.V, color: '#6B849E', label: 'bounce wavenumber' }];
    clearTimeout(sweep); sweep = setTimeout(runSweep, 60);
  }
  function runSweep() {
    const Vs = [15, 25, 35, 45, 55, 65, 75, 85, 95], a = [], b = [];
    let i = 0;
    (function nx() {
      if (i >= Vs.length) { g4.set([{ name: 'passive damper', x: Vs, y: a, color: '#003FA5', width: 2.2 }, { name: 'skyhook', x: Vs, y: b, color: '#00724D', width: 2.2 }]); g4.hlines = [{ y: 2.5, color: '#D97706', dash: [4, 3], label: 'good' }, { y: 3.0, color: '#B91C1C', dash: [4, 3], label: 'acceptable' }]; g4.vlines = [{ x: c1.v.V, color: '#6B849E', label: 'selected' }]; return; }
      const V = Vs[i++];
      [0, 1].forEach(sk => { const r = M.simulate(params({ V, sky: sk }), 14, 3); const w = RAIL.sperlingWz(Array.from(r.ac).slice(2000), 1000, true); (sk ? b : a).push(w); });
      setTimeout(nx, 0);
    })();
  }
  function draw() {
    if (!res) return; const { ctx, w, h } = UI.fit(cv); ti = (ti + 16 * 0.5) % (res.ac.length - 1000);
    const i = Math.floor(ti) + 1; // time index
    const ground = h - 24, sc = 4000, cx = w * 0.5;
    // track profile scrolling
    ctx.strokeStyle = '#6B849E'; ctx.lineWidth = 1.6; ctx.beginPath();
    const z = res.z, dx = 0.25, V = P.V, t = i / 1000; for (let px = 0; px <= w; px += 3) { const xm = (px - cx) / 4 + V * t, k = ((xm / dx) % (z.length - 2) + z.length - 2) % (z.length - 2), zi = z[Math.floor(k)]; const y = ground - 20 - zi * 1500; px ? ctx.lineTo(px, y) : ctx.moveTo(px, y); } ctx.stroke();
    const dz = ((V * t / dx) % (z.length - 2)), zt = z[Math.floor(dz)] * 1500;
    // body displacement from integrating acceleration roughly: use travel + wheel approx (visual)
    const K = 2600, yw = ground - 34 - res.zw[i] * K, yb = yw - 34 - (res.zb[i] - res.zw[i]) * K, ys = yb - 52 - (res.zs[i] - res.zb[i]) * K;
    const bw = 70;
    ctx.strokeStyle = '#4A5F78'; ctx.lineWidth = 1.5;
    const spring = (x, y1, y2) => { ctx.beginPath(); ctx.moveTo(x, y1); const n = 7; for (let k = 1; k <= n; k++) ctx.lineTo(x + (k % 2 ? 6 : -6), y1 + (y2 - y1) * k / (n + 1)); ctx.lineTo(x, y2); ctx.stroke(); };
    spring(cx - 16, yb, ys + 24); ctx.strokeRect(cx + 4, yb - 30, 10, 30);
    ctx.fillStyle = 'rgba(159,182,212,.55)'; ctx.fillRect(cx - bw / 2, ys, bw, 24); ctx.strokeStyle = '#003FA5'; ctx.strokeRect(cx - bw / 2, ys, bw, 24);
    ctx.fillStyle = 'rgba(0,63,165,.18)'; ctx.fillRect(cx - 28, yb, 56, 10); ctx.strokeRect(cx - 28, yb, 56, 10);
    spring(cx, yb + 10, yw); ctx.strokeStyle = '#0B1A2E'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, yw + 6, 13, 0, 6.3); ctx.stroke();
    D.label(ctx, 'Quarter-vehicle model on measured-type track (vertical motion exaggerated)', 12, 15, '#0B1A2E', 'left', 11);
    D.label(ctx, 'a = ' + res.ac[i].toFixed(2) + ' m/s²', w - 12, 15, '#4A5F78', 'right', 10.5);
    D.label(ctx, 'carbody', cx + bw / 2 + 8, ys + 14, '#4A5F78', 'left', 10); D.label(ctx, 'bogie', cx + 36, yb + 9, '#4A5F78', 'left', 10); D.label(ctx, 'wheelset', cx + 20, yw + 10, '#4A5F78', 'left', 10);
  }
  lp = UI.loop(() => {}, draw, 0.016, 1);
  compute();

  UI.quiz(document.getElementById('quiz1'), [
    { q: 'A carbody bounce frequency of 1 Hz excited by track wavelength λ at speed v when:', opts: ['λ = v × 1 Hz', 'λ = v / 1 Hz', 'λ = 1 Hz / v', 'never on real track'], a: 1, why: 'Excitation frequency f = v / λ, so λ = v / f. At 40 m/s and 1 Hz the wavelength is 40 m, a long-wave track irregularity.' },
    { q: 'Making the secondary suspension softer (lower bounce frequency) generally:', opts: ['raises the isolation above the natural frequency but increases motion at the resonance and at low frequencies', 'raises ride index at all frequencies', 'has no effect on isolation', 'only affects lateral ride'], a: 0, why: 'Above the √2 times natural frequency the isolation improves with a softer spring, but static deflection grows and the response in the sensitive 0.5 - 2 Hz band can rise.' },
    { q: 'A skyhook controller improves ride mainly by:', opts: ['reducing damping near the resonance', 'applying damping relative to an inertial reference so that the body is damped without raising high-frequency transmission', 'raising the stiffness', 'reducing the speed'], a: 1, why: 'Passive damping is a compromise between resonance control and high-frequency isolation; a semi-active skyhook damper acts on the body velocity, and so avoids transmitting road input through the damper at high frequency.' },
    { q: 'Sperling Wz of 2.8 corresponds to a ride quality described as:', opts: ['just noticeable', 'clearly noticeable', 'strong, irregular but still tolerable', 'dangerous'], a: 2, why: 'On Sperling\'s scale Wz of 2.5 - 3.0 is "more pronounced but not unpleasant" to "strong, irregular; still tolerable". Passenger vehicles are normally designed for Wz below 2.5 for good ride.' }
  ]);
  UI.math();
})();
