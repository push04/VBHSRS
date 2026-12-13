/* analytics.js
   Engineering analysis charts for the HSRS platform (aerodynamics, power balance, vibration,
   wear, mechanical, HVAC). Replaces the former live-telemetry charts, which only repeated the
   numeric readouts already shown in the telemetry strip.

   Depends on globals from index.html: S, lastConsts, lastDyn, computeDynamics, calcCd, Chart.
   Hooks into window._lapUpdateHook (called every animation frame by the platform). */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const G = 9.81;

  /* ------------------------------------------------------------------
     1. HVAC AND AMBIENT INPUTS
     ------------------------------------------------------------------ */
  const H = { Ta: 38, RH: 55, I: 700, pax: 60, Tset: 24, fresh: 12, cap: 32 };
  const HV = {                      // per-car constants (single saloon, chair-car class vehicle)
    UA_opaque: 270 * 0.9,           // W/K, insulated body shell (U = 0.9 W/m2K, 270 m2)
    UA_glass: 14 * 2.7,             // W/K, glazing 14 m2 (U = 2.7)
    glassArea: 14, SHGC: 0.35,      // solar heat gain coefficient of tinted laminated glass
    roofArea: 72, roofAlpha: 0.45, h_out: 25,   // sol-air: dT = alpha * I / h_out
    sens: 75, lat: 55,              // W per passenger (seated, light activity)
    equip: 1500,                    // W lighting, display and socket loads
    fan: 1200,                      // W saloon and condenser fans
    Cth: 650e3,                     // J/K saloon air plus interior thermal mass
    heatCap: 12e3,                  // W electric heating capacity
    vol: 170                        // m3 saloon volume (information only)
  };
  const sat = T => 611.2 * Math.exp(17.62 * T / (243.12 + T));                  // Pa, Magnus
  const hum = (T, RH) => { const pw = RH / 100 * sat(T); return 0.622 * pw / (101325 - pw); };
  const enth = (T, w) => 1.006 * T + w * (2501 + 1.86 * T);                      // kJ/kg dry air

  function hvacLoad(Tin) {
    const solarGlass = HV.glassArea * HV.SHGC * H.I;
    const dTsa = HV.roofAlpha * H.I / HV.h_out;
    const solarRoof = HV.UA_opaque * (HV.roofArea / 270) * dTsa;
    const cond = (HV.UA_opaque + HV.UA_glass) * (H.Ta - Tin);
    const paxS = H.pax * HV.sens, paxL = H.pax * HV.lat;
    const mdot = H.pax * H.fresh / 3600 * 1.15;                                  // kg/s outdoor air
    const wo = hum(H.Ta, H.RH), wi = hum(Tin, 50);
    const faS = mdot * 1.006e3 * (H.Ta - Tin);
    const faL = mdot * (wo - wi) * 2501e3;
    return { solarGlass, solarRoof, cond, paxS, paxL, faS, faL, equip: HV.equip, total: solarGlass + solarRoof + cond + paxS + paxL + faS + faL + HV.equip };
  }
  const capCool = () => Math.max(0.2, H.cap * 1000 * (1 - 0.012 * (H.Ta - 35)));          // W thermal, derates with ambient
  const COP = () => Math.max(1.2, 2.8 * (1 - 0.025 * (H.Ta - 35)));
  function hvacPullDown() {
    const dt = 10, N = 360, t = [], T = [], P = [], Q = [];
    let Tin = Math.max(H.Ta + 6, H.Tset);
    if (H.Ta < H.Tset - 2) Tin = H.Ta + 3;
    for (let i = 0; i <= N; i++) {
      const L = hvacLoad(Tin).total;
      const err = Tin - H.Tset;
      const demand = err / 1.5 * capCool();                                         // proportional band 1.5 K
      const q = Math.max(-HV.heatCap, Math.min(capCool(), demand));
      const pe = (q >= 0 ? q / COP() : -q / 1.0) + (Math.abs(q) > 1 ? HV.fan : HV.fan * 0.4);
      t.push(i * dt / 60); T.push(Tin); P.push(pe / 1000); Q.push(q / 1000);
      Tin += (L - q) * dt / HV.Cth;
    }
    return { t, T, P, Q };
  }

  /* ------------------------------------------------------------------
     2. PHYSICS HELPERS (consistent with computeDynamics in index.html)
     ------------------------------------------------------------------ */
  function aeroForces(v) {
    const L = S.coaches * 25, per = 2.1 * Math.sqrt(Math.PI * S.af), Aw = per * L;
    const Re = Math.max(v * L / 1.5e-5, 10), Cf = 0.455 / Math.pow(Math.log10(Re), 2.58);
    const Cdn = calcCd(S.nose), Cdt = Cdn * 0.5, nb = S.coaches * 2;
    const Cdb = 0.25 * (S.skirt ? 0.85 : 1), Cdp = 0.35 * (S.skirt ? 0.75 : 1);
    const q = 0.5 * S.rho * v * v;
    const o = { nose: q * Cdn * S.af, tail: q * Cdt * S.af, skin: q * Cf * Aw, bogie: q * Cdb * nb * 0.5, panto: q * Cdp * 2 * 0.12, tunnel: 0 };
    if (S.tunnel) { const b = S.af / S.tX; o.tunnel = q * (Math.pow(1 / (1 - b), 2) - 1) * S.af; }
    o.roll = lastConsts.A_davis + lastConsts.B_davis * v;
    o.aero = o.nose + o.tail + o.skin + o.bogie + o.panto;
    return o;
  }
  function tunnelDP(v, At) { const b = S.af / At; return 0.5 * S.rho * v * v * (Math.pow(1 / (1 - b), 2) - 1) / 1000; }   // kPa

  /** Wheel tread wear (Archard, per wheel contact): radial wear depth per 1000 km in micrometres at steady speed v (m/s) */
  function wearDepthPer1000km(dyn) {
    const Hc = 2 * (S.hardness || 320) * (S.railHard || 370) / ((S.hardness || 320) + (S.railHard || 370));
    const Hp = Hc * 9.8e6, K = (S.kwear || 1.5) * 1e-4;
    const volPerM = K * dyn.Tgamma / Hp;                                 // m3 per metre of running
    const Rw = S.wheel / 2000, band = 0.040;                             // wear band width on tread (m)
    const depthPerM = volPerM / (2 * Math.PI * Rw * band);               // m radial per m
    return depthPerM * 1000e3 * 1e6;                                     // um per 1000 km
  }
  /** Dynamics at steady cruise (traction balances resistance) for speed v, without disturbing the live notch settings */
  function cruiseDyn(v) {
    const t0 = S.teNotch, b0 = S.beNotch;
    S.beNotch = 0; S.teNotch = 1; let d = computeDynamics(v, lastConsts);
    const n = Math.min(1, Math.max(0, d.R_total / Math.max(d.TE, 1)));
    S.teNotch = n; d = computeDynamics(v, lastConsts);
    S.teNotch = t0; S.beNotch = b0; return d;
  }
  /** Sperling spectral contributions Wz_i(f) for the present speed and track grade (same model as computeDynamics) */
  function rideSpectrum(v) {
    const C = lastConsts, wn = Math.sqrt((S.ks * 1e6) / (C.totalMass_kg / S.coaches)), zeta = 0.25;
    const A = [0.5e-6, 2e-6, 5e-6, 15e-6][S.tq - 1], df = 0.2, f = [], wz = [];
    for (let x = 0.4; x <= 40; x += df) {
      const om = 2 * Math.PI * x, r = om / wn, TF = 1 / (Math.pow(1 - r * r, 2) + Math.pow(2 * zeta * r, 2));
      const ns = x / Math.max(v, 1), psd = A / Math.max(ns * ns, 1e-4), brms = Math.sqrt(psd * TF * df), bpk = brms * Math.SQRT2 * 100;
      let B = 0; if (x >= 0.5 && x < 5) B = 0.2 * x; else if (x >= 5 && x <= 6) B = 1; else if (x > 6) B = Math.max(0.1, 1 - 0.02 * (x - 6)); else B = 0.1;
      f.push(x); wz.push(0.896 * Math.pow(bpk * B, 0.3));
    }
    return { f, wz, fn: wn / 2 / Math.PI };
  }

  /* ------------------------------------------------------------------
     3. CHART DEFINITIONS
     ------------------------------------------------------------------ */
  const CH = { right: {}, lap: {} };      // chart instances by key and surface
  const txtFont = { family: 'JetBrains Mono, monospace', size: 9 };
  function baseOpts(xTitle, yTitle, o) {
    o = o || {};
    return {
      animation: false, responsive: true, maintainAspectRatio: false, parsing: false, normalized: true,
      interaction: { mode: 'nearest', intersect: false, axis: 'x' },
      plugins: {
        legend: { display: true, position: 'top', align: 'end', labels: { boxWidth: 10, boxHeight: 2, font: { size: 9, family: 'Inter, sans-serif' }, padding: 6, filter: it => !String(it.text).startsWith('_') && !(it.text === 'Tunnel' && it.hidden) } },
        tooltip: { enabled: true, bodyFont: { size: 10 }, titleFont: { size: 10 }, callbacks: o.tooltip || {} }
      },
      scales: {
        x: Object.assign({ type: o.xType || 'linear', min: o.xmin, max: o.xmax, title: { display: true, text: xTitle, font: { size: 9 } }, ticks: { font: txtFont, maxTicksLimit: 8, maxRotation: 0, autoSkip: true }, grid: { color: 'rgba(0,0,0,0.05)' } }, o.x || {}),
        y: Object.assign({ type: o.yType || 'linear', min: o.ymin, max: o.ymax, title: { display: true, text: yTitle, font: { size: 9 } }, ticks: { font: txtFont, maxTicksLimit: 6 }, grid: { color: 'rgba(0,0,0,0.05)' } }, o.y || {})
      }
    };
  }
  const L = (label, color, extra) => Object.assign({ type: 'line', label, data: [], borderColor: color, backgroundColor: color, borderWidth: 1.6, pointRadius: 0, tension: 0, fill: false }, extra || {});
  const MARK = (color, label) => ({ type: 'scatter', label: label || '_marker', data: [], borderColor: color, backgroundColor: color, pointRadius: 5, pointHoverRadius: 5, showLine: false });
  const pts = (xs, ys) => { const o = new Array(xs.length); for (let i = 0; i < xs.length; i++) o[i] = { x: xs[i], y: ys[i] }; return o; };

  const DEFS = [
    { key: 'drag', title: 'Running Resistance (kN)', tag: 'AERODYNAMICS', build: () => ({
        type: 'line', data: { datasets: [L('Rolling / mechanical', '#7C8DA6', { borderWidth: 2 }), L('Aerodynamic', '#D97706', { borderWidth: 2 }), L('Total', '#003FA5', { borderWidth: 2.4 }), MARK('#0B1A2E', 'Operating point')] },
        options: baseOpts('Speed (km/h)', 'Resistance (kN)', { xmin: 0, xmax: 400, ymin: 0 }) }) },
    { key: 'power', title: 'Traction Power and Resistance Power (MW)', tag: 'MECHANICAL', build: () => ({
        type: 'line', data: { datasets: [L('Traction power', '#003FA5', { borderWidth: 2.2 }), L('Resistance + grade power', '#D97706', { borderWidth: 2 })] },
        options: baseOpts('Time (s)', 'Power (MW)', {}) }) },
    { key: 'campbell', title: 'Kinematic Hunting Frequency vs Speed (Hz)', tag: 'VIBRATION', build: () => ({
        type: 'line', data: { datasets: [L('Hunting frequency', '#B91C1C', { borderWidth: 2.2 }), MARK('#0B1A2E', 'Operating point')] },
        options: baseOpts('Speed (km/h)', 'Frequency (Hz)', { xmin: 0, xmax: 400, ymin: 0 }) }) },
    { key: 'ride', title: 'Ride Index Contribution by Frequency', tag: 'VIBRATION', build: () => ({
        type: 'line', data: { datasets: [L('Wz contribution', '#003FA5', { borderWidth: 2.2 }), L('Wz = 2.5 limit', '#B91C1C', { borderDash: [4, 3] })] },
        options: baseOpts('Frequency (Hz)', 'Wz contribution', { xType: 'logarithmic', xmin: 0.4, xmax: 40, ymin: 0 }) }) },
    { key: 'wear', title: 'Wheel Tread Wear vs Speed (Archard)', tag: 'WEAR', build: () => ({
        type: 'line', data: { datasets: [L('Radial wear (µm per 1000 km)', '#4E342E', { borderWidth: 2 }), MARK('#B91C1C', 'Operating point')] },
        options: baseOpts('Cruise speed (km/h)', 'Radial wear (µm / 1000 km)', { xmin: 40, xmax: 400, ymin: 0 }) }) },
    { key: 'adh', title: 'Adhesion Utilisation (%)', tag: 'MECHANICAL', build: () => ({
        type: 'line', data: { datasets: [L('Utilisation', '#003FA5', { borderWidth: 2.2 }), L('Limit 100 %', '#B91C1C', { borderDash: [5, 3] })] },
        options: baseOpts('Time (s)', 'Utilisation of available adhesion (%)', { ymin: 0, ymax: 110 }) }) },
    { key: 'motor', title: 'Traction Motor Winding Temperature (°C)', tag: 'MECHANICAL', build: () => ({
        type: 'line', data: { datasets: [L('Winding temperature', '#B91C1C', { borderWidth: 2.2 }), L('Class F limit 155 °C', '#D97706', { borderDash: [5, 3] })] },
        options: baseOpts('Time (s)  [thermal state integrated at x20 time compression]', 'Temperature (°C)', { ymin: 0, ymax: 200 }) }) },
    { key: 'tunnel', title: 'Tunnel Pressure Rise vs Speed (kPa)', tag: 'AERODYNAMICS', build: () => ({
        type: 'line', data: { datasets: [L('Pressure rise', '#003FA5', { borderWidth: 2.2 }), L('Reference 10 kPa', '#B91C1C', { borderDash: [5, 3] }), MARK('#0B1A2E', 'Operating point')] },
        options: baseOpts('Speed (km/h)', 'Pressure rise (kPa)', { xmin: 0, xmax: 400, ymin: 0 }) }) },
    { key: 'hvac', title: 'Saloon Heat Load Breakdown (kW per car)', tag: 'HVAC', build: () => ({
        type: 'bar', data: { labels: [], datasets: [{ label: 'Load', data: [], backgroundColor: [], borderWidth: 0 }] },
        options: Object.assign(baseOpts('Heat load (kW)', '', { x: { type: 'linear' }, y: { type: 'category', title: { display: false }, ticks: { font: { size: 9 }, autoSkip: false } } }), { indexAxis: 'y', parsing: true, plugins: { legend: { display: false }, tooltip: { enabled: true } } }) }) },
    { key: 'pull', title: 'Saloon Temperature Pull-down (°C)', tag: 'HVAC', build: () => ({
        type: 'line', data: { datasets: [L('Saloon temperature', '#003FA5', { borderWidth: 2.2 }), L('Setpoint', '#00724D', { borderDash: [5, 3] })] },
        options: baseOpts('Time from start (min)', 'Saloon temperature (°C)', {}) }) }
  ];

  /* ------------------------------------------------------------------
     4. UPDATE LOGIC
     ------------------------------------------------------------------ */
  const hist = { t: [], tr: [], aero: [], roll: [], grade: [], brake: [], inert: [], util: [], motor: [] };
  const MAXH = 150;
  let motorT = 30, tPrev = 0, tAcc = 0, lastX = 0, lastStatic = '', lastStaticT = 0, lastTick = 0;
  const TC = 20;                        // thermal time compression for the slow motor state

  function each(key, fn) { ['right', 'lap'].forEach(s => { const c = CH[s][key]; if (c) fn(c); }); }

  function updateStatic(force) {
    if (!lastConsts) return;
    const sig = JSON.stringify([S.coaches, S.mass, S.mcRatio, S.power, S.nose, S.af, S.rho, S.skirt, S.tunnel, S.tX, S.wheel, S.conic, S.ks, S.tq, S.hardness, S.railHard, S.kwear, S.mu_base, S.yaw, H]);
    const now = performance.now();
    if (!force && sig === lastStatic) return;
    if (!force && now - lastStaticT < 250) return;       // limit rebuild rate while a slider is dragged
    lastStatic = sig; lastStaticT = now;

    // 1) resistance
    const vk = [], rr = [], aa = [];
    for (let k = 0; k <= 400; k += 10) { const f = aeroForces(k / 3.6); vk.push(k); rr.push(f.roll / 1000); aa.push((f.aero + f.tunnel) / 1000); }
    each('drag', c => { const d = c.data.datasets; d[0].data = pts(vk, rr); d[1].data = pts(vk, aa); d[2].data = pts(vk, rr.map((x, i) => x + aa[i])); c.update('none'); });
    // 2) hunting frequency
    const Dw = S.wheel / 1000, Lk = 2 * Math.PI * Math.sqrt((Dw / 2) * 0.7175 / S.conic);
    each('campbell', c => { c.data.datasets[0].data = pts(vk, vk.map(x => x / 3.6 / Lk)); c.update('none'); });
    // 3) wear vs speed
    const wv = [], wy = [];
    for (let k = 40; k <= 400; k += 20) { wv.push(k); wy.push(wearDepthPer1000km(cruiseDyn(k / 3.6))); }
    each('wear', c => { c.data.datasets[0].data = pts(wv, wy); c.update('none'); });
    // 4) tunnel
    const tv = vk.filter(x => x > 0);
    each('tunnel', c => { const d = c.data.datasets; d[0].data = pts(tv, tv.map(x => tunnelDP(x / 3.6, S.tX))); d[1].data = [{ x: 0, y: 10 }, { x: 400, y: 10 }]; c.update('none'); });
    // 5) hvac load breakdown and pull-down
    const ld = hvacLoad(H.Tset), cap = capCool() / 1000, pe = ld.total / 1000 / COP();
    const items = [['Solar through glazing', ld.solarGlass], ['Solar on roof (sol-air)', ld.solarRoof], ['Shell conduction', ld.cond], ['Passengers, sensible', ld.paxS], ['Passengers, latent', ld.paxL], ['Fresh air, sensible', ld.faS], ['Fresh air, latent', ld.faL], ['Lighting and equipment', ld.equip], ['TOTAL LOAD', ld.total], ['Cooling capacity at ambient', capCool()]];
    each('hvac', c => {
      c.data.labels = items.map(i => i[0]); const ds = c.data.datasets[0];
      ds.data = items.map(i => +(i[1] / 1000).toFixed(2)); ds.backgroundColor = items.map((i, k) => k === 8 ? '#003FA5' : k === 9 ? (ld.total > capCool() ? '#B91C1C' : '#00724D') : '#9FB6D4');
      c.update('none');
    });
    const pd = hvacPullDown();
    each('pull', c => { const d = c.data.datasets; d[0].data = pts(pd.t, pd.T); d[1].data = [{ x: 0, y: H.Tset }, { x: 60, y: H.Tset }]; c.update('none'); });
    const note = $('hvac-note');
    if (note) {
      const tz = pd.T.findIndex(x => x <= H.Tset + 1.5);
      note.innerHTML = 'Total load <b>' + (ld.total / 1000).toFixed(1) + ' kW</b> against capacity <b>' + cap.toFixed(1) + ' kW</b> at ' + H.Ta + ' °C ambient (' + (ld.total > capCool() ? '<span style="color:#B91C1C">undersized</span>' : 'adequate') + '). COP ' + COP().toFixed(2) + ', steady electrical power ' + pe.toFixed(1) + ' kW per car. ' + (H.Ta < H.Tset ? '' : (tz >= 0 ? 'Saloon reaches setpoint + 1.5 K after ' + pd.t[tz].toFixed(0) + ' min.' : 'Setpoint not reached within 60 min.'));
    }
  }

  function updateLive(dyn, now) {
    if (!lastConsts || !dyn) return;
    // reset detection
    if (S.x_m + 1 < lastX || (S.v_ms === 0 && S.x_m === 0 && hist.t.length > 5 && lastX > 0)) resetHist();
    lastX = S.x_m;
    const dtw = Math.min(0.1, Math.max(0, (now - tPrev) / 1000)); tPrev = now;
    // thermal state at every frame
    if (dtw > 0) {
      const C = lastConsts, nMot = Math.round(S.coaches * (S.mcRatio / 100)) * 4, Pm = S.power * 1000;
      const TEc = C.P_max_W / 33.3, i = Math.min(2, (Math.abs(dyn.TE) + 0.5 * Math.abs(dyn.BE)) / TEc);
      const Ploss = nMot * (0.045 * Pm * i * i + 0.015 * Pm * Math.pow(S.v_ms / 60, 1.3));
      const Gth = nMot * (0.2 * S.power + 0.008 * S.power * S.v_ms) * 1.0, Cth = nMot * 850 * S.power;
      motorT += (Ploss - Gth * (motorT - H.Ta)) / Cth * dtw * TC;
      motorT = Math.max(H.Ta, motorT);
    }
    // marker updates at frame rate (cheap)
    const vk = dyn.v_kmh;
    const f = aeroForces(S.v_ms);
    each('drag', c => { c.data.datasets[3].data = [{ x: vk, y: (f.roll + f.aero + f.tunnel) / 1000 }]; });
    each('wear', c => { c.data.datasets[1].data = vk >= 40 ? [{ x: vk, y: wearDepthPer1000km(cruiseDyn(S.v_ms)) }] : []; });
    each('tunnel', c => { c.data.datasets[2].data = [{ x: vk, y: tunnelDP(S.v_ms, S.tX) }]; });
    each('campbell', c => { const Dw = S.wheel / 1000, Lk = 2 * Math.PI * Math.sqrt((Dw / 2) * 0.7175 / S.conic); c.data.datasets[1].data = [{ x: vk, y: S.v_ms / Lk }]; });

    if (now - lastTick < 1000) return;
    lastTick = now;
    // time series at 1 Hz
    const tt = hist.t.length ? hist.t[hist.t.length - 1] + 1 : 0;
    const v = S.v_ms, push = (a, x) => { a.push(x); if (a.length > MAXH) a.shift(); };
    const Rg = lastConsts.totalMass_kg * G * (S.grade / 1000);
    push(hist.t, tt);
    push(hist.tr, dyn.TE * v / 1e6); push(hist.aero, f.aero * v / 1e6 + f.tunnel * v / 1e6); push(hist.roll, f.roll * v / 1e6); push(hist.grade, Rg * v / 1e6);
    push(hist.brake, -dyn.BE * v / 1e6); push(hist.inert, lastConsts.totalMass_kg * lastConsts.lambda * dyn.a * v / 1e6);
    push(hist.util, dyn.F_adh > 0 ? Math.min(150, Math.abs(dyn.TE - dyn.BE) / dyn.F_adh * 100) : 0); push(hist.motor, motorT);
    const ser = a => pts(hist.t, a), x0 = hist.t[0], x1 = Math.max(hist.t[hist.t.length - 1], 60);
    each('power', c => { const d = c.data.datasets; d[0].data = ser(hist.tr); d[1].data = ser(hist.aero.map((x, i) => x + hist.roll[i] + hist.grade[i])); c.options.scales.x.min = x0; c.options.scales.x.max = x1; });
    each('adh', c => { const d = c.data.datasets; d[0].data = ser(hist.util); d[1].data = [{ x: x0, y: 100 }, { x: x1, y: 100 }]; c.options.scales.x.min = x0; c.options.scales.x.max = x1; });
    each('motor', c => { const d = c.data.datasets; d[0].data = ser(hist.motor); d[1].data = [{ x: x0, y: 155 }, { x: x1, y: 155 }]; c.options.scales.x.min = x0; c.options.scales.x.max = x1; c.options.scales.y.max = Math.max(200, Math.ceil(motorT / 20) * 20 + 20); });
    // ride spectrum
    const rs = rideSpectrum(Math.max(v, 1));
    each('ride', c => { const d = c.data.datasets; d[0].data = pts(rs.f, rs.wz); const ym = Math.max(2.8, ...rs.wz) * 1.1; d[1].data = [{ x: 0.4, y: 2.5 }, { x: 40, y: 2.5 }]; c.options.scales.y.max = ym; });
    ['right', 'lap'].forEach(s => Object.values(CH[s]).forEach(c => c && c.update('none')));
  }
  function resetHist() { for (const k in hist) hist[k].length = 0; motorT = Math.max(H.Ta, 30); }

  /* ------------------------------------------------------------------
     5. DOM: chart blocks and HVAC controls
     ------------------------------------------------------------------ */
  function buildBlocks() {
    const host = $('graph-area');
    if (host) {
      host.innerHTML = DEFS.map((d, i) => '<div class="chart-block" id="cb' + i + '"><div class="chart-hdr"><div class="chart-hdr-left"><span class="chart-num">' + String(i + 1).padStart(2, '0') + '</span>' + d.title + ' <span class="an-tag">' + d.tag + '</span></div><button class="chart-expand-btn" onclick="expandChart(\'cb' + i + '\')"> EXPAND</button></div><div class="chart-body"><canvas id="nr-' + d.key + '"></canvas></div></div>').join('') +
        '<div class="an-note" id="hvac-note"></div>';
    }
    const lap = document.querySelector('#lap-live .lap-chart-grid');
    if (lap) lap.innerHTML = DEFS.map(d => '<div class="lap-cc"><div class="lap-cc-hdr"><span>' + d.title + ' <span class="an-tag">' + d.tag + '</span></span></div><canvas id="nl-' + d.key + '"></canvas></div>').join('');
    DEFS.forEach(d => {
      const a = $('nr-' + d.key), b = $('nl-' + d.key);
      if (a) CH.right[d.key] = new Chart(a.getContext('2d'), d.build());
      if (b) CH.lap[d.key] = new Chart(b.getContext('2d'), d.build());
    });
  }
  function buildHvacControls() {
    const sects = [...document.querySelectorAll('#left .sect')];
    const target = sects.find(s => /Infrastructure/.test(s.textContent));
    if (!target) return;
    const defs = [
      ['Ta', 'Outdoor temperature', 0, 48, 1, '°C'], ['RH', 'Outdoor relative humidity', 20, 95, 5, '%'], ['I', 'Solar irradiance', 0, 1000, 50, 'W/m²'],
      ['pax', 'Passengers per car', 0, 90, 5, ''], ['Tset', 'Saloon setpoint', 20, 28, 0.5, '°C'], ['fresh', 'Fresh air per passenger', 6, 30, 1, 'm³/h'], ['cap', 'HVAC rated capacity per car', 15, 50, 1, 'kW']
    ];
    const sec = document.createElement('div'); sec.className = 'sect';
    sec.innerHTML = '<div class="sect-hdr open" onclick="this.classList.toggle(\'open\');this.nextElementSibling.style.display=this.classList.contains(\'open\')?\'block\':\'none\'">HVAC &amp; Cabin Environment<span class="arr">&#9656;</span></div><div class="sect-body">' +
      defs.map(d => '<div class="ctrl"><div class="ctrl-row"><span class="ctrl-name">' + d[1] + '</span><span class="ctrl-val" id="hv-' + d[0] + '-v">' + H[d[0]] + (d[5] ? ' ' + d[5] : '') + '</span></div><input type="range" id="hv-' + d[0] + '" min="' + d[2] + '" max="' + d[3] + '" step="' + d[4] + '" value="' + H[d[0]] + '"></div>').join('') +
      '<div class="ctrl-sub">Drives the heat-load breakdown, pull-down and motor-cooling ambient. Per-car loads follow EN 14750 practice (indicative).</div></div>';
    target.parentNode.insertBefore(sec, target);
    defs.forEach(d => {
      const el = $('hv-' + d[0]); if (!el) return;
      el.addEventListener('input', () => { H[d[0]] = parseFloat(el.value); $('hv-' + d[0] + '-v').textContent = H[d[0]] + (d[5] ? ' ' + d[5] : ''); const pct = ((el.value - el.min) / (el.max - el.min) * 100).toFixed(1) + '%'; el.style.setProperty('--slider-pct', pct); updateStatic(false); });
      const pct = ((el.value - el.min) / (el.max - el.min) * 100).toFixed(1) + '%'; el.style.setProperty('--slider-pct', pct);
    });
  }
  function addStyles() {
    const st = document.createElement('style');
    st.textContent = '.an-tag{font-size:8px;font-weight:600;letter-spacing:.08em;color:#6B849E;border:1px solid #C8D4E8;padding:0 4px;margin-left:6px;border-radius:2px;vertical-align:1px}' +
      '.an-note{font-size:11px;color:#3A5270;padding:8px 10px;border:1px solid #DDE4EF;background:#fff;margin-top:2px;line-height:1.5}' +
      '.chart-body{height:210px}.chart-block.expanded .chart-body{height:calc(100% - 38px)}' +
      '.lap-cc canvas{height:240px !important}';
    document.head.appendChild(st);
  }


  /* ------------------------------------------------------------------
     7. LIVE OPERATING-POINT CURSOR for the parametric lab charts
        (charts drawn against speed, creepage, conicity, wheel size, ...)
     ------------------------------------------------------------------ */
  const CUR = {
    speed: () => S.v_ms * 3.6, creep: () => (lastDyn ? lastDyn.creepage * 100 : 0), conic: () => S.conic,
    wheel: () => S.wheel, yaw: () => S.yaw, axle: () => (lastConsts ? lastConsts.totalMass_kg / (S.coaches * 4) / 1000 : 0)
  };
  const UNIT = { speed: 'km/h', creep: '%', conic: '', wheel: 'mm', yaw: 'MN/m', axle: 't' };
  const CMAP = {
    c0: 'speed', c1: 'speed', c2: 'creep', c3: 'conic', c4: 'speed', c5: 'speed', c6: 'speed', c9: 'speed',
    rwc0: 'wheel', rwc1: 'axle', rwc2: 'wheel', rwc3: 'creep', rwc4: 'speed', rwc5: 'speed', rwc6: 'speed', rwc8: 'conic', rwc9: 'yaw', rwc11: 'speed', rwc12: 'speed', rwc14: 'axle', rwc15: 'speed', rwc16: 'wheel',
    'bac-force': 'speed', 'bac-decel': 'speed', 'bac-dist': 'speed', 'bac-blend': 'speed', 'bac-regen': 'speed', 'bac-eddy': 'speed', 'bac-energy': 'speed',
    'vac-az': 'speed', 'vac-ay': 'speed', 'vac-jerk': 'speed', 'bac-bearing': 'speed'
  };
  const cursorPlugin = {
    id: 'opCursor',
    afterDatasetsDraw(chart) {
      const kind = CMAP[chart.canvas && chart.canvas.id]; if (!kind || !lastConsts) return;
      const sx = chart.scales && chart.scales.x; if (!sx) return;
      let val = CUR[kind](), px;
      if (sx.type === 'category') {
        const lab = (chart.data.labels || []).map(Number); if (lab.length < 2 || lab.some(isNaN)) return;
        if (kind === 'wheel' && lab[lab.length - 1] < 10) val /= 1000;
        const lo = Math.min(lab[0], lab[lab.length - 1]), hi = Math.max(lab[0], lab[lab.length - 1]); if (val < lo || val > hi) return;
        let k = 0; while (k < lab.length - 2 && lab[k + 1] < val) k++;
        const f = (val - lab[k]) / ((lab[k + 1] - lab[k]) || 1); px = sx.getPixelForValue(k + f);
      } else { if (val < sx.min || val > sx.max) return; px = sx.getPixelForValue(val); }
      const a = chart.chartArea, ctx = chart.ctx; if (!isFinite(px)) return;
      ctx.save(); ctx.strokeStyle = '#0B1A2E'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke(); ctx.setLineDash([]);
      const txt = 'now ' + (kind === 'conic' ? val.toFixed(2) : val.toFixed(kind === 'creep' ? 2 : 0)) + ' ' + UNIT[kind]; ctx.font = '600 9px Inter, sans-serif';
      const w = ctx.measureText(txt).width + 8, bx = Math.min(Math.max(px - w / 2, a.left), a.right - w);
      ctx.fillStyle = '#0B1A2E'; ctx.fillRect(bx, a.top + 2, w, 13); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText(txt, bx + 4, a.top + 12); ctx.restore();
    }
  };
  function startCursor() {
    if (!window.Chart || !Chart.register) return;
    Chart.register(cursorPlugin);
    setInterval(() => {
      if (document.hidden || !lastConsts) return;
      const inst = Chart.instances ? Object.values(Chart.instances) : [];
      inst.forEach(c => { if (c && c.canvas && CMAP[c.canvas.id] && c.canvas.offsetParent !== null) { try { c.draw(); } catch (e) { } } });
    }, 400);
  }

  /* ------------------------------------------------------------------
     6. START
     ------------------------------------------------------------------ */
  function start() {
    addStyles(); buildHvacControls(); buildBlocks(); startCursor();
    const prev = window._lapUpdateHook;
    window._lapUpdateHook = function (dyn, now) { if (prev) prev(dyn, now); try { updateLive(dyn, now); updateStatic(false); } catch (e) { if (!window._anWarned) { console.warn('analytics:', e); window._anWarned = true; } } };
    const kick = () => { if (typeof lastConsts !== 'undefined' && lastConsts) { updateStatic(true); lastTick = 0; } else setTimeout(kick, 300); };
    kick();
    const rb = $('sbReset'); if (rb) rb.addEventListener('click', () => setTimeout(resetHist, 0));
    window._analytics = { H, hvacLoad, hvacPullDown, aeroForces, wearDepthPer1000km, charts: CH };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* ------------------------------------------------------------------
   8. LIVE TRAJECTORY CHARTS (Brake Lab and Vibration tabs)
   Replace the time-series plots that only repeated the numeric readouts.
   ------------------------------------------------------------------ */
(function () {
  'use strict';
  const num = id => { const e = document.getElementById(id); if (!e) return NaN; const m = /-?\d+(\.\d+)?/.exec(e.textContent.replace(',', '')); return m ? parseFloat(m[0]) : NaN; };
  const W = { b1: null, b2: null, v1: null, v2: null };
  const H = { tr: [], E: { regen: 0, disc: 0, eddy: 0, mech: 0 }, ay: [], roll: [], last: 0, lastX: -1 };
  const opts = (xl, yl) => ({
    animation: { duration: 0 }, responsive: true, maintainAspectRatio: false, parsing: false,
    plugins: { legend: { labels: { boxWidth: 10, font: { size: 9 } } } },
    scales: { x: { type: 'linear', title: { display: true, text: xl, font: { size: 9 } }, ticks: { font: { size: 9 } } }, y: { title: { display: true, text: yl, font: { size: 9 } }, ticks: { font: { size: 9 } } } }
  });
  function make(id, o, sets) { const el = document.getElementById(id); if (!el || !window.Chart) return null; return new Chart(el.getContext('2d'), { type: 'scatter', data: { datasets: sets }, options: o }); }
  const ds = (label, color, line, extra) => Object.assign({ label, data: [], borderColor: color, backgroundColor: color, showLine: line, pointRadius: line ? 0 : 2, borderWidth: 1.6, tension: 0 }, extra || {});
  function build() {
    if (W.b1 || !document.getElementById('an-b1')) return;
    W.b1 = make('an-b1', opts('Distance (km)', 'Speed (km/h)'), [ds('trajectory', '#003FA5', true), ds('stop curve at present deceleration', '#B91C1C', true, { borderDash: [5, 4] })]);
    const o2 = opts('System', 'Energy (kWh)'); o2.scales.x.type = 'category';
    W.b2 = (function () { const el = document.getElementById('an-b2'); return el && window.Chart ? new Chart(el.getContext('2d'), { type: 'bar', data: { labels: ['Regenerative', 'Disc', 'Eddy current', 'Mechanical'], datasets: [{ label: 'dissipated or recovered', data: [0, 0, 0, 0], backgroundColor: ['#00724D', '#003FA5', '#D97706', '#6B849E'] }] }, options: { animation: { duration: 0 }, responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { title: { display: true, text: 'Energy (kWh)', font: { size: 9 } }, ticks: { font: { size: 9 } } }, x: { ticks: { font: { size: 9 } } } } } }) : null; })();
    const l = ds('last 60 s', '#003FA5', true, { borderWidth: 1 }), now = ds('now', '#B91C1C', false, { pointRadius: 5 });
    W.v1 = make('an-v1', opts('Lateral acceleration ay (m/s²)', 'Vertical acceleration az (m/s²)'), [l, now]);
    const l2 = ds('last 60 s', '#00724D', true, { borderWidth: 1 }), now2 = ds('now', '#B91C1C', false, { pointRadius: 5 });
    W.v2 = make('an-v2', opts('Roll (mrad)', 'Pitch (mrad)'), [l2, now2]);
  }
  function tick() {
    if (document.hidden || typeof S === 'undefined') return; build();
    const t = performance.now(), dt = (t - H.last) / 1000; H.last = t; if (dt > 1) return;
    const v = S.v_ms * 3.6, x = S.x_m / 1000;
    if (x < H.lastX - 0.01) { H.tr = []; H.E = { regen: 0, disc: 0, eddy: 0, mech: 0 }; }
    H.lastX = x;
    const vis = id => { const e = document.getElementById(id); return e && e.offsetParent !== null; };
    // brake energy: force (kN) x speed (m/s) x dt, converted to kWh (live clock, no time compression)
    const f = { regen: num('bk-f-regen'), disc: num('bk-f-disc'), eddy: num('bk-f-eddy'), mech: num('bk-f-mech') };
    if (S.beNotch > 0) for (const k in f) if (isFinite(f[k]) && f[k] > 0) H.E[k] += f[k] * S.v_ms * dt / 3600;
    if (vis('an-b1')) {
      if (!H.tr.length || x - H.tr[H.tr.length - 1].x > 0.005 || H.tr.length === 0) H.tr.push({ x, y: v }); if (H.tr.length > 600) H.tr.shift();
      const a = num('bk-decel'), curve = []; if (isFinite(a) && a > 0.05 && v > 5) { const v0 = S.v_ms; for (let k = 0; k <= 20; k++) { const vv = v0 * (1 - k / 20); curve.push({ x: x + (v0 * v0 - vv * vv) / (2 * a) / 1000, y: vv * 3.6 }); } }
      W.b1.data.datasets[0].data = H.tr; W.b1.data.datasets[1].data = curve; W.b1.update('none');
    }
    if (vis('an-b2')) { W.b2.data.datasets[0].data = [H.E.regen, H.E.disc, H.E.eddy, H.E.mech]; W.b2.update('none'); }
    if (vis('an-v1')) {
      const ay = num('vk-ay'), az = num('vk-az'), r = num('vk-roll'), p = num('vk-pitch');
      if (isFinite(ay) && isFinite(az)) { H.ay.push({ x: ay, y: az }); if (H.ay.length > 300) H.ay.shift(); W.v1.data.datasets[0].data = H.ay; W.v1.data.datasets[1].data = [H.ay[H.ay.length - 1]]; W.v1.update('none'); }
      if (isFinite(r) && isFinite(p)) { H.roll.push({ x: r, y: p }); if (H.roll.length > 300) H.roll.shift(); W.v2.data.datasets[0].data = H.roll; W.v2.data.datasets[1].data = [H.roll[H.roll.length - 1]]; W.v2.update('none'); }
    }
  }
  H.last = performance.now(); setInterval(tick, 200);
})();

/* ------------------------------------------------------------------
   9. EXPAND CONTROL FOR EVERY CHART CARD
   Adds the same EXPAND / CLOSE control used elsewhere to any chart card that lacks it.
   ------------------------------------------------------------------ */
(function () {
  'use strict';
  let uid = 0;
  function resize(card) { const cv = card.querySelector('canvas'); const ch = cv && window.Chart && Chart.getChart ? Chart.getChart(cv) : null; if (ch) ch.resize(); }
  window.anExpand = function (btn) {
    const card = btn.closest('.lap-cc'); if (!card) return;
    const was = card.classList.contains('rw-expanded');
    document.querySelectorAll('.lap-cc.rw-expanded').forEach(b => { b.classList.remove('rw-expanded'); const x = b.querySelector('.rw-expand-btn'); if (x) x.textContent = ' EXPAND'; resize(b); });
    if (!was) { card.classList.add('rw-expanded'); btn.textContent = 'X CLOSE'; }
    requestAnimationFrame(() => resize(card));
  };
  function install() {
    document.querySelectorAll('.lap-cc').forEach(card => {
      if (card.querySelector('.rw-expand-btn') || !card.querySelector('canvas')) return;
      let hdr = card.querySelector('.lap-cc-hdr');
      if (!hdr) { hdr = document.createElement('div'); hdr.className = 'lap-cc-hdr'; card.insertBefore(hdr, card.firstChild); }
      const b = document.createElement('button'); b.className = 'rw-expand-btn'; b.textContent = ' EXPAND'; b.type = 'button';
      b.addEventListener('click', e => { e.stopPropagation(); window.anExpand(b); });
      hdr.appendChild(b);
    });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.lap-cc.rw-expanded').forEach(b => { const x = b.querySelector('.rw-expand-btn'); if (x) window.anExpand(x); }); });
  setInterval(install, 700); install();
})();

/* ------------------------------------------------------------------
   10. PREVIOUS / NEXT CONTROLS FOR THE ANALYSIS TAB BAR
   ------------------------------------------------------------------ */
(function () {
  'use strict';
  function init() {
    const tabs = document.getElementById('lap-tabs'); if (!tabs || document.getElementById('lap-prev')) return;
    const mk = (id, txt, title, dir) => { const b = document.createElement('button'); b.id = id; b.type = 'button'; b.textContent = txt; b.title = title; b.className = 'lap-nav'; b.addEventListener('click', () => go(dir)); return b; };
    const prev = mk('lap-prev', '\u2039', 'Previous section', -1), next = mk('lap-next', '\u203A', 'Next section', 1);
    tabs.parentNode.insertBefore(prev, tabs); tabs.parentNode.insertBefore(next, tabs.nextSibling);
    const st = document.createElement('style');
    st.textContent = '.lap-nav{flex:0 0 auto;width:26px;height:26px;border:1px solid #9FB6D4;background:#fff;color:#003FA5;font-size:18px;line-height:1;cursor:pointer;margin:0 4px;padding:0}.lap-nav:hover{background:#003FA5;color:#fff}';
    document.head.appendChild(st);
  }
  function go(dir) {
    const list = [...document.querySelectorAll('#lap-tabs .lap-tab')]; if (!list.length) return;
    let i = list.findIndex(t => t.classList.contains('active')); i = (i + dir + list.length) % list.length;
    list[i].click(); list[i].scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }
  document.addEventListener('keydown', e => {
    const panel = document.getElementById('lap-panel'); if (!panel || !panel.classList.contains('open') && getComputedStyle(panel).display === 'none') return;
    if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight' && e.altKey) go(1); else if (e.key === 'ArrowLeft' && e.altKey) go(-1);
  });
  setInterval(init, 700); init();
})();
