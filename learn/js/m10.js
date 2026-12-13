/* Module 10 - In-train Forces (UI) */
(function () {
  'use strict';
  const M = window.M10, D = UI.draw;
  const c1 = UI.controls(document.getElementById('c1'), [
    { group: 'Train' },
    { k: 'scen', label: 'Manoeuvre', type: 'select', v: 'brake', opts: [['traction', 'Starting from standstill, couplers bunched'], ['brake', 'Brake application at 72 km/h']] },
    { k: 'N', label: 'Number of vehicles (incl. locomotive)', min: 10, max: 60, step: 1, v: 40, dec: 0 },
    { k: 'm', label: 'Wagon mass', min: 40000, max: 100000, step: 2000, v: 80000, unit: 'kg', dec: 0 },
    { k: 'remote', label: 'Second locomotive at position (0 = none)', min: 0, max: 59, step: 1, v: 0, dec: 0, hint: 'Distributed power. Reduces forces by shortening the train segment pulled by each locomotive.' },
    { group: 'Couplers' },
    { k: 'slack', label: 'Slack each side', min: 2, max: 50, step: 1, v: 25, unit: 'mm', dec: 0 },
    { k: 'k', label: 'Draft gear stiffness', min: 5, max: 60, step: 1, v: 15, unit: 'MN/m', dec: 0 },
    { k: 'zeta', label: 'Damping ratio', min: 0.05, max: 0.8, step: 0.05, v: 0.3, dec: 2 },
    { group: 'Traction and brake' },
    { k: 'FL', label: 'Locomotive tractive force', min: 100, max: 800, step: 20, v: 400, unit: 'kN', dec: 0 },
    { k: 'ab', label: 'Braking deceleration of each vehicle', min: 0.15, max: 0.8, step: 0.05, v: 0.45, unit: 'm/s²', dec: 2 },
    { k: 'tau', label: 'Brake signal delay per vehicle', min: 0, max: 0.3, step: 0.01, v: 0.1, unit: 's', dec: 2, hint: 'Pneumatic brake pipe: roughly 0.05 - 0.15 s. Zero for electronic (EP) control.' }
  ], () => schedule());
  const r1 = UI.readouts(document.getElementById('r1'), [
    { k: 'mt', label: 'Maximum draft force', unit: 'kN' }, { k: 'mc', label: 'Maximum buff force', unit: 'kN' }, { k: 'pt', label: 'Vehicle with max draft', unit: '' },
    { k: 'pc', label: 'Vehicle with max buff', unit: '' }, { k: 'tm', label: 'Elapsed', unit: 's' }, { k: 'vv', label: 'Locomotive speed', unit: 'km/h' }
  ]);
  const cvH = document.getElementById('a1'), cvT = document.getElementById('a2');
  const pA = new Plot(document.getElementById('p1'), { title: 'Coupler force history', xlabel: 'Time (s)', ylabel: 'Force (kN)', xname: 't (s)', xmin: 0, noZero: true });
  const pB = new Plot(document.getElementById('p2'), { title: 'Peak coupler force along the train', xlabel: 'Coupler number (from locomotive)', ylabel: 'Force (kN)', xname: 'coupler', xmin: 0, noZero: true });
  const pC = new Plot(document.getElementById('p3'), { title: 'Speed of first and last vehicle', xlabel: 'Time (s)', ylabel: 'Speed (km/h)', xname: 't (s)', xmin: 0, ymin: 0 });
  let res = null, timer = null, lp, tp = 0, P;
  function params() { const v = c1.v, p = M.defaults(); p.scen = v.scen; p.N = v.N; p.m = v.m; p.remote = Math.min(v.remote, v.N - 1); p.slack = v.slack / 1e3; p.k = v.k * 1e6; p.zeta = v.zeta; p.FL = v.FL * 1e3; p.ab = v.ab; p.tau = v.tau; p.T = v.scen === 'brake' ? 30 : 40; return p; }
  function schedule() { clearTimeout(timer); timer = setTimeout(compute, 150); }
  function compute() {
    P = params(); res = M.run(P, 0.001); tp = 0;
    const N = P.N, ix = [0, Math.floor((N - 2) / 2), N - 2], nm = ['first coupler', 'middle coupler', 'last coupler'], col = ['#003FA5', '#D97706', '#00724D'];
    pA.set(ix.map((c, j) => ({ name: nm[j], x: res.t, y: res.F.map(f => f[c] / 1e3), color: col[j], width: 1.6 })));
    const cs = Array.from({ length: N - 1 }, (_, i) => i + 1);
    pB.set([{ name: 'max draft', x: cs, y: Array.from(res.maxT).map(x => x / 1e3), color: '#003FA5', width: 2.2 }, { name: 'max buff', x: cs, y: Array.from(res.maxC).map(x => -x / 1e3), color: '#B91C1C', width: 2.2 }]); pB.hlines = [{ y: 0, color: '#9FB6D4', dash: [3, 3] }];
    pC.set([{ name: 'locomotive', x: res.t, y: res.vL.map(v => v * 3.6), color: '#003FA5', width: 2 }, { name: 'last vehicle', x: res.t, y: res.vT.map(v => v * 3.6), color: '#D97706', width: 2 }]);
    let mt = 0, mc = 0, it = 0, ic = 0; res.maxT.forEach((x, i) => { if (x > mt) { mt = x; it = i; } }); res.maxC.forEach((x, i) => { if (x > mc) { mc = x; ic = i; } });
    r1.set('mt', (mt / 1e3).toFixed(0)); r1.set('mc', (mc / 1e3).toFixed(0), mc > 600e3 ? 'warn' : ''); r1.set('pt', 'No. ' + (it + 1)); r1.set('pc', mc > 1 ? 'No. ' + (ic + 1) : '-');
    drawHeat();
  }
  function drawHeat() {
    const { ctx, w, h } = UI.fit(cvH), N = P.N - 1, T = res.t.length, padL = 44, padB = 22, pw = w - padL - 12, ph = h - padB - 24;
    let fm = 1; for (const f of res.F) for (let i = 0; i < N; i++) fm = Math.max(fm, Math.abs(f[i]));
    ctx.clearRect(0, 0, w, h);
    const cw = pw / T, chh = ph / N;
    for (let t = 0; t < T; t++) { const f = res.F[t]; for (let i = 0; i < N; i++) { const q = f[i] / fm, a = Math.min(1, Math.abs(q) * 1.1 + (q ? 0.05 : 0)); ctx.fillStyle = q > 0 ? 'rgba(0,63,165,' + a.toFixed(2) + ')' : 'rgba(185,28,28,' + a.toFixed(2) + ')'; if (Math.abs(q) < 1e-4) continue; ctx.fillRect(padL + t * cw, 24 + i * chh, cw + 0.6, chh + 0.6); } }
    ctx.strokeStyle = '#9FB6D4'; ctx.strokeRect(padL, 24, pw, ph);
    D.label(ctx, 'Coupler force map: time (horizontal) against coupler number (vertical). Blue draft, red buff. Full scale ' + (fm / 1e3).toFixed(0) + ' kN.', 12, 14, '#0B1A2E', 'left', 11);
    D.label(ctx, '1', padL - 8, 34, '#6B849E', 'right', 10); D.label(ctx, String(N), padL - 8, 24 + ph, '#6B849E', 'right', 10);
    D.label(ctx, '0 s', padL, h - 6, '#6B849E', 'left', 10); D.label(ctx, res.t[T - 1].toFixed(0) + ' s', padL + pw, h - 6, '#6B849E', 'right', 10);
    drawHeat.geom = { padL, pw, ph, T };
    // cursor
    const x = padL + pw * (tp / res.t[T - 1]); ctx.strokeStyle = '#0B1A2E'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, 24); ctx.lineTo(x, 24 + ph); ctx.stroke();
  }
  let last = 0;
  function drawTrain() {
    if (!res) return; const { ctx, w, h } = UI.fit(cvT), N = P.N, T = res.t.length; tp = (tp + 0.016 * 2.5) % res.t[T - 1]; const ti = Math.min(T - 1, Math.floor(tp / 0.02));
    const f = res.F[ti]; let fm = 1; for (const q of res.F) for (let i = 0; i < N - 1; i++) fm = Math.max(fm, Math.abs(q[i]));
    ctx.clearRect(0, 0, w, h); const cw = (w - 24) / N;
    for (let i = 0; i < N; i++) {
      const x = 12 + i * cw, loco = (i === 0 || i === P.remote);
      ctx.fillStyle = loco ? '#003FA5' : '#DCE6F4'; ctx.strokeStyle = '#003FA5'; ctx.lineWidth = 1; ctx.fillRect(x + 1, 30, cw - 3, 22); ctx.strokeRect(x + 1, 30, cw - 3, 22);
      if (i < N - 1) { const q = f[i] / fm, a = Math.min(1, Math.abs(q) * 1.4); ctx.fillStyle = q > 0 ? 'rgba(0,63,165,' + a + ')' : 'rgba(185,28,28,' + a + ')'; ctx.fillRect(x + cw - 3, 38, 4, 8); }
    }
    ctx.fillStyle = '#4A5F78'; ctx.font = '10.5px Inter,sans-serif'; ctx.textAlign = 'left'; ctx.fillText('t = ' + tp.toFixed(1) + ' s    front speed ' + (res.vL[ti] * 3.6).toFixed(1) + ' km/h    rear speed ' + (res.vT[ti] * 3.6).toFixed(1) + ' km/h', 12, 18);
    ctx.textAlign = 'right'; ctx.fillText('direction of travel  >', w - 12, 18);
    r1.set('tm', tp.toFixed(1)); r1.set('vv', (res.vL[ti] * 3.6).toFixed(0));
    if (performance.now() - last > 120) { last = performance.now(); if (drawHeat.geom) drawHeat(); }
  }
  lp = UI.loop(() => {}, drawTrain, 0.016, 1);
  compute();

  UI.quiz(document.getElementById('quiz1'), [
    { q: 'On a long freight train, applying the brakes by a pneumatic signal that travels from the locomotive produces the highest buff forces:', opts: ['at the rear, where braking begins first', 'toward the front or middle, where the rear vehicles still push forward', 'equally at all couplers', 'only at the locomotive'], a: 1, why: 'The front vehicles slow first, while the unbraked rear vehicles keep moving and run in against them, compressing the couplers (slack run-in). The effect increases with delay per vehicle and train length.' },
    { q: 'A distributed-power locomotive at the middle of the train reduces coupler force mainly because:', opts: ['it is heavier', 'each locomotive pulls only half the train, and the brake signal reaches the rear sooner', 'it reduces the speed', 'it increases slack'], a: 1, why: 'Draft force at the first coupler is proportional to the mass behind it, and the effective train length for brake propagation is halved.' },
    { q: 'Increasing the slack in couplers:', opts: ['lowers the force by providing a longer free travel and raises it because of the higher closing speed', 'always lowers the forces', 'has no effect on dynamics', 'only influences braking distance'], a: 0, why: 'The longer free travel allows cars to build up a higher relative speed before the draft gear engages, which raises the impact; reducing slack and using energy-absorbing draft gear limits the impact.' },
    { q: 'The largest draft forces in starting from standstill commonly occur:', opts: ['at the first coupler only, at constant value', 'at later couplers during the run-out of slack, exceeding the steady value', 'only at high speed', 'only when braking'], a: 1, why: 'As each coupler in turn takes up its slack, the following mass is jerked into motion, and the force exceeds the quasi-static value that a train without slack would show.' }
  ]);
  UI.math();
})();
