/* Cab driving practice: Patna Jn – Ara – Buxar (East Central Railway).
   Controller positions, effort limits, weight, braking rates, jerk limit and horn tones are from the train manuals and
   specification; the power figure is chosen to give about 0–100 km/h in under a minute. Signals, speed limits,
   level crossings, the neutral section and the scenery are made up for practice. Not a driver-training tool. */
(function () {
  'use strict';
  if (window.__NO3D || !window.THREE) return;
  const T = THREE, V3 = T.Vector3;

  /* ───────────── train physics ───────────── */
  const MASS = 1010e3 * 1.05,                 // loaded 16-car rake, with rotating masses
    TE_MAX = 806.4e3, P_MAX = 9.6e6,          // starting effort (manual); power at the wheel (assumed)
    ED_MAX = 700e3, ED_POWER = 9e6,           // regenerative braking available
    A_SERVICE = 0.8, A_EMERGENCY = 1.15, JERK = 0.7;
  const resistance = v => { const k = v * 3.6; return (9 + .09 * k + .0021 * k * k) * 1000; };
  const NOTCH = [['EB', 'Emergency brake', -1], ['B3', 'BE 100 %', -1], ['B2', 'BE 66 %', -.66], ['B1', 'BE 33 %', -.33], ['0', 'Coast', 0], ['T1', 'TE 33 %', .33], ['T2', 'TE 66 %', .66], ['T3', 'TE 100 %', 1]];
  const COAST = 4;

  /* ───────────── the route ───────────── */
  const STATIONS = [[0, 'Patna Jn', 'पटना जं.', true], [6000, 'Phulwari Sharif', 'फुलवारी शरीफ'], [10000, 'Danapur', 'दानापुर'], [16000, 'Neora', 'नेउरा'], [22000, 'Sadisopur', 'सदीसोपुर'], [27000, 'Bihta', 'बिहटा'], [35000, 'Koilwar', 'कोईलवर'],
    [49000, 'Ara Jn', 'आरा जं.', true], [71000, 'Bihiya', 'बिहिया'], [86000, 'Raghunathpur', 'रघुनाथपुर'], [101000, 'Dumraon', 'डुमराँव'], [117000, 'Buxar', 'बक्सर', true]].map(a => ({ s: a[0], en: a[1], hi: a[2], stop: !!a[3] }));
  const LIMITS = [[-1e9, 30], [800, 100], [11000, 130], [116000, 60], [117000, 15]];
  const BRIDGE = [33300, 34740];                                            // Abdul Bari (Koilwar) bridge over the Son, about 1.44 km
  const CROSSINGS = [4200, 13500, 24800, 41000, 58000, 77000, 94000, 109000];
  const NEUTRAL = [19600, 19850];
  const HOLD_SIGNAL = 47600;                                                // held at danger until the train stops: Ara outer
  const SIGNALS = []; for (let x = 1600; x < 116500; x += 2000) SIGNALS.push(x);
  const STARTS = [[0, 'Patna Jn'], [27000, 'Bihta · Son bridge ahead'], [43000, 'Before Ara · signals'], [101000, 'Dumraon · run in to Buxar']];
  const limitAt = s => { let v = 30; for (const [x, k] of LIMITS) if (s >= x) v = k; return v; };

  /* ───────────── state ───────────── */
  let D = null;
  const fresh = start => ({ s: start, v: 0, t: 0, lever: COAST, ae: 0, cruise: 0, doors: false, doorT: 0, served: {}, penalty: '', over: false, vcd: 0, vcdOn: true, horn: false,
    held: true, holdT: 0, msg: '', msgT: 0, done: false, stops: [], spad: 0, overspeeds: 0, whistles: 0, crossings: 0, missedW: 0, teN: 0, edN: 0, epN: 0, sigPassed: start, lastXing: null });

  const say = (m, sec) => { D.msg = m; D.msgT = sec || 6; };
  const nextStop = () => STATIONS.find(st => st.stop && st.s >= D.s - 60 && !D.served[st.s] && st.s > D.start);
  const nextStation = () => STATIONS.find(st => st.s > D.s + 5);

  function aspect(sig) {                                                    // multiple aspect colour light: 0 red, 1 yellow, 2 double yellow, 3 green
    const stop = D.held ? HOLD_SIGNAL : null;
    if (stop === null || sig > stop) return 3;
    if (sig === stop) return 0;
    if (stop - sig <= 2000) return 1;
    if (stop - sig <= 4000) return 2;
    return 3;
  }

  function step(dt) {
    if (D.done) return;
    D.t += dt; if (D.msgT > 0) D.msgT -= dt;
    const kmh = D.v * 3.6, lim = limitAt(D.s), inNeutral = D.s > NEUTRAL[0] && D.s < NEUTRAL[1];
    let frac = NOTCH[D.lever][2], emergency = D.lever === 0;
    const sys = window.DriveTCMS ? DriveTCMS.limits() : { te: 1, ed: 1, brk: 1, block: '', max: 999, parked: 0 };

    /* vigilance control: no action for 60 s while moving, a warning, then the brake */
    const testing = sys.testing, neutral = inNeutral && !testing;
    if (testing) { D.vcd = 0; D.over = false; }
    if (D.v > 1 && D.vcdOn && !D.penalty && !testing) { D.vcd += dt; if (D.vcd > 76) { D.penalty = 'vcd'; say('Vigilance penalty brake. Stop, then press V.', 30); } } else if (D.v <= 1) D.vcd = 0;
    if (!testing && kmh > Math.min(lim, sys.max) + 5 && !D.over) { D.over = true; D.overspeeds++; say('Overspeed: penalty brake until you are back under the limit.'); }
    if (D.over && kmh <= Math.min(lim, sys.max)) D.over = false;

    if (D.cruise) {
      if (D.lever !== COAST) D.cruise = 0;
      else { const want = (D.cruise / 3.6 - D.v) * .45 + resistance(D.v) / MASS; frac = Math.max(-.66, Math.min(1, want >= 0 ? want * MASS / Math.min(TE_MAX, P_MAX / Math.max(D.v, 1)) : want / A_SERVICE)); }
    }
    if (D.over && frac > -.66) frac = -.66;
    if (D.penalty) { frac = -1; if (D.penalty === 'spad') emergency = true; }
    D.teWanted = frac > 0; D.blocked = frac > 0 ? (D.doors && !sys.adcr ? 'A door is not closed' : sys.block) : ''; if (D.blocked) frac = 0;

    /* demanded acceleration from the handle */
    let want = 0;
    if (emergency) want = -A_EMERGENCY * sys.brk;
    else if (frac < 0) want = frac * A_SERVICE * sys.brk;
    else if (frac > 0 && !neutral) want = frac * sys.te * Math.min(TE_MAX, P_MAX / Math.max(D.v, 1)) / MASS;
    want -= sys.parked * .6;                                                  // parking brakes drag
    D.emergency = emergency; D.neutral = neutral; D.brakeFrac = emergency ? 1 : Math.max(0, -frac);
    const rate = (emergency ? 1.6 : JERK) * dt;
    D.ae += Math.max(-rate, Math.min(rate, want - D.ae));

    const res = resistance(D.v) / MASS;
    D.v = Math.max(0, D.v + (D.ae - (D.v > 0 ? res : 0)) * dt);
    if (D.v === 0 && D.ae < 0 && frac > 0) D.ae = 0;
    const force = D.ae * MASS;
    D.teN = force > 0 ? force : 0;
    const braking = force < 0 ? -force : 0, fade = Math.max(0, Math.min(1, (kmh - 3) / 8));
    D.edN = neutral ? 0 : Math.min(braking, ED_MAX * sys.ed, ED_POWER / Math.max(D.v, 1)) * fade; D.epN = braking - D.edN;
    D.frac = frac; D.accel = D.v > 0 ? D.ae - res : 0; D.leverName = NOTCH[D.lever][1];
    const before = D.s; D.s += D.v * dt;

    /* signals */
    for (const g of SIGNALS) if (!testing && before < g && D.s >= g && aspect(g) === 0) { D.spad++; D.penalty = 'spad'; say('Signal passed at danger. Emergency brake. Stop, then press V.', 30); }
    if (D.held && D.s > HOLD_SIGNAL + 5) D.held = false;
    if (D.held && D.v < .1 && D.s > HOLD_SIGNAL - 700 && D.s <= HOLD_SIGNAL) { D.holdT += dt; if (D.holdT > 6) { D.held = false; say('Signal cleared. Proceed.'); } }
    if (!D.held && D.penalty === 'spad' && D.v === 0) D.holdT = 0;

    /* level crossings and whistle boards */
    for (const x of CROSSINGS) {
      if (D.horn && D.s > x - 650 && D.s < x) D.lastXing = x;
      if (before < x && D.s >= x) { D.crossings++; if (D.lastXing === x) D.whistles++; else { D.missedW++; say('Level crossing passed without whistling.'); } }
    }

    if (window.DriveTCMS) DriveTCMS.step(dt, D);

    /* booked stops */
    const st = nextStop();
    if (st) {
      if (D.s > st.s + 40) { D.served[st.s] = 'missed'; D.stops.push([st.en, null]); say('You ran past the ' + st.en + ' stop.'); }
      else if (D.v === 0 && Math.abs(D.s - st.s) <= 40 && !D.doors && D.doorT === 0) say('At ' + st.en + '. Press O to open the doors.', .5);
    }
    if (D.doorT > 0 && (D.doorT -= dt) <= 0) { D.doors = false; D.doorT = 0; say('Doors closing.'); const at = STATIONS.find(q => q.stop && Math.abs(q.s - D.s) <= 40); if (at && at.en === 'Buxar' && D.served[at.s]) finish(); }   // 3 s warning, then close
  }

  function doors(open) {
    if (!open) { if (D.doors && !D.doorT) { D.doorT = 3; say('Door closing warning, 3 s.', 3); } return; }
    if (D.v > 0) return say('Doors stay locked while the train is moving.');
    if (D.doors) return;
    const st = STATIONS.find(q => q.stop && Math.abs(q.s - D.s) <= 40);
    if (st && st.s !== D.start && !D.served[st.s]) { D.served[st.s] = 'ok'; D.stops.push([st.en, D.s - st.s]); say('Stopped ' + (Math.abs(D.s - st.s) < 1 ? 'on the mark' : Math.abs(D.s - st.s).toFixed(0) + ' m ' + (D.s > st.s ? 'beyond' : 'short of') + ' the mark') + '. Doors open.'); }
    else if (!st) say('Doors opened away from a booked platform (test use).');
    D.doors = true; D.doorT = 0;
  }
  const toggleDoors = () => doors(!D.doors);
  function setLever(i) {
    if (!D) return; i = Math.max(0, Math.min(7, i)); D.vcd = 0;
    if (D.doors && i > COAST) say('No traction with the doors open.');
    D.lever = i; if (i !== COAST) D.cruise = 0; ui();
  }
  function ack() { D.vcd = 0; if (D.penalty && D.v === 0) { D.penalty = ''; D.lever = COAST; D.ae = 0; say('Brake reset.'); } }
  function cruise() { if (D.cruise) { D.cruise = 0; say('Cruise control off.'); } else if (D.v * 3.6 >= 30 && D.lever !== 0) { D.cruise = Math.min(Math.round(D.v * 3.6), limitAt(D.s)); D.lever = COAST; say('Cruise control holding ' + D.cruise + ' km/h.'); } else say('Cruise control needs at least 30 km/h.'); }
  function finish() {
    D.done = D.arrived = true; const rows = D.stops.map(([n, e]) => `<tr><td>${n}</td><td>${e === null ? 'missed' : Math.abs(e).toFixed(1) + ' m ' + (e > 0 ? 'beyond' : 'short')}</td></tr>`).join('');
    $('dvCard').innerHTML = `<h2>Arrived at Buxar</h2><table>${rows}<tr><td>Signals passed at danger</td><td>${D.spad}</td></tr><tr><td>Overspeed brakes</td><td>${D.overspeeds}</td></tr><tr><td>Crossings whistled</td><td>${D.whistles} of ${D.crossings}</td></tr></table><button data-a="menu">Drive again</button> <button data-a="exit">Close</button>`;
    $('dvCard').hidden = false;
  }

  /* ───────────── 3D world ───────────── */
  let R = null, scene, camera, raf = 0, last = 0, root, chunks = new Map(), sleepers, cabG, signalPool = [], oncoming, lights = {}, sky, weather = 'clear', look = { yaw: 0, pitch: -.11 };
  const col = h => new T.Color(h).convertSRGBToLinear();
  const mats = {}; const mat = (h, o) => mats[h + (o ? JSON.stringify(o) : '')] || (mats[h + (o ? JSON.stringify(o) : '')] = new T.MeshLambertMaterial(Object.assign({ color: col(h) }, o)));
  const glow = h => mats['g' + h] || (mats['g' + h] = new T.MeshBasicMaterial({ color: col(h), fog: false }));
  const BOX = new T.BoxGeometry(1, 1, 1), CYL = new T.CylinderGeometry(1, 1, 1, 8), BALL = new T.IcosahedronGeometry(1, 1), CONE = new T.ConeGeometry(1, 1, 7);
  const mesh = (g, m, parent, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); parent.add(o); return o; };
  const box = (p, m, x, y, z, w, h, d) => mesh(BOX, m, p, x, y, z, w, h, d);
  const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (draw) draw(g, w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return { t, c, g }; };
  const rng = n => { let a = (n * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; };

  /* one instanced mesh per kind, per chunk */
  function inst(g, geo, m, list, colours) {
    if (!list.length) return;
    const im = new T.InstancedMesh(geo, m, list.length), d = new T.Object3D();
    list.forEach((e, i) => { d.position.set(e[0], e[1], e[2]); d.scale.set(e[3], e[4], e[5]); d.rotation.set(e[7] || 0, e[8] || 0, e[9] || 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix); if (colours) im.setColorAt(i, colours[e[6]]); });
    im.frustumCulled = false; g.add(im);
  }

  const signTex = {};
  function board(key, w, h, draw) { return signTex[key] || (signTex[key] = new T.MeshBasicMaterial({ map: canvasTex(w, h, draw).t })); }
  const stationBoard = st => board('st' + st.s, 512, 224, (g, w, h) => { g.fillStyle = '#F5C400'; g.fillRect(0, 0, w, h); g.strokeStyle = '#111'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 74px "Noto Sans Devanagari",Mangal,sans-serif'; g.fillText(st.hi, w / 2, 74, w - 40); g.font = '700 62px Arial'; g.fillText(st.en.toUpperCase(), w / 2, 160, w - 40); });
  const textBoard = (text, bg, fg) => board(text + bg, 256, 256, (g, w) => { g.fillStyle = bg; g.fillRect(0, 0, w, w); g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, w - 16); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const lines = text.split('\n'); lines.forEach((l, i) => { g.font = `700 ${lines.length > 1 ? 74 : 120}px Arial`; g.fillText(l, w / 2, w / 2 + (i - (lines.length - 1) / 2) * 88, w - 30); }); });
  /* a plate that faces the approaching driver (who looks towards +x) */
  function plate(g, material, x, y, z, w, h) { const p = new T.Mesh(new T.PlaneGeometry(w, h), material); p.position.set(x, y, z); p.rotation.y = -Math.PI / 2; g.add(p); return p; }
  function post(g, x, z, h, m) { mesh(CYL, m || mat(0x8D9096), g, x, h / 2 - .5, z, .05, h, .05); }

  const CH = 200, UP = 5.3;                       // chunk length; centre of the up line
  function buildChunk(i) {
    const g = new T.Group(), r = rng(i + 77), a = i * CH, b = a + CH, mid = a + CH / 2;
    const platform = STATIONS.filter(st => st.s + 30 > a && st.s - 420 < b);
    const onBridge = b > BRIDGE[0] && a < BRIDGE[1];
    const town = STATIONS.some(st => Math.abs(st.s - mid) < 700);
    const inX = v => v >= a && v < b;                                   // route position falls in this chunk
    const lx = v => v - a;

    /* open country (left out over the river) */
    const spanStart = onBridge ? Math.max(0, BRIDGE[0] - a) : 0, spanEnd = onBridge ? Math.min(CH, BRIDGE[1] - a) : 0;
    const landParts = onBridge ? [[0, spanStart], [spanEnd, CH]].filter(p => p[1] - p[0] > 1) : [[0, CH]];
    const greens = [0x6F8F3A, 0x8AA04A, 0x5E8033, 0xA89A55, 0x7E9B41, 0x9C8A5A].map(col);
    landParts.forEach(([p0, p1]) => {
      const len = p1 - p0, cx = p0 + len / 2;
      box(g, mat(0x71864A), cx, -1.5, -160, len, 1, 300); box(g, mat(0x71864A), cx, -1.5, 165, len, 1, 300);
      const fields = [];
      for (let k = 0; k < 34; k++) { const side = k % 2 ? 1 : -1, z = (side > 0 ? 16 : -12) + side * r() * 190, w = Math.min(len, 18 + r() * 45), d = 10 + r() * 30; fields.push([p0 + w / 2 + r() * (len - w), -.99 + r() * .01, z, w, .02, d, k % 6]); }
      inst(g, BOX, mat(0xFFFFFF), fields, greens);
      /* trees: round crowns (mango, neem) and palms */
      const trunks = [], crowns = [], fronds = [], trunkC = [], clear = platform.length ? 30 : 11;
      const n = town ? 34 : 26;
      for (let k = 0; k < n * len / CH; k++) {
        const side = r() < .5 ? -1 : 1, z = (side > 0 ? UP + clear : -clear) + side * Math.pow(r(), 1.6) * 150, x = p0 + r() * len;
        if (r() < .28) { const h = 7 + r() * 5; trunks.push([x, h / 2 - 1, z, .17, h, .17]); for (let f = 0; f < 7; f++) { const th = f / 7 * 6.283; fronds.push([x + Math.cos(th) * 1.1, h - 1.1, z + Math.sin(th) * 1.1, 2.4, .08, .45, 0, 0, -th, -.38]); } }
        else { const s = 1.6 + r() * 2.2; trunks.push([x, s * .5 - 1, z, .2, s + 1, .2]); crowns.push([x, s * 1.15 - .2, z, s, s * .8, s, r() * 3 | 0]); crowns.push([x + s * .6, s * .9 - .2, z + s * .3, s * .6, s * .55, s * .6, r() * 3 | 0]); }
      }
      inst(g, CYL, mat(0x6B5238), trunks); inst(g, BALL, mat(0xFFFFFF), crowns, [0x3F6B2C, 0x4F7A33, 0x35602A].map(col)); inst(g, BOX, mat(0x4C7A2E), fronds);
      /* villages */
      if (len > 60 && (town || r() < .3)) {
        const houses = [], roofs = [], doors = [], side = r() < .5 ? -1 : 1, z0 = (side > 0 ? UP + 34 : -30) + side * r() * 40, x0 = p0 + 30 + r() * (len - 60);
        for (let k = 0; k < (town ? 26 : 10); k++) { const x = x0 + (r() - .5) * 55, z = z0 + (r() - .5) * 40, w = 4 + r() * 5, h = 2.6 + (r() < .3 ? 2.8 : 0), d = 4 + r() * 4; if (platform.length && Math.abs(z - 2) < 30) continue; houses.push([x, h / 2 - 1, z, w, h, d, r() * 6 | 0]); roofs.push([x, h - .9, z, w + .4, .22, d + .4]); doors.push([x - w / 2 - .02, .1, z, .05, 2, 1]); }
        inst(g, BOX, mat(0xFFFFFF), houses, [0xB5533C, 0xD9CBB0, 0xE8E2D4, 0x9FB8C9, 0xC98B6B, 0xD8B26E].map(col)); inst(g, BOX, mat(0x8E8A84), roofs); inst(g, BOX, mat(0x4A3A2C), doors);
      }
      if (!platform.length && r() < .22) { const side = r() < .5 ? -1 : 1, p = mesh(CYL, mat(0x5F7F86), g, p0 + len / 2, -.95, (side > 0 ? 40 : -35) + side * r() * 40, 9 + r() * 10, .05, 7 + r() * 9); p.renderOrder = 1; }
      /* lineside electric poles */
      const poles = [], wires = []; for (let x = p0 + 10; x < p1; x += 50) { poles.push([x, 3, -24, .12, 8, .12]); poles.push([x, 6.7, -24, .1, .08, 1.6]); } wires.push([cx, 6.75, -24.7, len, .02, .02], [cx, 6.75, -23.3, len, .02, .02]);
      if (!platform.length) { inst(g, BOX, mat(0x8D9096), poles); inst(g, BOX, mat(0x33363A), wires); }
    });

    landParts.forEach(([p0, p1]) => box(g, mat(0x8C8672), (p0 + p1) / 2, -1.5, 2.6, p1 - p0, 1, 26));   // formation and cess under both lines

    if (onBridge) {                                                      // the Son: sandbanks, channels, piers, steel lattice girders, road deck below
      const len = spanEnd - spanStart, cx = spanStart + len / 2;
      box(g, mat(0xCDB98B), cx, -16, 3, len, 1, 700);
      [[-190, 70], [-60, 34], [45, 22], [170, 90]].forEach(([z, w]) => box(g, mat(0x587E84), cx, -15.45, z, len, .06, w));
      box(g, mat(0x77706A), cx, -.95, UP / 2, len, .35, 11.4);                                  // deck
      box(g, mat(0x55585C), cx, -6.2, UP / 2, len, .4, 8.4);                                    // road deck
      const piers = [], steel = [];
      for (let x = Math.ceil((a - BRIDGE[0]) / 45) * 45 + BRIDGE[0]; x < b && x <= BRIDGE[1]; x += 45) {
        if (!inX(x)) continue; const px = lx(x);
        piers.push([px, -8.6, UP / 2, 3, 14.6, 12.6]);
        [-3.3, 8.6].forEach(z => {
          steel.push([px + 22.5, 6.3, z, 45, .35, .35], [px + 22.5, -.7, z, 45, .45, .4]);
          for (let k = 0; k < 6; k++) { const xx = px + k * 7.5; steel.push([xx, 2.8, z, .25, 7, .25]); const up = k % 2 ? 1 : -1; steel.push([xx + 3.75, 2.8, z, 10.2, .22, .22, 0, 0, 0, up * .75]); }
        });
        steel.push([px, -3.4, UP / 2 - 4, .3, 5.6, .3], [px, -3.4, UP / 2 + 4, .3, 5.6, .3], [px + 22, -3.4, UP / 2 - 4, .3, 5.6, .3], [px + 22, -3.4, UP / 2 + 4, .3, 5.6, .3]);
      }
      inst(g, BOX, mat(0xB7AE9C), piers); inst(g, BOX, mat(0x6B7880), steel);
    }

    /* overhead line: masts every 60 m on both sides, contact and catenary wires over both lines */
    const masts = [], wires = [];
    for (let x = Math.ceil(a / 60) * 60; x < b; x += 60) {
      const px = lx(x), stag = (x / 60) % 2 ? .2 : -.2;
      [[-3.1, 0, 1], [UP + 3.1, UP, -1]].forEach(([mz, tz, dir]) => {
        masts.push([px, 3.3, mz, .2, 8.4, .2], [px, 6.7, mz + dir * 1.55, .06, .06, 3.2], [px, 5.65, mz + dir * 1.55, .05, .05, 3.2], [px, 6.15, mz + dir * 1.45, .04, .04, 3.1, 0, -dir * .34], [px, 5.62, tz + stag, .03, .03, 1]);
      });
    }
    [0, UP].forEach(z => {
      wires.push([CH / 2, 5.58, z, CH, .018, .018]);
      for (let x = Math.ceil(a / 60) * 60 - 60; x < b; x += 60) { const pts = [[0, 6.72], [15, 6.15], [30, 5.95], [45, 6.15], [60, 6.72]]; for (let k = 0; k < 4; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], m = x + (x0 + x1) / 2; if (!inX(m)) continue; wires.push([lx(m), (y0 + y1) / 2, z, Math.hypot(x1 - x0, y1 - y0), .014, .014, 0, 0, 0, Math.atan2(y1 - y0, x1 - x0)]); wires.push([lx(m), (5.58 + (y0 + y1) / 2) / 2, z, .012, (y0 + y1) / 2 - 5.58, .012]); } }
    });
    inst(g, BOX, mat(0x7A828B), masts); inst(g, BOX, mat(0x6E4A2C), wires);

    platform.forEach(st => buildStation(g, st, a, b, r));

    /* lineside boards */
    for (let km = Math.ceil(a / 1000); km * 1000 < b; km++) { if (km < 0) continue; const px = lx(km * 1000); box(g, mat(0xEDEDED), px, -.15, -2.55, .12, .7, .4); plate(g, textBoard(String(km), '#FFFFFF', '#111111'), px - .07, -.05, -2.55, .34, .34); }
    for (const [x, v] of LIMITS) if (x > 0 && inX(x)) { post(g, lx(x), -2.9, 2.6); plate(g, textBoard(String(v), '#F5C400', '#111111'), lx(x), 2.2, -2.9, .7, .7); }
    CROSSINGS.forEach(x => {
      if (inX(x - 600)) { post(g, lx(x - 600), -2.9, 2.4); plate(g, textBoard('सी/फा\nW/L', '#F5C400', '#111111'), lx(x - 600), 2.05, -2.9, .7, .7); }
      if (inX(x)) {
        const px = lx(x); box(g, mat(0x3C3F43), px, -.93, 2, 7, .14, 90);
        [-4.6, UP + 4.6].forEach(z => { post(g, px - 3.8, z, 1.9); for (let k = 0; k < 14; k++) box(g, mat(k % 2 ? 0xD32F2F : 0xF2F2F2), px - 3.2 + k * .5, .9, z, .5, .14, .14); });
        [[-10, 0xC62828], [-15, 0x1565C0], [14, 0xEEEEEE], [19, 0xF9A825]].forEach(([z, c]) => { box(g, mat(c), px - 1.2, -.1, z, 1.9, 1.4, 3.8); box(g, mat(0x2B3440), px - 1.2, .75, z, 1.7, .6, 1.9); });
        box(g, mat(0xD9CBB0), px + 9, .4, -8, 3.5, 2.8, 3.5);
      }
    });
    [[NEUTRAL[0] - 500, '500 M\nN/S'], [NEUTRAL[0] - 250, '250 M\nN/S'], [NEUTRAL[0], 'DJ\nOPEN'], [NEUTRAL[1], 'DJ\nCLOSE']].forEach(([x, t]) => { if (inX(x)) { post(g, lx(x), -2.9, 2.6); plate(g, textBoard(t, '#F5C400', '#111111'), lx(x), 2.25, -2.9, .75, .75); } });
    return g;
  }

  function buildStation(g, st, a, b, r) {
    const p0 = st.s - 420, p1 = st.s + 30, s0 = Math.max(a, p0), s1 = Math.min(b, p1); if (s1 <= s0) return;
    const len = s1 - s0, cx = s0 - a + len / 2, inX = v => v >= s0 && v < s1;
    const sides = [[-5.3, -1], [UP + 5.3, 1]];                          // platform centres, either side of the two lines
    sides.forEach(([zc, dir]) => {
      box(g, mat(0x9C968C), cx, -.08, zc, len, 1.84, 6.6);
      box(g, mat(0xF2C230), cx, .845, zc - dir * 3.1, len, .02, .22); box(g, mat(0xE9E9E9), cx, .846, zc - dir * 3.29, len, .02, .1);
      const pillars = [], roofs = [], benches = [], lamps = [];
      for (let x = Math.ceil((s0 - p0) / 8) * 8 + p0; x < s1; x += 8) {
        const px = x - a, rel = x - p0;
        if (rel > 90 && rel < 330) { pillars.push([px, 2.6, zc + dir * .8, .11, 3.6, .11]); roofs.push([px + 4, 4.5, zc + dir * .2, 8, .1, 5.4]); lamps.push([px + 4, 4.38, zc, 1.3, .08, .18]); }
        if ((x / 8 | 0) % 3 === 0) benches.push([px + 3, 1.25, zc + dir * 1.9, 1.8, .12, .5], [px + 3, 1.55, zc + dir * 2.15, 1.8, .5, .08]);
      }
      inst(g, BOX, mat(0x8A2F27), pillars); inst(g, BOX, mat(0x7D8B94), roofs); inst(g, BOX, mat(0x4E5A63), benches);
      inst(g, BOX, weather === 'night' ? glow(0xFFF3CF) : mat(0xE8E8E8), lamps);
      [p0 + 30, st.s - 190, p1 - 14].forEach(x => { if (!inX(x)) return; const px = x - a, z = zc + dir * 1.2; [-1.3, 1.3].forEach(o => mesh(CYL, mat(0x5B6168), g, px, 1.9, z + o, .06, 2.2, .06)); plate(g, stationBoard(st), px - .05, 2.75, z, 3.2, 1.4); });
    });
    /* station building behind the left platform, footover bridge, stop board */
    const bx = st.s - 200;
    if (inX(bx)) {
      const px = bx - a, w = st.stop ? 70 : 28; box(g, mat(0xE8DCC0), px, 2.3, -15, w, 6.6, 8); box(g, mat(0xA63D2F), px, 5.75, -15, w + 1, .4, 9); box(g, mat(0xA63D2F), px, .1, -10.98, w, 1.4, .1);
      for (let k = -w / 2 + 3; k < w / 2 - 2; k += 4.5) box(g, mat(0x3B4A5A), px + k, 2.4, -10.95, 1.8, 2.2, .1);
      plate(g, stationBoard(st), px - w / 2 - .1, 4.6, -15, 5, 2.2);
    }
    const fx = st.s - 260;
    if (inX(fx)) { const px = fx - a; box(g, mat(0x8B9AA5), px, 7.6, UP / 2, 2.6, .25, 19.5); [-1.3, 1.3].forEach(o => { box(g, mat(0x5B6D7A), px + o, 8.7, UP / 2, .08, .08, 19.5); for (let z = -7; z <= 12; z += 2) box(g, mat(0x5B6D7A), px + o, 8.15, z, .06, 1.1, .06); }); [-6.6, UP + 6.6].forEach(z => { [-1.2, 1.2].forEach(o => box(g, mat(0x5B6D7A), px + o, 4.2, z, .22, 6.8, .22)); for (let k = 0; k < 20; k++) box(g, mat(0x8B9AA5), px + 1.6 + k * .42, 7.4 - k * .34, z, .44, .16, 1.8); }); }
    if (st.stop && inX(st.s)) { const px = st.s - a; post(g, px + 1, -2.45, 2.2); plate(g, textBoard('S\n16', '#F5C400', '#111111'), px + 1, 2, -2.45, .55, .55); }
  }

  function updateChunks() {
    const i0 = Math.floor((D.s - 250) / CH), i1 = Math.floor((D.s + (weather === 'fog' ? 500 : 1500)) / CH);
    let built = 0;
    for (let i = i0; i <= i1; i++) if (!chunks.has(i) && (built++ < 3 || chunks.size === 0)) { const g = buildChunk(i); chunks.set(i, g); root.add(g); }
    chunks.forEach((g, i) => { if (i < i0 || i > i1) { root.remove(g); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry && o.geometry.type === 'PlaneGeometry') o.geometry.dispose(); }); chunks.delete(i); } else g.position.x = i * CH - D.s; });
  }

  function buildTrackbed() {
    const gravel = canvasTex(128, 128, (g, w) => { g.fillStyle = '#7D776F'; g.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { const v = 70 + Math.random() * 110 | 0; g.fillStyle = `rgb(${v},${v - 5},${v - 12})`; g.fillRect(Math.random() * w, Math.random() * w, 3, 2); } }).t;
    gravel.wrapS = gravel.wrapT = T.RepeatWrapping; gravel.repeat.set(900, 2);
    const bm = new T.MeshLambertMaterial({ map: gravel });
    [0, UP].forEach(z => {
      box(scene, bm, 880, -.55, z, 2000, .5, 3.8);
      [-.838, .838].forEach(o => { box(scene, mat(0x5A4A40), 880, -.11, z + o, 2000, .15, .05); box(scene, mat(0xC9CED4), 880, -.018, z + o, 2000, .036, .072); });
    });
    const n = 560; sleepers = new T.InstancedMesh(BOX, mat(0x9C9A94), n * 2); const d = new T.Object3D(); d.scale.set(.26, .18, 2.7);
    for (let i = 0; i < n; i++) [0, UP].forEach((z, j) => { d.position.set(-20 + i * .65, -.26, z); d.updateMatrix(); sleepers.setMatrixAt(i * 2 + j, d.matrix); });
    sleepers.frustumCulled = false; scene.add(sleepers);
  }

  function buildSignals() {
    signalPool = [0, 1].map(() => {
      const g = new T.Group(); mesh(CYL, mat(0x6E747B), g, 0, 2, -2.75, .08, 5, .08); box(g, mat(0x14171B), 0, 4.55, -2.75, .28, 1.45, .42);
      const lamps = [3.99, 4.33, 4.67, 5.01].map(y => { const l = new T.Mesh(new T.CircleGeometry(.16, 14), new T.MeshBasicMaterial({ color: 0x222222, fog: false })); l.position.set(-.15, y, -2.75); l.rotation.y = -Math.PI / 2; g.add(l); return l; });
      plate(g, textBoard('A', '#F5C400', '#111111'), -.1, 2.6, -2.75, .35, .35);
      /* a soft halo on the lit lamp, grown with distance so the aspect reads from far off */
      const soft = canvasTex(64, 64, (c, w) => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(.25, 'rgba(255,255,255,.8)'); q.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = q; c.fillRect(0, 0, w, w); }).t;
      const halo = [0, 1].map(() => { const h = new T.Sprite(new T.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending })); g.add(h); return h; });
      scene.add(g); return { g, lamps, halo };
    });
  }
  function updateSignals() {
    const list = SIGNALS.filter(x => x > D.s - 5);
    signalPool.forEach((p, i) => {
      const x = list[i]; p.g.visible = x !== undefined; if (x === undefined) return;
      p.g.position.x = x - D.s; const a = aspect(x);
      /* from the bottom: red, yellow, green, second yellow */
      const on = [a === 0, a === 1 || a === 2, a === 3, a === 2], c = [0xFF2A1F, 0xFFC107, 0x22E06A, 0xFFC107];
      p.lamps.forEach((l, k) => l.material.color.set(on[k] ? c[k] : 0x25282C));
      const lit = p.lamps.map((l, k) => k).filter(k => on[k]), size = Math.min(5, .55 + Math.max(0, x - D.s) * .013);
      p.halo.forEach((h, j) => { const k = lit[j]; h.visible = k !== undefined; if (h.visible) { h.position.set(-.22, p.lamps[k].position.y, -2.75); h.scale.set(size, size, 1); h.material.color.set(c[k]); } });
    });
  }

  function buildOncoming() {                                             // a train on the up line now and then
    const g = new T.Group();
    for (let k = 0; k < 8; k++) {
      const x = k * 24; box(g, mat(0xF2F4F6), x, 2.45, UP, 23.2, 2.7, 3.2); box(g, mat(0x1F3A8A), x, 1.55, UP, 23.24, .34, 3.24); box(g, mat(0x1E2633), x, 2.85, UP, 20, .85, 3.26); box(g, mat(0x3A3F46), x, .75, UP, 22, .7, 2.6); box(g, mat(0xAEB6BF), x, 3.92, UP, 22, .24, 2.2);
    }
    const nose = mesh(BALL, mat(0xF2F4F6), g, -12.4, 2.25, UP, 2.6, 1.5, 1.55); nose.rotation.z = .12; box(g, mat(0x14181F), -14, 2.85, UP, .5, .8, 2.2);
    g.visible = false; scene.add(g); oncoming = { g, x: 0, wait: 25 };
  }

  function buildCab() {
    cabG = new T.Group(); scene.add(cabG);
    const dark = mat(0x2B313A), face = mat(0x565F6A), trim = mat(0xC9CED4), black = mat(0x15181C), wall = mat(0xD5D9DE);
    /* desk after TS/DTC-7-2-001; its instruments are on the driver's panel */
    const deskBody = new T.Group(); deskBody.position.y = -.3; cabG.add(deskBody);
    box(deskBody, dark, 1.02, 1.74, 0, .5, .84, 2.5); box(deskBody, face, .92, 2.16, 0, .66, .05, 2.56);
    [-.52, .52].forEach(z => box(deskBody, black, .76, 1.82, z, .02, .42, .44)); [[-.07, 1.86], [.07, 1.86], [-.07, 1.7], [.07, 1.7]].forEach(([z, y]) => box(deskBody, black, .76, y, z, .02, .1, .09));
    box(deskBody, dark, 1.2, 2.3, 0, .16, .24, 2.36);
    /* windscreen frame, side walls, roof */
    const strut = (a, b, t, m) => { const d = new V3().subVectors(b, a), o = box(cabG, m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, t, d.length(), t); o.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); return o; };
    [-1, 1].forEach(s => {
      strut(new V3(1.75, 2.1, s * 1.5), new V3(.75, 3.72, s * 1.32), .13, dark);
      strut(new V3(.75, 3.72, s * 1.32), new V3(-1.6, 3.8, s * 1.5), .12, wall);
      strut(new V3(1.75, 2.1, s * 1.5), new V3(-1.6, 2.28, s * 1.6), .12, dark);
      strut(new V3(-.35, 2.2, s * 1.58), new V3(-.35, 3.78, s * 1.46), .1, wall);
      box(cabG, wall, .05, 1.72, s * 1.62, 3.4, 1.05, .08);
    });
    strut(new V3(.75, 3.72, -1.32), new V3(.75, 3.72, 1.32), .16, dark); box(cabG, mat(0xB9BEC4), -.55, 3.92, 0, 2.6, .12, 3.2);
    strut(new V3(1.72, 2.12, -1.5), new V3(1.72, 2.12, 1.5), .1, dark);
    [-.62, .55].forEach(z => strut(new V3(1.66, 2.16, z), new V3(1.28, 2.78, z + .34), .025, black));      // parked wipers
    box(cabG, mat(0x3A3F46), 0, 1.28, 0, 3.6, .08, 3.3);
    /* the second seat */
    box(cabG, black, -.2, 1.82, .62, .5, .1, .5); box(cabG, black, -.45, 2.2, .62, .1, .72, .48);
  }

  /* ───────────── driver's panel: lever, screen, gauges and push buttons, drawn on one plate in the cab ─────────────
     The plate is fixed to the cab, sized from the camera so that it always sits across the bottom of the default view. */
  const PW = 1000, PH = 264, SLOT = i => 24 + (7 - i) * 31;               // notch i (0 = emergency) → its row on the quadrant
  const BTN = [['horn', 'HORN', 'H', 722, 128], ['cruise', 'CRUISE', 'C', 860, 128], ['doors', 'DOORS', 'O', 722, 194], ['ack', 'VIGILANCE', 'V', 860, 194]];
  let desk = null;
  function buildDesk() {
    const tex = canvasTex(PW * 2, PH * 2), rig = new T.Group(); rig.position.set(-.05, 2.86, -.55); rig.rotateY(-Math.PI / 2); rig.rotateX(-.11); cabG.add(rig);
    const plateG = new T.Group(); rig.add(plateG);
    const face = new T.Mesh(new T.PlaneGeometry(PW, PH), new T.MeshBasicMaterial({ map: tex.t, fog: false })); face.position.set(PW / 2, PH / 2, 0); plateG.add(face);
    /* the handle: a stem out of the slot and a grip across it */
    const handle = new T.Group(), steel = new T.MeshBasicMaterial({ color: col(0xC9CED4), fog: false }), grip = new T.MeshBasicMaterial({ color: col(0x0B0D10), fog: false });
    const stem = new T.Mesh(CYL, steel); stem.scale.set(6, 14, 6); stem.rotation.x = Math.PI / 2; stem.position.z = 7; handle.add(stem);
    const knob = new T.Mesh(CYL, steel); knob.scale.set(10, 46, 10); knob.rotation.z = Math.PI / 2; knob.position.z = 16; handle.add(knob);
    [-25, 25].forEach(x => { const cap = new T.Mesh(CYL, grip); cap.scale.set(11.5, 8, 11.5); cap.rotation.z = Math.PI / 2; cap.position.set(x, 0, 16); handle.add(cap); });
    plateG.add(handle);
    desk = { tex, rig, plateG, face, handle, y: PH - SLOT(COAST) };
  }
  /* put the plate across the bottom of the view, whatever the window shape */
  function placeDesk(dt) {
    const d = .6, at = (x, y) => { const p = new V3(x, y, .5).applyMatrix4(camera.projectionMatrixInverse); return p.multiplyScalar(-d / p.z); };
    const bl = at(-1, -1), br = at(1, -1), tl = at(-1, 1), unit = Math.min((br.x - bl.x) / PW, (tl.y - bl.y) * .36 / PH);
    desk.plateG.scale.set(unit, unit, unit); desk.plateG.position.set((bl.x + br.x) / 2 - unit * PW / 2, bl.y, -d);
    desk.y += (PH - SLOT(D.lever) - desk.y) * Math.min(1, (dt || 1) * 16); desk.handle.position.set(74, desk.y, 0);
  }
  function drawDesk() {
    const g = desk.tex.c.getContext('2d'), kmh = D.v * 3.6, lim = limitAt(D.s), brk = D.edN + D.epN;
    g.setTransform(2, 0, 0, 2, 0, 0); g.textBaseline = 'middle';
    const rect = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const text = (s, x, y, size, colour, align, weight) => { g.font = (weight || 700) + ' ' + size + 'px Arial'; g.fillStyle = colour; g.textAlign = align || 'left'; g.fillText(s, x, y); };
    rect(0, 0, PW, PH, '#3A4049'); rect(0, 0, PW, 4, '#8A929C');
    /* controller quadrant */
    rect(8, 8, 232, PH - 14, '#14171B'); rect(72, 18, 12, PH - 34, '#000');
    NOTCH.forEach((n, i) => {
      const y = SLOT(i), on = i === D.lever, tint = i > COAST ? '#17803F' : i === 0 ? '#C0281E' : i < COAST ? '#A86A00' : '#1D55B8';
      if (on) rect(118, y - 14, 118, 28, tint);
      rect(96, y - 1, 16, 3, on ? '#FFFFFF' : '#7C848E');
      text(i === 0 ? 'EMERGENCY' : n[1].replace(' %', '%').toUpperCase(), 126, y + 1, i === 0 ? 17 : 20, on ? '#FFFFFF' : i > COAST ? '#6FE09A' : i === 0 ? '#FF7A70' : i < COAST ? '#FFC35A' : '#E6EDF5');
    });
    /* speed screen */
    rect(250, 8, 460, PH - 14, '#000'); rect(256, 14, 448, PH - 26, '#04111F');
    text(String(Math.round(kmh)), 350, 92, 96, kmh > lim + 2 ? '#FF4D42' : '#FFFFFF', 'center'); text('km/h', 350, 148, 18, '#9FB8D0', 'center');
    text('LIMIT', 272, 184, 17, '#9FB8D0'); text(String(lim), 272, 214, 34, '#F5C400');
    const sig = SIGNALS.find(x => x > D.s); text('SIGNAL', 352, 184, 17, '#9FB8D0');
    if (sig) text(sig - D.s >= 950 ? ((sig - D.s) / 1000).toFixed(1) + ' km' : Math.round(sig - D.s) + ' m', 352, 214, 30, ['#FF3B30', '#FFC107', '#FFC107', '#22E06A'][aspect(sig)]);
    [['CONTROLLER', D.penalty ? 'PENALTY BRAKE' : D.cruise ? 'CRUISE ' + D.cruise : NOTCH[D.lever][1]],
      [brk > 0 ? 'BRAKING EFFORT' : 'TRACTIVE EFFORT', Math.round((brk > 0 ? brk : D.teN) / 1000) + ' kN'],
      ['RESISTANCE', Math.round(D.v > 0 ? resistance(D.v) / 1000 : 0) + ' kN'],
      ['ACCELERATION', (D.v > 0 ? D.ae - resistance(D.v) / MASS : 0).toFixed(2) + ' m/s²']].forEach(([k, v], i) => { const y = 30 + i * 54; rect(472, y - 14, 1, 46, '#24415F'); text(k, 486, y - 4, 15, '#9FB8D0'); text(v, 486, y + 20, 27, '#FFFFFF'); });
    const eff = D.teN ? D.teN / TE_MAX : -brk / (MASS * A_EMERGENCY), half = 208; rect(272, 240, half * 2, 8, '#12263C'); rect(272 + half + Math.min(0, eff) * half, 240, Math.abs(eff) * half, 8, eff >= 0 ? '#22E06A' : '#FFB000'); rect(271 + half, 236, 2, 16, '#9FB8D0');
    /* gauges */
    const sys = window.DriveTCMS && DriveTCMS.state;
    [['BC', sys ? sys.car[1].bc[0] : brk / (MASS * A_SERVICE) * 3.6, 4], ['BP', sys ? sys.bp : D.lever === 0 ? 0 : 5, 6], ['MR', sys ? sys.mr : 9, 11]].forEach(([n, v, max], i) => {
      const x = 758 + i * 96, y = 62, th = Math.PI * (.75 + 1.5 * Math.max(0, Math.min(1, v / max)));
      g.fillStyle = '#EDEFF2'; g.beginPath(); g.arc(x, y, 43, 0, 7); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 2;
      for (let k = 0; k <= 10; k++) { const a = Math.PI * (.75 + k * .15); g.beginPath(); g.moveTo(x + 32 * Math.cos(a), y + 32 * Math.sin(a)); g.lineTo(x + 40 * Math.cos(a), y + 40 * Math.sin(a)); g.stroke(); }
      text(n, x, y + 24, 16, '#111', 'center'); text(v.toFixed(1), x, y - 16, 13, '#333', 'center');
      g.strokeStyle = '#C4302B'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 33 * Math.cos(th), y + 33 * Math.sin(th)); g.stroke();
    });
    /* push buttons */
    const lit = { horn: D.horn, cruise: !!D.cruise, doors: D.doors, ack: D.vcd > 60 || !!D.penalty };
    BTN.forEach(([id, label, k, x, y]) => {
      rect(x, y, 128, 58, '#14171B'); rect(x + 4, y + 4, 120, 50, lit[id] ? (id === 'ack' ? '#C0281E' : '#F2B300') : '#C9CCC8'); rect(x + 4, y + 4, 120, 4, 'rgba(255,255,255,.55)'); rect(x + 4, y + 48, 120, 6, 'rgba(0,0,0,.25)');
      const c = lit[id] && id === 'ack' ? '#FFFFFF' : '#111'; text(label, x + 64, y + 27, 19, c, 'center'); text(k, x + 64, y + 44, 12, c, 'center', 400);
    });
    desk.tex.t.needsUpdate = true;
  }
  /* where on the panel the pointer is, in the panel's own units (null when it is not on the panel) */
  const ray = new T.Raycaster();
  function deskPoint(e) {
    if (!desk) return null;
    const b = R.domElement.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }, camera);
    const hit = ray.intersectObject(desk.face)[0]; return hit ? [hit.uv.x * PW, (1 - hit.uv.y) * PH] : null;
  }
  const notchAt = y => Math.max(0, Math.min(7, 7 - Math.round((y - 24) / 31)));
  const buttonAt = ([x, y]) => BTN.find(([, , , bx, by]) => x >= bx && x <= bx + 128 && y >= by && y <= by + 58);
  function deskDown(e) {
    const p = deskPoint(e); if (!p) return null;
    if (p[0] < 245) { setLever(notchAt(p[1])); drawDesk(); return 'lever'; }
    const b = buttonAt(p); if (!b) return 'panel';
    if (b[0] === 'horn') { D.horn = true; D.vcd = 0; } else if (b[0] === 'cruise') cruise(); else if (b[0] === 'doors') toggleDoors(); else ack();
    drawDesk(); return b[0];
  }
  function deskMove(e, held) {
    const p = deskPoint(e);
    if (held === 'lever' && p) { const n = notchAt(p[1]); if (n !== D.lever) { setLever(n); drawDesk(); } }
    R.domElement.style.cursor = p && (p[0] < 245 || buttonAt(p)) ? 'pointer' : 'grab';
  }

  /* ───────────── instruments ───────────── */
  function drawScreens() { drawDesk(); }

  /* ───────────── sound ───────────── */
  let au = null, volume = 1;                                     // synthesis is in drive-sound.js
  function initAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!au && AC && window.DriveSound) au = DriveSound.make(new AC());
    if (au && au.ctx.state !== 'running' && !document.hidden) au.ctx.resume();
  }
  function sound(dt) {
    if (!au) return;
    const sys = window.DriveTCMS && DriveTCMS.state;
    au.update({
      dt, v: D.v, teN: D.teN, edN: D.edN, epN: D.epN, horn: D.horn, lever: D.lever, emergency: D.emergency,
      brake: D.brakeFrac || 0, quiet: D.done || !volume, volume: .9 * volume, bridge: D.s > BRIDGE[0] && D.s < BRIDGE[1],
      joints: D.s < 900 || STATIONS.some(q => Math.abs(q.s - D.s) < 450),       // points and joints in station yards
      vigilance: D.vcd > 60 && !D.penalty, doorWarning: D.doorT > 0, doors: D.doors,
      doorsShut: sys ? sys.car.every(c => c.door <= .02 || c.doorIso) : !D.doors,
      compressor: sys ? sys.comp > 0 : false, vcbs: sys ? sys.bu.filter(u => u.vcb).length : 4,
      powered: sys ? sys.bu.some(u => u.acu) : true, pantograph: sys ? sys.bu.some(u => u.panto > 0 && u.panto < 1) : false,
      faults: sys ? sys.faults.size : 0
    });
  }

  /* ───────────── overlay ───────────── */
  const $ = id => document.getElementById(id);
  let host = null, uiT = 0;
  const CSS = `#dv{position:fixed;inset:0;z-index:80;background:#000;font-family:Inter,system-ui,sans-serif;color:#0E1726;display:flex}#dv[hidden]{display:none}#dvView{position:relative;flex:1;min-width:0;overflow:hidden}#dv[data-l=split] #dvCon{width:52%;max-width:1000px}#dv[data-l=cab] #dvCon{display:none}#dv[data-l=tcms] #dvView{flex:0 0 250px}#dv[data-l=tcms] #dvCon{flex:1}#dv[data-l=tcms] #dvTop,#dv[data-l=tcms] #dvKeys,#dv[data-l=tcms] #dvMsg,#dv[data-l=split] #dvTop div:nth-child(n+4){display:none}#dv[data-l=tcms] #dvSpeed{display:none}#dv[data-l=tcms] #dvLever{left:12px;right:auto;width:226px}#dv[data-l=tcms] #dvMenuBar{left:12px;right:auto;flex-direction:column;width:226px}#dv[data-l=tcms] #dvMenuBar button{border-width:0 0 1px 0}#dv[data-l=split] #dvMenuBar{top:70px}#dv[data-l=split] #dvMsg{top:142px}#dvGl{display:block;width:100%;height:100%;touch-action:none;cursor:grab}
#dv .p{position:absolute;background:rgba(255,255,255,.94);border:1px solid #5A6778}#dvView button{font:600 12px Inter,sans-serif;background:#fff;color:#0E1726;border:1px solid #8C97A6;border-radius:0;padding:7px 11px;cursor:pointer}
#dvView button:hover{background:#E8EFFA}#dvView button.on{background:#003E9C;border-color:#003E9C;color:#fff}
#dvTop{left:12px;top:12px;display:flex}#dvTop div{padding:6px 14px;border-right:1px solid #C3CAD4}#dvTop div:last-child{border:0}#dvTop small,#dvSpeed small{display:block;font-size:10px;letter-spacing:.08em;color:#5A6778;text-transform:uppercase}#dvTop b{font:600 15px "IBM Plex Mono",monospace;white-space:nowrap}
#dvMenuBar{right:12px;top:12px;display:flex}#dvMenuBar button{border-width:0 0 0 1px}
#dvMsg{left:50%;top:76px;transform:translateX(-50%);padding:8px 18px;font-weight:600;font-size:13px;max-width:70%;text-align:center}
#dvSpeed{left:12px;bottom:12px;padding:8px 16px 10px;min-width:210px}#dvSpeed .v{font:600 52px/1 "IBM Plex Mono",monospace}#dvSpeed .row{display:flex;justify-content:space-between;gap:14px;font:500 12px "IBM Plex Mono",monospace;border-top:1px solid #C3CAD4;padding-top:4px;margin-top:4px}
#dvKeys{left:240px;bottom:12px;display:flex}#dvKeys button{border-width:0 1px 0 0}
#dvLever{right:12px;bottom:12px;display:flex;flex-direction:column;width:150px}#dvLever button{border-width:0 0 1px 0;text-align:left;font-family:"IBM Plex Mono",monospace}#dvLever button.on.t{background:#0B6B33}#dvLever button.on.b{background:#9A5B00}#dvLever button.on.e{background:#B3261E}
#dvCard{left:50%;top:50%;transform:translate(-50%,-50%);padding:20px 24px;width:min(560px,92vw);max-height:90vh;overflow:auto}#dvCard h2{margin:0 0 6px;font-size:19px}#dvCard p{margin:6px 0;font-size:13px;line-height:1.5}#dvCard table{border-collapse:collapse;width:100%;margin:8px 0 12px;font-size:13px}#dvCard td{border:1px solid #C3CAD4;padding:4px 8px}#dvCard h4{margin:12px 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#5A6778}
#dv:not([data-l=tcms]) #dvLever,#dv:not([data-l=tcms]) #dvKeys,#dv:not([data-l=tcms]) #dvSpeed{display:none}#dv[data-l=split] #dvMenuBar,#dv[data-l=cab] #dvMenuBar{right:12px;left:auto;top:64px;max-width:calc(100% - 24px);flex-wrap:wrap;justify-content:flex-end;background:none;border:0}#dv[data-l=split] #dvMenuBar button,#dv[data-l=cab] #dvMenuBar button{border-width:1px;padding:5px 8px;font-size:11px}#dv:not([data-l=tcms]) #dvTop{max-width:calc(100% - 24px);overflow:hidden}#dv:not([data-l=tcms]) #dvMsg{top:132px;width:max-content;max-width:calc(100% - 40px)}@media(max-width:900px){#dvTop div:nth-child(n+3){display:none}}`;

  function ensureDom() {
    if (host) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    host = document.createElement('div'); host.id = 'dv'; host.hidden = true;
    host.innerHTML = `<div id="dvView"><canvas id="dvGl"></canvas><div class="p" id="dvTop"><div><small>Next</small><b id="dvNext"></b></div><div><small>Booked stop</small><b id="dvStop"></b></div><div><small>Signal</small><b id="dvSig"></b></div><div><small>Position</small><b id="dvKm"></b></div></div>
<div class="p" id="dvMenuBar"><button data-a="layout">View: cab + TCMS</button><button data-a="weather">Weather: clear</button><button data-a="sound">Sound: full</button><button data-a="vcd">Vigilance on</button><button data-a="menu">Menu</button><button data-a="exit">Exit cab</button></div>
<div class="p" id="dvMsg" hidden></div>
<div class="p" id="dvSpeed"><small>Speed km/h</small><div class="v" id="dvV">0</div><div class="row"><span>Controller</span><b id="dvCtl"></b></div><div class="row"><span>Limit</span><b id="dvLim"></b></div><div class="row"><span id="dvEffL">Effort</span><b id="dvEff"></b></div><div class="row"><span>Resistance</span><b id="dvRes"></b></div><div class="row"><span>Accel.</span><b id="dvAcc"></b></div></div>
<div class="p" id="dvKeys"><button data-a="horn">Horn (H)</button><button data-a="cruise">Cruise (C)</button><button data-a="doors">Doors (O)</button><button data-a="ack">Vigilance (V)</button></div>
<div class="p" id="dvLever">${[7, 6, 5, 4, 3, 2, 1, 0].map(i => `<button data-n="${i}" class="${i > COAST ? 't' : i === 0 ? 'e' : i < COAST ? 'b' : ''}">${NOTCH[i][1]}</button>`).join('')}</div>
<div class="p" id="dvCard" hidden></div></div><div id="dvCon"></div>`;
    host.dataset.l = window.innerWidth > 1100 ? 'split' : 'cab';
    document.body.appendChild(host);
    document.addEventListener('visibilitychange', () => { if (au) au.ctx[document.hidden ? 'suspend' : 'resume'](); });   // no drone from a hidden tab
    window.addEventListener('blur', () => { if (D) D.horn = false; });
    if (window.DriveTCMS) DriveTCMS.mount($('dvCon'), { doors, clear: () => { D.penalty = ''; D.over = false; D.vcd = 0; D.lever = COAST; D.ae = 0; } });
    host.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; initAudio(); b.blur();
      if (b.dataset.n !== undefined) return setLever(+b.dataset.n);
      const a = b.dataset.a;
      if (a === 'exit') close(); else if (a === 'menu') menu(); else if (a === 'resume') { D.done = false; $('dvCard').hidden = true; } else if (a === 'go') begin(+b.dataset.s); else if (a === 'cold') begin(0, true);
      else if (a === 'layout') { const l = { split: 'cab', cab: 'tcms', tcms: 'split' }[host.dataset.l]; host.dataset.l = l; b.textContent = 'View: ' + { split: 'cab + TCMS', cab: 'cab only', tcms: 'TCMS only' }[l]; }
      else if (a === 'weather') setWeather({ clear: 'fog', fog: 'night', night: 'clear' }[weather]);
      else if (a === 'sound') { volume = volume === 1 ? .45 : volume ? 0 : 1; b.textContent = 'Sound: ' + (volume === 1 ? 'full' : volume ? 'low' : 'off'); }
      else if (a === 'vcd') { D.vcdOn = !D.vcdOn; D.vcd = 0; b.textContent = D.vcdOn ? 'Vigilance on' : 'Vigilance off'; }
      else if (a === 'cruise') cruise(); else if (a === 'doors') toggleDoors(); else if (a === 'ack') ack();
    });
    const hb = host.querySelector('[data-a=horn]'); hb.addEventListener('pointerdown', () => { initAudio(); D.horn = true; D.vcd = 0; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => hb.addEventListener(n, () => { D.horn = false; }));
    const cv = $('dvGl'); let drag = null, held = null;
    const letGo = () => { drag = null; held = null; if (D) D.horn = false; };
    cv.addEventListener('pointerdown', e => { initAudio(); held = deskDown(e); drag = held ? null : [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointerup', letGo); cv.addEventListener('pointercancel', letGo); cv.addEventListener('dblclick', e => { if (!deskPoint(e)) { look.yaw = 0; look.pitch = -.11; } });
    cv.addEventListener('pointermove', e => { deskMove(e, held); if (!drag) return; look.yaw = Math.max(-1.5, Math.min(1.5, look.yaw + (e.clientX - drag[0]) * .003)); look.pitch = Math.max(-.7, Math.min(.45, look.pitch + (e.clientY - drag[1]) * .003)); drag = [e.clientX, e.clientY]; });
    cv.addEventListener('wheel', e => { e.preventDefault(); camera.fov = Math.max(30, Math.min(80, camera.fov + Math.sign(e.deltaY) * 4)); camera.updateProjectionMatrix(); }, { passive: false });
  }

  function onKey(e) {
    if (!D || host.hidden) return;
    const k = e.key.toLowerCase(), down = e.type === 'keydown';
    e.stopPropagation();
    if (k === 'h') { D.horn = down; if (down) { initAudio(); D.vcd = 0; } return e.preventDefault(); }
    if (!down || e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'escape') return close();
    const map = { w: () => setLever(D.lever + 1), arrowup: () => setLever(D.lever + 1), s: () => setLever(D.lever - 1), arrowdown: () => setLever(D.lever - 1), x: () => setLever(COAST), ' ': () => setLever(0), c: cruise, o: toggleDoors, v: ack };
    if (map[k]) { e.preventDefault(); initAudio(); if (!e.repeat) map[k](); }
  }

  function menu() {
    const resume = D.t > 0 && !D.arrived; D.done = true; D.horn = false;
    $('dvCard').innerHTML = `<h2>Drive the Vande Bharat · Patna Jn to Buxar</h2><p>East Central Railway main line. Booked stops at Ara and Buxar. The master controller has emergency brake, BE 100, 66 and 33 %, coast, then TE 33, 66 and 100 %.</p>
<p><b>Keys:</b> W or ↑ one step towards traction · S or ↓ one step towards brake · X coast · Space emergency brake · H horn · C cruise control · O doors · V vigilance / reset · drag to look around.</p>
${resume ? '<button data-a="resume" class="on">Resume this run</button>' : ''}<h4>Start from, train ready to run</h4>${STARTS.map(([s, n]) => `<button data-a="go" data-s="${s}">${n}</button> `).join('')}<h4>Or start with a dead train at Patna Jn</h4><button data-a="cold" data-s="0">Cold start: pantograph, VCB, air, brakes</button>
<p style="color:#5A6778">Effort, weight, braking rates and horn tones follow the manuals. Signals, speed limits, crossings, the neutral section and scenery are made up for practice. This is not a driver-training tool.</p><button data-a="exit">Close</button>`;
    $('dvCard').hidden = false;
  }
  function begin(start, cold) {
    const keep = D ? D.vcdOn : true;
    D = fresh(start); D.start = start; D.vcdOn = keep; D.held = start < HOLD_SIGNAL; $('dvCard').hidden = true;
    chunks.forEach(g => root.remove(g)); chunks.clear(); look = { yaw: 0, pitch: -.11 };
    if (window.DriveTCMS) DriveTCMS.reset(cold, D);
    say(cold ? 'Dead train. Use the switches under the TCMS: pantograph up, VCB close, wait for air, release parking brake.' : 'Move the controller up to TE to start. Obey signals and whistle boards.', 9); ui();
  }

  function setWeather(w) {
    weather = w; if (!scene) return;
    const set = { clear: [0xA9C8EA, 180, 1500, 1, .85], fog: [0xC9CDD1, 15, 260, .75, .25], night: [0x0A1020, 40, 700, .16, .04] }[w];
    scene.background = col(set[0]); scene.fog = new T.Fog(col(set[0]), set[1], set[2]);
    { const top = col({ clear: 0x4C86CF, fog: 0xAEB4BC, night: 0x02040B }[w]), low = col(set[0]), p = sky.geometry.attributes.position, c = [];          // sky: the fog colour at the horizon, deeper overhead
      for (let i = 0; i < p.count; i++) { const k = Math.pow(Math.max(0, Math.min(1, p.getY(i) / 1200)), .7); c.push(low.r + (top.r - low.r) * k, low.g + (top.g - low.g) * k, low.b + (top.b - low.b) * k); }
      sky.geometry.setAttribute('color', new T.Float32BufferAttribute(c, 3)); }
    lights.hemi.intensity = set[3]; lights.sun.intensity = set[4]; lights.head.intensity = w === 'clear' ? 0 : 2.2; lights.cab.intensity = w === 'night' ? .25 : 0;
    const b = host.querySelector('[data-a=weather]'); b.textContent = 'Weather: ' + { clear: 'clear', fog: 'winter fog', night: 'night' }[w];
    chunks.forEach(g => root.remove(g)); chunks.clear();
  }

  function ui() {
    if (!host || !D) return;
    host.querySelectorAll('#dvLever button').forEach(b => b.classList.toggle('on', +b.dataset.n === D.lever));
    const kmh = D.v * 3.6, st = nextStop(), nx = nextStation(), sig = SIGNALS.find(x => x > D.s), dist = m => m >= 950 ? (m / 1000).toFixed(1) + ' km' : Math.max(0, Math.round(m)) + ' m';
    $('dvV').textContent = Math.round(kmh); $('dvV').style.color = kmh > limitAt(D.s) + 2 ? '#B3261E' : '';
    $('dvLim').textContent = limitAt(D.s); const brk = D.edN + D.epN;
    $('dvCtl').textContent = D.penalty ? 'Penalty brake' : D.cruise ? 'Cruise ' + D.cruise : NOTCH[D.lever][1]; $('dvRes').textContent = (D.v > 0 ? Math.round(resistance(D.v) / 1000) : 0) + ' kN';
    $('dvEffL').textContent = brk > 0 ? 'Braking effort' : 'Tractive effort'; $('dvEff').textContent = Math.round((brk > 0 ? brk : D.teN) / 1000) + ' kN';
    $('dvAcc').textContent = (D.v > 0 ? D.ae - resistance(D.v) / MASS : 0).toFixed(2) + ' m/s²';
    $('dvNext').textContent = nx ? nx.en + ' · ' + dist(nx.s - D.s) : '—'; $('dvStop').textContent = st ? st.en + ' · ' + dist(st.s - D.s) : '—';
    $('dvSig').textContent = sig ? ['RED', 'YELLOW', 'DOUBLE YELLOW', 'GREEN'][aspect(sig)] + ' · ' + dist(sig - D.s) : '—';
    $('dvKm').textContent = 'km ' + (D.s / 1000).toFixed(2);
    host.querySelector('[data-a=cruise]').classList.toggle('on', !!D.cruise);
    let msg = D.msgT > 0 ? D.msg : '';
    if (D.vcd > 60 && !D.penalty) msg = 'Vigilance: press V or move the controller';
    else if (!D.penalty && D.s > NEUTRAL[0] && D.s < NEUTRAL[1]) msg = 'Neutral section: VCB open, no traction. Coast through.';
    else if (!msg && D.blocked) msg = 'No traction: ' + D.blocked;
    else if (!msg && D.doors) msg = 'Doors open. Press O to close.';
    else if (!msg && st && st.s - D.s < 1500 && st.s - D.s > 0 && D.v > 1) {                  // braking aid: BE 66 % from here just stops on the mark
      const need = D.v * D.v / (2 * Math.max(1, st.s - D.s)); if (need > .42) msg = 'Brake for ' + st.en + ': ' + dist(st.s - D.s) + ' to the stop mark';
    }
    $('dvMsg').hidden = !msg; $('dvMsg').textContent = msg;
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (ts - last) / 1000 || .016); last = ts;
    const cv = R.domElement, w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.floor(w * R.getPixelRatio()) || cv.height !== Math.floor(h * R.getPixelRatio())) { R.setSize(w, h, false); camera.aspect = w / h; camera.zoom = Math.min(1, w / h / 1.4); camera.updateProjectionMatrix(); }
    if (!D.done) step(dt);
    updateChunks(); updateSignals();
    const phase = D.s % .65; sleepers.position.x = -phase;
    /* oncoming train */
    const o = oncoming; if (!o.g.visible) { o.wait -= dt; if (o.wait < 0 && D.v >= 0 && D.s > 1500 && !(D.s > BRIDGE[0] - 300 && D.s < BRIDGE[1] + 300)) { o.g.visible = true; o.x = 900; } }
    else { o.x -= (D.v + 30) * dt; o.g.position.x = o.x; if (o.x < -240) { o.g.visible = false; o.wait = 40 + Math.random() * 60; } }
    /* cab motion, controls and instruments */
    const sway = Math.min(1, D.v / 35);
    camera.position.set(-.05, 2.86 + Math.sin(D.t * 11) * .003 * sway, -.55 + Math.sin(D.t * 2.3) * .006 * sway);
    camera.rotation.set(0, 0, 0); camera.rotateY(-Math.PI / 2 - look.yaw); camera.rotateX(look.pitch);
    placeDesk(dt);
    uiT += dt; if (uiT > .2) { uiT = 0; drawScreens(); ui(); if (window.DriveTCMS && host.dataset.l !== 'cab') DriveTCMS.draw(); }
    sound(dt);
    R.render(scene, camera);
  }

  function init3d() {
    if (R) return true;
    try { R = new T.WebGLRenderer({ canvas: $('dvGl'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { return false; }
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); R.outputEncoding = T.sRGBEncoding;
    scene = new T.Scene(); root = new T.Group(); scene.add(root);
    camera = new T.PerspectiveCamera(62, 16 / 9, .05, 2500);
    lights.hemi = new T.HemisphereLight(0xEAF2FF, 0x6B6251, 1); lights.sun = new T.DirectionalLight(0xFFF2DA, .85); lights.sun.position.set(-40, 80, 30);
    lights.head = new T.SpotLight(0xFFF4D6, 0, 260, .2, .6, 1.2); lights.head.position.set(3, 3.2, 0); lights.head.target.position.set(80, 0, 0);
    sky = new T.Mesh(new T.SphereGeometry(2100, 24, 12), new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true, fog: false, depthWrite: false })); sky.renderOrder = -1; scene.add(sky);
    lights.cab = new T.PointLight(0xFFE2B8, 0, 3); lights.cab.position.set(.2, 3.3, 0);
    scene.add(lights.hemi, lights.sun, lights.head, lights.head.target, lights.cab);
    buildTrackbed(); buildCab(); buildDesk(); buildSignals(); buildOncoming();
    return true;
  }

  function open() {
    ensureDom(); host.hidden = false; window.DRIVING = true;
    if (!init3d()) { host.hidden = true; window.DRIVING = false; alert('The cab view needs WebGL.'); return; }
    D = fresh(0); D.start = 0; initAudio(); if (window.DriveTCMS) DriveTCMS.reset(false, D); setWeather(weather); menu();
    window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', onKey, true);
    last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function close() {
    cancelAnimationFrame(raf); host.hidden = true; window.DRIVING = false; D.horn = false;
    window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKey, true);
    if (au) { au.ctx.close(); au = null; }
  }

  /* entry points: under "Run train" and in the row of labs */
  const run = $('btnRun');
  if (run) { const b = document.createElement('button'); b.id = 'btnDrive'; b.type = 'button'; b.className = run.className.replace(/\bon\b/, ''); b.textContent = 'Drive from the cab'; b.style.marginTop = '6px'; b.onclick = open; run.insertAdjacentElement('afterend', b); }

  window.__drive = { open, close, begin, doors, setLever, deskAt: (x, y) => { const v = new V3(x - PW / 2, PH / 2 - y, 0).applyMatrix4(desk.face.matrixWorld).project(camera), b = R.domElement.getBoundingClientRect(); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; }, step: (sec, dt = .05) => { for (let t = 0; t < sec; t += dt) step(dt); ui(); }, get state() { return D; }, set weather(w) { setWeather(w); }, look: (y, p) => { look.yaw = y; look.pitch = p; } };
})();
