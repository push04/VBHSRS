/* Train systems, driver display (TCMS), indication lamps, fault injection, tests and data recorder for the cab view.
   Lamp names and colours follow the driver-desk indication panel; limits marked in the screens are from the manuals
   (BC 3.6 / 3.4 bar, MR 8.5–10 bar, leak limit 6.5 ± 0.25 bar in 20 min, battery 95 / 87 V, OHE above 19 kV).
   The live values themselves are simulated. */
(function () {
  'use strict';
  const CARS = ['DTC', 'MC', 'TC', 'MC', 'NDTC', 'MC', 'TC', 'MC', 'NDTC', 'MC', 'TC', 'MC', 'MC', 'TC', 'MC', 'DTC'];
  const BU = i => i >> 2, MCS = CARS.map((c, i) => c === 'MC' ? i : -1).filter(i => i >= 0);
  const name = i => 'C' + (i + 1) + ' ' + CARS[i];
  const near = (v, to, rate, dt) => v + Math.max(-rate * dt, Math.min(rate * dt, to - v));
  const lag = (v, to, tau, dt) => v + (to - v) * Math.min(1, dt / tau);

  let S, D, host, tab = 'rake', holding = false, api;

  function fresh(cold) {
    return {
      t: 0, cold, born: Date.now(), history: [], energy: { km: 0, trac: 0, regen: 0, aux: 0 }, aac: cold ? 3.5 : 7.5, aacRun: false, mr: cold ? 6.2 : 9.6, bp: 5, battery: cold ? 108 : 110.5, comp: false, compCut: false, compRun: false,
      bu: [0, 1, 2, 3].map(() => ({ panto: cold ? 0 : 1, pantoUp: !cold, pantoT: 0, vcb: !cold, ohe: 25, trafo: 42, acu: !cold, fault: {}, current: 0, mac: 'AUTO', iso: false, pantoDown: cold, vcbOpen: false })),
      car: CARS.map((c, i) => ({ type: c, pb: cold, bc: [0, 0], iso: [false, false], spring: true, air: 4.4, doorFault: false, doorIso: false, bogie: [false, false], door: 0, pbStuck: false, pbOv: false, spOv: false, tci: false, tcTrip: false, motor: 45, gear: 48, box: 38, hot: false, cabin: 24 + (i % 3) * .3, hvac: !cold })),
      oheFail: false, leak: 0, compBad: -1, events: [], faults: new Map(), side: 'both', adcr: false, hold: false, testTrack: false, rec: [], recT: 0, emOff: false, test: {}, dist: 0, kw: 0
    };
  }

  const event = (text, kind) => { S.events.unshift({ t: S.t, text, kind: kind || 'info' }); if (S.events.length > 60) S.events.pop(); };
  /* [interface, category, code] by fault family; codes are the troubleshooting manual's, for basic unit 1 */
  const META = { pb: ['CCU', 'A', 12338], bat95: ['ACU', 'B', 23], bat87: ['ACU', 'A', 24], add: ['PANTO', 'A', 623], iso: ['BCU', 'B', 1025], spr: ['SUSP', 'B', ''], mot: ['LTC', 'B', 666], bog: ['CCU', 'B', 13400],
    mrlow: ['BCU', 'A', ''], ohe: ['HT', 'A', ''], acu: ['ACU', 'A', ''], tf: ['LTC', 'B', ''], tc: ['LTC', 'A', ''], door: ['DCU', 'B', ''], box: ['BOGIE', 'A', ''], comp: ['MAC', 'B', ''] };
  function setFault(k, on, text) {
    if (on && !S.faults.has(k)) {
      const fam = k.replace(/\d+$/, ''), n = k.slice(fam.length), m = META[fam] || ['TCMS', 'B', ''];
      const unit = n === '' ? (fam === 'comp' ? S.compBad : -1) : ['acu', 'add', 'tf'].includes(fam) ? +n : BU(+n);
      const h = { t: S.t, text: text.replace(/^2\.\d+ /, ''), bu: unit, iface: m[0], cat: m[1], code: unit > 0 ? '' : m[2] };
      S.faults.set(k, h); S.history.unshift(h); if (S.history.length > 200) S.history.pop(); event(h.text, 'fault');
    } else if (!on && S.faults.has(k)) { const h = S.faults.get(k); h.end = S.t; event('Cleared: ' + h.text, 'ok'); S.faults.delete(k); }
  }

  /* ───────────── systems ───────────── */
  const powered = b => S.bu[b].vcb && S.bu[b].ohe > 19;
  const tcOk = i => !(S.car[i].bogie[0] && S.car[i].bogie[1]) && !S.car[i].tci && !S.car[i].tcTrip && powered(BU(i));
  const share = i => (2 - S.car[i].bogie[0] - S.car[i].bogie[1]) / 2;

  function step(dt, drive) {
    D = drive; if (!S) return; S.t += dt;
    const neutral = D.neutral, speed = D.v * 3.6;
    /* overhead supply, pantographs, breakers */
    S.bu.forEach((u, b) => {
      u.ohe = S.oheFail || neutral ? 0 : 25 - .7 * Math.abs(u.current) / 200 + .12 * Math.sin(S.t * .7 + b);
      u.panto = near(u.panto, u.pantoUp && S.aac > 5.3 ? 1 : 0, 1 / (u.pantoUp ? 7.5 : 6), dt);
      if (u.vcb && (u.panto < 1 || S.oheFail || S.emOff)) { u.vcb = false; event('BU' + (b + 1) + ': VCB opened' + (S.oheFail ? ' (no OHE)' : ''), 'warn'); }
      if (u.reclose && u.panto === 1 && u.ohe > 19) { u.vcb = true; u.reclose = false; }
      u.acu = powered(b) && !u.fault.acu;
      if (u.vcb && u.vcbOpen) u.vcb = false;
    });
    const anyPower = [0, 1, 2, 3].some(powered);
    /* air: the auxiliary compressor serves the pantographs, main compressors (one per basic unit) the train */
    if (S.aac < 6) S.aacRun = true; if (S.aac > 8) S.aacRun = false;
    S.aac = Math.max(0, Math.min(8.2, S.aac + (S.aacRun && S.battery > 87 ? .22 : -.0005) * dt));
    if (S.mr < 8.5) S.compRun = true; if (S.mr >= 10) S.compRun = false;
    const running = S.compCut ? 0 : S.bu.filter((u, b) => u.acu && S.compBad !== b && u.mac !== 'OFF' && (u.mac === 'ON' || S.compRun)).length;
    S.comp = running;
    const brakeCmd = S.hold && D.v < .1 ? Math.max(.66, D.brakeFrac) : D.brakeFrac, use = .0022 + S.leak + Math.abs(brakeCmd - (S.lastBrake || 0)) * .35 / Math.max(dt, .001) + (S.car.some(c => c.door > 0 && c.door < 1) ? .01 : 0);
    S.lastBrake = brakeCmd;
    S.mr = Math.max(0, Math.min(10.05, S.mr + (running * .028 - use) * dt));
    S.bp = lag(S.bp, D.emergency ? 0 : Math.min(5, Math.max(0, S.mr)), D.emergency ? .7 : 2.5, dt);
    /* brake cylinders: trailer cars brake on air; motor cars only for what regeneration does not give */
    const total = D.edN + D.epN, regenShare = total > 0 ? D.edN / total : 0;
    S.car.forEach((c, i) => {
      const motor = c.type === 'MC', full = motor ? 3.6 : 3.4;
      let p = D.emergency ? full : brakeCmd * full * (motor && tcOk(i) ? 1 - regenShare : 1);
      if (D.v < .05 && brakeCmd === 0 && !c.pb) p = 0;
      p = Math.min(p, Math.max(0, S.mr - .3));
      for (let k = 0; k < 2; k++) c.bc[k] = lag(c.bc[k], c.iso[k] ? 0 : p, .6, dt);
      c.air = lag(c.air, c.spring ? 4.4 : .3, 3, dt);
    });
    /* traction: current, temperatures */
    const eff = (D.teN - D.edN) / 806.4e3, working = MCS.filter(tcOk).length || 1;
    MCS.forEach(i => {
      const c = S.car[i], load = tcOk(i) ? Math.abs(eff) * 8 / working : 0;
      c.amps = load * 145;
      c.motor = lag(c.motor, 42 + load * load * 95 - Math.min(12, speed * .08), 140, dt);
      c.gear = lag(c.gear, 40 + speed * .28, 260, dt);
    });
    S.kw = (D.teN * D.v - D.edN * D.v * .85) / 1000 / .9 + [0, 1, 2, 3].filter(b => S.bu[b].acu).length * 160;
    const fed = [0, 1, 2, 3].filter(powered);
    S.bu.forEach((u, b) => { u.current = fed.includes(b) ? S.kw / fed.length / Math.max(u.ohe, 19) : 0; u.trafo = lag(u.trafo, 40 + Math.abs(u.current) * .22, 300, dt); });
    const E = S.energy, hours = dt / 3600, auxKw = S.bu.filter(u => u.acu).length * 160;
    E.km += D.v * dt / 1000; E.trac += D.teN * D.v / 1000 / .9 * hours; E.regen += D.edN * D.v / 1000 * .85 * hours; E.aux += auxKw * hours;
    S.battery = near(S.battery, S.bu.some(u => u.acu) ? 111 : 80, S.bu.some(u => u.acu) ? .6 : .035 * (1 + S.car.filter(c => c.hvac).length / 8), dt);
    S.car.forEach(c => { c.box = lag(c.box, c.hot ? 118 : 34 + speed * .12, c.hot ? 22 : 200, dt); c.cabin = lag(c.cabin, c.hvac && anyPower ? 24 : 31, 400, dt); });
    /* doors */
    const want = D.doors ? 1 : 0;
    S.car.forEach(c => { if (!c.doorIso) c.door = near(c.door, c.doorFault ? Math.max(want, .4) : want, .25, dt);      /* an obstructed door stays part open */ });

    monitor(); runTests(dt);
    if (S.testTrack && !S.test.id && D.v < .05) { S.testTrack = false; event('Test section cleared: line limits and signals apply again'); }
    S.recT += dt; if (S.recT >= 1) { S.recT = 0; record(); }
  }

  function monitor() {
    setFault('mrlow', S.mr < 7.5, 'Main reservoir pressure below 7.5 bar');
    setFault('bat95', S.battery < 95 && S.battery >= 87, '2.23 Battery voltage less than 95 V');
    setFault('bat87', S.battery < 87, '2.24 Battery voltage less than 87 V: load may be on battery');
    setFault('pb', S.car.some(c => c.pb) && D.v > .1 || S.car.some(c => c.pb) && D.teWanted, '2.507 At least one parking brake applied in rake, traction prohibited');
    setFault('ohe', S.oheFail, 'OHE supply lost');
    S.bu.forEach((u, b) => {
      setFault('acu' + b, !!u.fault.acu, 'BU' + (b + 1) + ': auxiliary converter tripped');
      setFault('add' + b, !!u.fault.add, 'BU' + (b + 1) + ': pantograph dropped by ADD (carbon strip), other units stay powered');
      setFault('tf' + b, u.trafo > 95, 'BU' + (b + 1) + ': transformer oil temperature high');
    });
    S.car.forEach((c, i) => {
      setFault('tc' + i, c.tcTrip, name(i) + ': traction converter tripped');
      setFault('door' + i, c.doorFault && !c.doorIso, name(i) + ': door obstructed, not closing');
      setFault('bog' + i, c.bogie[0] || c.bogie[1], name(i) + ': traction bogie cut out from DDU');
      setFault('spr' + i, !c.spring, name(i) + ': air spring deflated, restrict to 60 km/h');
      setFault('iso' + i, c.iso[0] || c.iso[1], name(i) + ': bogie brake isolated');
      setFault('box' + i, c.box > 90, name(i) + ': axle box temperature above 90 °C, stop and examine');
      setFault('mot' + i, c.type === 'MC' && c.motor > 150, name(i) + ': motor stator temperature high');
    });
    setFault('comp', S.compBad >= 0, 'Compressor BU' + (S.compBad + 1) + ' failed');
  }

  /* what the systems allow the train to do; read by the driving code every tick */
  function limits() {
    if (!S) return { te: 1, ed: 1, brk: 1, block: '', max: 999 };
    const ok = MCS.filter(tcOk).reduce((n, i) => n + share(i), 0) / MCS.length;
    const iso = S.car.reduce((n, c) => n + c.iso[0] + c.iso[1], 0);
    let block = '';
    if (S.car.some(c => c.pb && !c.pbOv)) block = 'Parking brake applied';
    else if (!S.adcr && S.car.some(c => c.door > .02 && !c.doorIso)) block = 'A door is not closed';
    else if (S.mr < 6) block = 'Main reservoir pressure too low';
    else if (S.emOff) block = 'Emergency off';
    else if (!ok) block = 'No traction power: check pantograph and VCB';
    return { te: ok, ed: ok, brk: (1 - iso / 32) * Math.min(1, S.mr / 6), block, testing: S.testTrack, hold: S.hold, adcr: S.adcr, max: S.car.some(c => !c.spring && !c.spOv) ? 60 : 999, parked: S.car.filter(c => c.pb).length / 16 };
  }

  /* ───────────── indication lamps (driver-desk panel 6) ───────────── */
  const lamps = () => [
    ['NOT ALL PANTO UP', 'y', S.bu.some(u => u.panto < 1)], ['NOT ALL VCB CLOSE', 'y', S.bu.some(u => !u.vcb)], ['EMR. BRAKE', 'r', D.emergency], ['EMR. OFF', 'r', S.emOff],
    ['MIN 1 PB APPLIED', 'r', S.car.some(c => c.pb)], ['MIN 1 AS FAILURE', 'y', S.car.some(c => !c.spring)], ['MIN 1 BRAKE APPLIED', 'r', S.car.some(c => c.bc[0] > .3 || c.bc[1] > .3)], ['MIN 1 DOOR OPENED', 'r', S.car.some(c => c.door > .02 && !c.doorIso)],
    ['AC FAULT', 'r', S.bu.some(u => u.fault.acu)], ['SPARE', 'y', false], ['MIN 1 VCB CLOSED', 'b', S.bu.some(u => u.vcb)], ['RDM', 'b', false],
    ['OHE AVAILABLE', 'g', S.bu.some(u => u.panto === 1 && u.ohe > 19)], ['ALL DOORS CLOSED', 'g', S.car.every(c => c.door <= .02 || c.doorIso)], ['SINGLE UNIT OPERATION', 'y', S.bu.filter(u => u.vcb).length === 1], ['TCN FAILURE', 'r', false]];

  /* ───────────── commands ───────────── */
  const cmd = {
    panto: () => { const up = !S.bu.some(u => u.pantoUp); S.bu.forEach(u => { if (u.iso) return; u.pantoUp = up; u.pantoDown = !up; if (up) u.fault.add = false; }); event(up ? 'Pantograph raise command' : 'Pantograph lower command'); if (up && S.aac <= 5.3) event('Auxiliary air below 5.3 bar: pantograph waits for the auxiliary compressor', 'warn'); },
    vcb: () => { if (S.bu.some(u => u.vcb)) { S.bu.forEach(u => u.vcb = false); return event('VCB open command'); } S.emOff = false; let n = 0; S.bu.forEach(u => { u.vcbOpen = false; if (u.panto === 1 && u.ohe > 19 && !u.iso) { u.vcb = true; n++; } }); event(n ? 'VCB closed in ' + n + ' basic unit(s)' : 'VCB will not close: raise the pantograph and check OHE', n ? 'info' : 'warn'); },
    pb: () => { if (D.v > .1) return event('Parking brake is not operated while moving', 'warn'); const on = !S.car.some(c => c.pb); S.car.forEach(c => c.pb = on); event(on ? 'Parking brake applied' : 'Parking brake released'); },
    comp: () => { S.compCut = !S.compCut; event(S.compCut ? 'All compressors cut out from DDU' : 'Compressors cut in'); },
    hvac: () => { const on = !S.car[0].hvac; S.car.forEach(c => c.hvac = on); event(on ? 'RMPU on' : 'RMPU off'); },
    emoff: () => { S.emOff = !S.emOff; if (S.emOff) S.bu.forEach(u => u.vcb = false); event(S.emOff ? 'Emergency off pressed: all VCBs open' : 'Emergency off released', 'warn'); },
    reset: () => { S.car.forEach(c => c.tcTrip = false); S.bu.forEach(u => u.fault.acu = false); event('Fault reset command'); }
  };

  const INJECT = [
    ['door', 'Door obstructed', 'car', c => c.doorFault = true, 'Door stays part open, MIN 1 DOOR OPENED lamp, traction blocked. Door screen, or isolate that door.'],
    ['trip', 'Traction converter trip', 'mc', c => c.tcTrip = true, 'Red LC and M tiles, one bar falls to 0 on Drive/Brake, 7 of 8 motor cars pull. FAULT RESET clears it.'],
    ['pbs', 'Parking brake stuck on', 'car', c => { c.pb = true; c.pbStuck = true; }, 'MIN 1 PB APPLIED lamp, traction blocked. Parking Brake Override on the train control menu lets you move.'],
    ['bogie', 'Bogie brake isolated', 'car', c => c.iso[0] = true, 'That bogie shows 0 bar on the Brake screen under braking; braking effort is reduced.'],
    ['spring', 'Air spring puncture', 'car', c => c.spring = false, 'MIN 1 AS FAILURE lamp, speed limited to 60 km/h. Air Spring screen shows the pressure fall.'],
    ['axle', 'Hot axle box', 'car', c => c.hot = true, 'Temperature climbs past 90 °C in about half a minute, then a fault is logged. Recorder shows it.'],
    ['acu', 'Auxiliary converter trip', 'bu', u => u.fault.acu = true, 'AC FAULT lamp, red ACM tile, battery charger and compressor of that unit stop. FAULT RESET clears it.'],
    ['add', 'Pantograph carbon strip broken', 'bu', u => { u.fault.add = true; u.pantoUp = false; u.vcb = false; }, 'That unit only loses its pantograph and VCB; the other three keep pulling.'],
    ['compf', 'Compressor failure', 'bu', (u, b) => S.compBad = b, 'Red compressor tile; the other compressors keep up the main reservoir, more slowly.'],
    ['leak', 'Main reservoir pipe leak', '', () => S.leak = .2, 'MR gauge falls; below 7.5 bar a fault is logged, below 6 bar traction is blocked.'],
    ['ohe', 'OHE supply failure', '', () => S.oheFail = true, 'OHE 0 kV, all VCBs open, no traction, battery starts to drain.']];
  const whereList = id => { const k = (INJECT.find(x => x[0] === id) || INJECT[0])[2]; return k === 'bu' ? [0, 1, 2, 3].map(b => [b, 'Basic unit ' + (b + 1)]) : k === 'mc' ? MCS.map(i => [i, name(i)]) : k === 'car' ? CARS.map((c, i) => [i, name(i)]) : [[0, 'Whole train']]; };
  function inject(id, sel) {
    const f = INJECT.find(x => x[0] === id); if (!f) return;
    if (f[2] === 'bu') f[3](S.bu[sel % 4], sel % 4); else if (f[2] === 'mc') f[3](S.car[CARS[sel] === 'MC' ? sel : MCS[sel % 8]]); else f[3](S.car[sel]);
    if (id === 'add' || id === 'ohe') S.bu.forEach((u, b) => { if (id === 'ohe' ? u.vcb : b === sel % 4) u.reclose = true; });
    note = f[4];
    event('Fault injected: ' + f[1], 'warn');
  }
  function repair() {
    S.car.forEach(c => { if (c.pbStuck) c.pb = false; Object.assign(c, { doorFault: false, doorIso: false, bogie: [false, false], tci: false, tcTrip: false, iso: [false, false], spring: true, hot: false, pbStuck: false, pbOv: false, spOv: false }); });
    S.bu.forEach(u => { if (u.fault.add) { u.pantoUp = true; u.pantoDown = false; } u.fault = {}; u.mac = 'AUTO'; });
    S.leak = 0; S.compBad = -1; S.oheFail = false; S.adcr = false; note = ''; event('All injected faults repaired', 'ok');
  }

  /* ───────────── tests ───────────── */
  const TESTS = [
    ['brake', 'Static brake test', 'Stand still with the parking brake released. Hold BE 100 % for 3 s, then coast for 4 s. Every car is read: motor 3.6 bar, trailer 3.4 bar, then zero.'],
    ['leak', 'Main reservoir leakage test', 'Stand still. All compressors are cut out and 20 minutes are run at 20 × speed. Pressure must not fall below 6.5 ± 0.25 bar.'],
    ['panto', 'Pantograph raise time', 'Stand still with pantographs down, then start. Raising must take 10 s or less.'],
    ['door', 'Door operation', 'Stand still at any place, then start. All doors open and close; each travel is 4 ± 1 s.'],
    ['fsb', 'Full-service brake performance', 'Start, run above 100 km/h, then BE 100 % to a stop. Average deceleration must be 0.8 to 1.0 m/s².'],
    ['eb', 'Emergency brake distance', 'Start, run above 100 km/h, then emergency brake. From 160 km/h the specification is under 1,250 m.'],
    ['acc', 'Acceleration 0–100 km/h', 'Start from standstill, then TE 100 % until 100 km/h.']];

  function startTest(id) {
    const T = S.test; S.test = { id, step: 0, clock: 0, results: T.results || {}, note: '' };
    const t = S.test, done = (ok, text) => finishTest(ok, text);
    if ((id === 'fsb' || id === 'eb' || id === 'acc') && D.v <= .1) { S.testTrack = true; api.clear(); S.car.forEach(c => { c.pb = false; c.door = 0; }); event('Test section given: line speed limit, signals and vigilance are not applied'); }
    if ((id === 'leak' || id === 'panto' || id === 'door' || id === 'acc' || id === 'brake') && D.v > .1) return done(false, 'The train must be standing.');
    if (id === 'leak') { t.was = S.compCut; S.compCut = true; }
    if (id === 'panto') { if (S.bu.some(u => u.panto > 0)) { S.bu.forEach(u => { u.pantoUp = false; }); t.note = 'Lowering first…'; } }
    if (id === 'door') { api.doors(true); }
    event('Test started: ' + TESTS.find(x => x[0] === id)[1]);
  }
  function finishTest(ok, text) {
    const t = S.test, label = TESTS.find(x => x[0] === t.id)[1];
    t.results[label] = { ok, text, t: S.t }; if (t.id === 'leak' && t.was !== undefined) S.compCut = t.was;
    event(label + ': ' + (ok ? 'PASS. ' : 'FAIL. ') + text, ok ? 'ok' : 'fault'); S.test = { results: t.results };
  }
  function runTests(dt) {
    const t = S.test; if (!t.id) return; const speed = D.v * 3.6;
    if (t.id === 'brake') {
      if (t.step === 0) { t.clock = D.lever === 1 && D.v < .05 ? t.clock + dt : 0; t.note = 'Waiting for BE 100 %  ' + t.clock.toFixed(0) + ' s';
        if (t.clock >= 3) { t.bad = S.car.map((c, i) => c.bc.some(p => Math.abs(p - (c.type === 'MC' ? 3.6 : 3.4)) > .2) ? name(i) : null).filter(Boolean); t.step = 1; t.clock = 0; } }
      else { t.clock = D.lever === 4 ? t.clock + dt : 0; t.note = 'Applied readings taken. Move to coast.';
        if (t.clock >= 4) { const held = S.car.map((c, i) => c.bc.some(p => p > .2) ? name(i) : null).filter(Boolean); finishTest(!t.bad.length && !held.length, t.bad.length ? 'Wrong applied pressure: ' + t.bad.join(', ') : held.length ? 'Not released: ' + held.join(', ') : 'All 16 cars applied and released correctly.'); } }
    } else if (t.id === 'leak') {
      t.clock += dt * 20; const extra = dt * 19, drop = (.0022 + S.leak) * extra; S.mr = Math.max(0, S.mr - drop);
      t.note = (t.clock / 60).toFixed(1) + ' of 20 min · MR ' + S.mr.toFixed(2) + ' bar';
      if (t.clock >= 1200) finishTest(S.mr >= 6.25, 'MR ' + S.mr.toFixed(2) + ' bar after 20 min (limit 6.5 ± 0.25).');
    } else if (t.id === 'panto') {
      if (t.step === 0) { if (S.bu.every(u => u.panto === 0)) { t.step = 1; t.clock = 0; S.bu.forEach(u => u.pantoUp = true); } }
      else { t.clock += dt; t.note = 'Raising… ' + t.clock.toFixed(1) + ' s'; if (S.bu.every(u => u.panto === 1)) finishTest(t.clock <= 10, t.clock.toFixed(1) + ' s (limit 10 s).'); else if (t.clock > 30) finishTest(false, 'Did not rise: check auxiliary air (' + S.aac.toFixed(1) + ' bar).'); }
    } else if (t.id === 'door') {
      t.clock += dt; const open = S.car.filter(c => c.door > .99).length, shut = S.car.filter(c => c.door <= .02).length;
      if (t.step === 0) { t.note = 'Opening… ' + open + ' of 16 cars'; if (open === 16) { t.open = t.clock; t.step = 1; t.clock = 0; api.doors(false); } else if (t.clock > 8) finishTest(false, open + ' of 16 cars opened.'); }
      else { t.note = 'Closing… ' + shut + ' of 16 cars'; if (shut === 16) { const c = t.clock - 3; finishTest(t.open <= 5 && c <= 5, 'Open ' + t.open.toFixed(1) + ' s, close ' + c.toFixed(1) + ' s after the 3 s warning.'); } else if (t.clock > 14) finishTest(false, 'Not closed: ' + S.car.map((c, i) => c.door > .02 ? name(i) : null).filter(Boolean).join(', ')); }
    } else if (t.id === 'fsb' || t.id === 'eb') {
      const lever = t.id === 'fsb' ? 1 : 0;
      if (t.step === 0) { if (!S.testTrack) return finishTest(false, 'Start this test from a standstill.'); t.note = 'Run above 100 km/h, then ' + (lever ? 'BE 100 %' : 'emergency brake') + '.'; if (D.lever === lever && speed >= 100) { t.step = 1; t.clock = 0; t.v0 = D.v; t.s0 = D.s; } }
      else { t.clock += dt; t.note = 'Braking from ' + Math.round(t.v0 * 3.6) + ' km/h… ' + Math.round(D.s - t.s0) + ' m';
        if (D.lever !== lever) finishTest(false, 'Handle moved during the test.');
        else if (D.v < .05) { const m = D.s - t.s0, a = t.v0 * t.v0 / 2 / m; if (lever) finishTest(a >= .75 && a <= 1.05, Math.round(m) + ' m in ' + t.clock.toFixed(0) + ' s from ' + Math.round(t.v0 * 3.6) + ' km/h, average ' + a.toFixed(2) + ' m/s².'); else { const lim = 1250 * Math.pow(t.v0 * 3.6 / 160, 2); finishTest(m <= lim, Math.round(m) + ' m from ' + Math.round(t.v0 * 3.6) + ' km/h (limit ' + Math.round(lim) + ' m, scaled from 1,250 m at 160).'); } } }
    } else if (t.id === 'acc') {
      if (t.step === 0) { t.note = 'Apply TE 100 %.'; if (D.v > .05) t.step = 1; }
      else { t.clock += dt; t.note = t.clock.toFixed(1) + ' s · ' + Math.round(speed) + ' km/h'; if (speed >= 100) finishTest(t.clock <= 65, '0–100 km/h in ' + t.clock.toFixed(1) + ' s.'); else if (t.clock > 120) finishTest(false, 'Did not reach 100 km/h.'); }
    }
  }

  /* ───────────── recorder ───────────── */
  const COLS = [['time_s', () => S.t.toFixed(0)], ['km', () => (D.s / 1000).toFixed(3)], ['speed_kmh', () => (D.v * 3.6).toFixed(1)], ['accel_ms2', () => D.accel.toFixed(3)], ['controller', () => D.leverName],
    ['te_kN', () => (D.teN / 1000).toFixed(0)], ['regen_kN', () => (D.edN / 1000).toFixed(0)], ['air_brake_kN', () => (D.epN / 1000).toFixed(0)], ['mr_bar', () => S.mr.toFixed(2)], ['bp_bar', () => S.bp.toFixed(2)],
    ['bc_C2_MC_bar', () => S.car[1].bc[0].toFixed(2)], ['bc_C3_TC_bar', () => S.car[2].bc[0].toFixed(2)], ['ohe_kV', () => Math.max(0, ...S.bu.map(u => u.panto === 1 ? u.ohe : 0)).toFixed(1)], ['line_A_BU1', () => S.bu[0].current.toFixed(0)], ['power_kW', () => S.kw.toFixed(0)],
    ['battery_V', () => S.battery.toFixed(1)], ['trafo_BU1_C', () => S.bu[0].trafo.toFixed(1)], ['motor_C2_C', () => S.car[1].motor.toFixed(1)], ['axlebox_max_C', () => Math.max(...S.car.map(c => c.box)).toFixed(1)]];
  function record() { S.rec.push(COLS.map(c => c[1]())); if (S.rec.length > 7200) S.rec.shift(); }
  const csv = () => [COLS.map(c => c[0]).join(',')].concat(S.rec.map(r => r.join(','))).join('\n');
  function download() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv()], { type: 'text/csv' })); a.download = 'vande-bharat-run.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function chart(cv) {
    const g = cv.getContext('2d'), W = cv.width = cv.clientWidth, H = cv.height = 300, rows = S.rec.slice(-180);
    g.fillStyle = '#0A1017'; g.fillRect(0, 0, W, H);
    [['Speed km/h', 2, 0, 180, '#FFFFFF'], ['Tractive / braking effort kN', null, -900, 900, '#3BE37A'], ['Main reservoir bar', 8, 0, 11, '#4FB8FF'], ['Brake cylinder C3 bar', 11, 0, 4, '#FFB000']].forEach(([label, col, lo, hi, colour], k) => {
      const y0 = k * 75, val = r => col === null ? (+r[5]) - (+r[6]) - (+r[7]) : +r[col];
      g.strokeStyle = '#243241'; g.lineWidth = 1; g.strokeRect(.5, y0 + .5, W - 1, 74);
      if (lo < 0) { g.beginPath(); g.moveTo(0, y0 + 37); g.lineTo(W, y0 + 37); g.stroke(); }
      g.fillStyle = '#8FA3B8'; g.font = '11px Inter, sans-serif'; g.fillText(label + (rows.length ? '   ' + val(rows[rows.length - 1]).toFixed(col === 2 || col === null ? 0 : 2) : ''), 6, y0 + 14);
      g.strokeStyle = colour; g.lineWidth = 1.5; g.beginPath(); rows.forEach((r, i) => { const x = i / 179 * W, y = y0 + 72 - (Math.max(lo, Math.min(hi, val(r))) - lo) / (hi - lo) * 68; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    });
  }

  const f = (v, d) => v.toFixed(d || 0);
  const trainKv = () => Math.max(0, ...S.bu.map(u => u.panto === 1 ? u.ohe : 0));     // any raised pantograph, not just unit 1

  /* ───────────── the driver display, drawn after the maker's screen pictures (MAE675 V2) ───────────── */
  const TITLES = { rake: 'RAKE INFORMATION', unit: 'BASIC UNIT', drive: 'Drive/Brake', detail: 'Detailed View', energy: 'Energy OverView', brake: 'Brake Screen', spring: 'Air spring / EP Overview Screen', events: 'Entire Faults Archive', maint: 'Maintenance Mode', control: 'Train Control settings', acu: 'Auxiliary Converter', pbov: 'Parking Brake', spov: 'Air Spring Override', panto: 'Panto and VCB Status', bogie: 'All Bogie Status', buiso: 'Basic Unit Isolation', mac: 'MAC Control Isolation', ep: 'EP Isolation', rmpu: 'RMPU Control Status', door: 'DCU Control Settings', legend: 'LEGENDS INFORMATION' };
  const key = (label, go, cls) => ({ label, go, cls });
  const KEYS = () => {
    const rake = key('RAKE', 'p:rake');
    if (tab === 'rake') return [key('Drive/Brake', 'p:drive'), key('Detailed<br>View', 'p:detail'), key('EnrgyOver', 'p:energy'), key('Brake', 'p:brake'), key('Login', '', 'off'), key('Events', 'p:events'), key('Drv Msgs', '', 'off'), key('Maint.Mode', 'p:maint'), key('Legends', 'p:legend'), key('Brightness', 'bright'), key('Door', 'p:door')];
    if (tab === 'drive') return [off('EP Brake<br>WSP Test'), key('EP Cock<br>ISO', 'p:ep'), key('Door TL', 'p:door'), key('High<br>Voltage', 'p:panto'), off('PIS'), off('IDL<br>Stop'), key('ACU', 'p:acu'), off('Train CFG'), key('Air Spring', 'p:spring'), rake, key('', '')];
    if (tab === 'unit' || tab === 'spring' || tab === 'ep' || tab === 'pbov' || tab === 'spov') return [0, 1, 2, 3].map(b => key('BU-' + (b + 1), 'u:' + b, b === bu ? 'sel' : '')).concat(key('', ''), key('', ''), key('', ''), key('', ''), ['ep', 'pbov', 'spov'].includes(tab) ? key('Exit', 'p:control') : rake, key('', ''));
    if (tab === 'events') { const k = (l, v) => key(l, 'f:' + v, filter === v ? 'sel' : ''); return [key('Page<br>up', 'pg:-1'), key('Page<br>down', 'pg:1'), k('ALL', 'all')].concat([0, 1, 2, 3].map(b => k('BU' + (b + 1), 'b' + b)), key('', ''), key('', ''), rake, key('', '')); }
    const exit = ['panto', 'bogie', 'buiso', 'mac', 'rmpu', 'door', 'pbov', 'spov'].includes(tab) ? key('Exit', 'p:control') : tab === 'control' ? key('PREV', 'p:maint') : rake;
    return Array(9).fill(0).map(() => key('', '')).concat(exit, key('', ''));
  };

  /* symbol tiles: white ready/off, blue on, red fault, yellow isolated, grey not ready */
  const ICON = {
    cab: '<text x="16" y="10">Cab</text><circle cx="16" cy="18" r="4"/><path d="M13 21l-2 9h10l-2-9"/>',
    panto: '<path d="M7 27h19M23 27L8 20l17-8M9 11h17"/>', srs: '<rect x="6" y="6" width="20" height="15"/><path d="M10 10l8 7M9 25h14"/>', vcb: '<text x="16" y="11">VCB</text><path d="M4 23h8l11-8M22 23h6M22 19v8"/>',
    fault: '<rect x="4" y="7" width="24" height="18" rx="4"/><path d="M8 12h7v4H8zM18 12h7v4h-7zM10 21h1M22 21h1"/>', loop: '<text x="16" y="20" font-size="10">Loop</text>',
    bell: '<path d="M8 22c3-3 1-13 8-13s5 10 8 13zM14 25a2 2 0 004 0"/>', lc: '<rect x="7" y="4" width="18" height="17"/><path d="M7 21L25 4M10 9q2-3 4 0t4 0M17 17h5M17 14h5"/><text x="16" y="30" font-size="8">LC</text>',
    acm: '<rect x="7" y="4" width="18" height="17"/><path d="M7 21L25 4M10 8h5M10 11h5M16 17q2-3 4 0t4 0"/><text x="16" y="30" font-size="8">ACM</text>',
    motor: '<circle cx="15" cy="17" r="10"/><text x="15" y="21" font-size="11">M</text>', light: '<circle cx="16" cy="11" r="6"/><path d="M13 17h6v8h-6z"/>',
    acc: '<text x="16" y="20" font-size="10">ACC</text>', park: '<circle cx="16" cy="16" r="8"/><path d="M6 8q-5 8 0 16M26 8q5 8 0 16"/><text x="16" y="20" font-size="11">P</text>',
    brake: '<circle cx="16" cy="16" r="8"/><path d="M6 8q-5 8 0 16M26 8q5 8 0 16"/>', comp: '<circle cx="16" cy="16" r="11"/><path d="M9 9l18 4M9 23l18-4"/><text x="14" y="20" font-size="9">M</text>'
  };
  const tile = (icon, state, n) => `<i class="t ${state}"><svg viewBox="0 0 32 32">${ICON[icon]}${n ? `<text x="28" y="9" font-size="8">${n}</text>` : ''}</svg></i>`;
  const cars = b => [0, 1, 2, 3].map(k => b * 4 + k);
  function tiles(list, b) {
    const u = S.bu[b], cs = list.map(i => S.car[i]), mcs = list.filter(i => CARS[i] === 'MC').map(i => [S.car[i], i]);
    const cab = list.includes(0) || list.includes(15);
    const one = (icon, n) => { const [c, i] = mcs[n]; return tile(icon, c.tcTrip ? 'red' : c.tci || c.bogie[0] && c.bogie[1] ? 'yel' : tcOk(i) ? 'blu' : 'gry', n + 1); };
    return tile('cab', list.includes(0) ? 'blu' : cab ? 'wht' : 'gry') + tile('panto', u.fault.add ? 'red' : u.iso ? 'yel' : u.panto === 1 ? 'blk-y' : u.panto > 0 ? 'blu' : 'wht') + tile('vcb', u.iso ? 'yel' : u.vcb ? 'blk-y' : 'wht')
      + tile('fault', [...S.faults.values()].some(f => f.bu === b) ? 'red' : 'wht') + tile('loop', cs.some(c => c.door > .02 && !c.doorIso || c.pb) ? 'red' : 'wht') + tile('bell', 'wht')
      + (mcs.length === 2 ? [0, 1].map(n => one('lc', n) + tile('acm', u.fault.acu ? 'red' : u.acu ? 'blu' : 'gry', n + 1) + one('motor', n)).join('') : mcs.length ? one('lc', 0) + one('motor', 0) + tile('acm', u.fault.acu ? 'red' : u.acu ? 'blu' : 'gry', 1) : tile('acm', u.fault.acu ? 'red' : u.acu ? 'blu' : 'gry', 1))
      + tile('srs', 'wht') + tile('light', u.acu ? 'blu' : 'gry')
      + tile('acc', S.aacRun ? 'blu' : 'wht') + tile('park', cs.some(c => c.pb) ? 'red' : 'blu') + tile('brake', cs.some(c => c.iso[0] || c.iso[1]) ? 'yel' : cs.some(c => c.bc[0] > .3) ? 'red' : 'blu')
      + tile('comp', S.compBad === b ? 'red' : u.mac === 'OFF' || S.compCut ? 'yel' : S.compRun && u.acu ? 'blu' : 'wht');
  }

  const bar = (label, v, max, colour) => `<div class="g"><span>${label}</span><em><b style="width:${Math.max(0, Math.min(100, v / max * 100))}%;background:${colour}"></b></em><s></s><small><u>0</u><u>${max}</u></small></div>`;
  const vmax = () => limits().max < 999 ? 60 : 160;
  const gauges = (who, volts, amps) => `<div class="gz"><fieldset><legend>OHE Voltage</legend>${bar(who + ' ' + f(volts) + ' kV', volts, 30, '#00f')}${bar('MR ' + f(S.mr, 1) + ' Bar', S.mr, 11, '#ff0')}</fieldset>
    <fieldset><legend>OHE Current</legend>${bar(who + ' ' + f(Math.abs(amps)) + ' A', Math.abs(amps), 500, '#f00')}${bar('BP ' + f(S.bp, 1) + ' Bar', S.bp, 6, '#0f0')}</fieldset>
    <fieldset><legend>VCD Count</legend><strong class="vcd">${D.vcdOn && D.v > 1 ? Math.max(0, Math.ceil(76 - D.vcd)) : '–'}</strong></fieldset><fieldset><legend>Mode</legend><strong class="md">${D.lever === 0 ? 'Emergency' : D.teN > 0 ? 'Drive' : D.edN + D.epN > 0 ? 'Brake' : 'Coast'}</strong></fieldset>
    <fieldset><legend>Speed (kmph)</legend><strong class="sp">${f(D.v * 3.6)}</strong></fieldset></div>`;

  const off = l => key(l, '', 'off');
  const set = (label, go, on, off) => `<button class="s ${on ? 'on' : ''}" data-go="${go}" ${off ? 'disabled' : ''}>${label}</button>`;
  const units = fn => `<div class="cols">${[0, 1, 2, 3].map(b => `<div><h6>Basic Unit ${b + 1}</h6>${fn(b)}</div>`).join('')}</div>`;
  const perCar = fn => `<div class="cols">${cars(bu).map(i => `<div class="box"><h6>${CARS[i]} <small>car ${i + 1}</small></h6>${fn(i, S.car[i])}</div>`).join('')}</div>`;
  const menu = (title, list) => `<div class="menu"><h6>${title}</h6>${list.map(([go, l], n) => `<button ${go ? `data-go="${go}"` : 'disabled'}>${n + 1}. ${l}</button>`).join('')}</div>`;
  const bar1 = text => `<div class="cap">${text}</div>`;
  const dt = t => { const d = new Date(S.born + t * 1000); return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' }) + ' ' + d.toTimeString().slice(0, 8); };

  const SCREEN = {
    rake: () => gauges('Train', trainKv(), S.bu.reduce((a, u) => a + u.current, 0)) + `<div class="cols rake">${[0, 1, 2, 3].map(b => `<div data-go="u:${b}"><h6>UNIT${b + 1}</h6><div class="tg">${tiles(cars(b), b)}</div></div>`).join('')}</div>`,
    unit: () => gauges('Unit', S.bu[bu].ohe * (S.bu[bu].panto === 1), S.bu[bu].current) + `<div class="cols coach">${cars(bu).map(i => `<div><h6>${CARS[i]}</h6><div class="tg c">${tiles([i], bu)}</div></div>`).join('')}</div>`,
    drive: () => {
      const n = MCS.filter(tcOk).length || 1, share = (D.teN - D.edN) / n / (806.4e3 / 8);
      return gauges('Train', trainKv(), S.bu.reduce((a, u) => a + u.current, 0)) + `<div class="te"><div class="ax">${[100, 80, 60, 40, 20, 0].map(v => `<span>${v}</span>`).join('')}</div>${MCS.map((i, k) => { const p = tcOk(i) ? Math.round(Math.min(100, Math.abs(share) * 100)) : 0, set2 = Math.round(Math.abs(D.frac || 0) * 100); return `<div class="v"><small>${k % 2 ? '' : 'Unit-' + (k / 2 + 1)}</small><em><b style="height:${p}%;background:${share < 0 ? '#f90' : '#00f'}"></b><i style="bottom:${set2}%"></i></em><u>${p}</u><span>MC${k % 2 + 1}</span></div>`; }).join('')}</div>`;
    },
    detail: () => `<table class="dv"><tr>${[1, 2, 3, 4].map(n => `<th>UNIT ${n}</th>`).join('')}</tr>${[['CCC', b => b === 0 ? [S.car[0]] : b === 3 ? [S.car[15]] : null], ['MCC'], ['PCC'], ['LTC1 & 2'], ['ACU1 & 2'], ['LTC3 & 4']].map(([n, fn]) => `<tr>${[0, 1, 2, 3].map(b => fn && !fn(b) ? '<td>--</td>' : `<td data-go="u:${b}" class="${n.startsWith('ACU') && S.bu[b].fault.acu || n.startsWith('LTC') && cars(b).some(i => S.car[i].tcTrip) ? 'bad' : ''}">${n}</td>`).join('')}</tr>`).join('')}</table>`,
    energy: () => {
      const cols = v => [1, 2, 3, 4].map(() => `<td>${f(v / 4, v < 100 ? 1 : 0)}</td>`).join('') + `<td>${f(v, v < 100 ? 1 : 0)}</td>`;
      const rows = E => [['Kilometers', E.km, 'km'], ['Regenerated Energy', E.regen, 'kWh'], ['Consumed Energy', E.trac + E.aux, 'kWh'], ['Traction Consumption', E.trac, 'kWh'], ['Auxiliary Consumption', E.aux, 'kWh'], ['Total Consumption', E.trac + E.aux - E.regen, 'kWh']].map(([l, v, u]) => `<tr><th>${l}</th>${cols(v)}<td>${u}</td></tr>`).join('') + `<tr><th>% Regeneration</th><td colspan="6">${E.trac ? f(E.regen / E.trac * 100) : 0}%</td></tr>`;
      const life = {}; Object.keys(S.energy).forEach(k => life[k] = S.energy[k] + past[k]);
      return `<table class="en"><tr><th></th>${[1, 2, 3, 4].map(n => `<th>BU${n}</th>`).join('')}<th>Rake</th><th></th></tr><tr><td colspan="7" class="band">Life Time Data</td></tr>${rows(life)}<tr><td colspan="7" class="band">Trip Wise Data</td></tr>${rows(S.energy)}</table>`;
    },
    brake: () => `<fieldset class="bc"><legend>BC Pressure [in Bar]</legend><div class="two">${[0, 1, 2, 3].map(b => `<table><tr><th colspan="5">Unit${b + 1}</th></tr><tr><th>Coach</th>${cars(b).map(i => `<th>${CARS[i]}</th>`).join('')}</tr>${[0, 1].map(k => `<tr><th>Bogie${k + 1}</th>${cars(b).map(i => `<td>${f(S.car[i].bc[k], 1)}</td>`).join('')}</tr>`).join('')}</table>`).join('')}</div><div class="two bp"><p>CAB1 BP<b>${f(S.bp, 1)}</b></p><p>CAB2 BP<b>${f(S.bp, 1)}</b></p></div></fieldset><fieldset class="hb"><legend>Holding Brake Command</legend><p>${S.hold ? 'Holding brake active' : 'Holding brake released'}</p><button data-go="hold:1" class="${S.hold ? 'on' : ''}">Activate Hold.Brake</button><button data-go="hold:0" class="${S.hold ? '' : 'on'}">Release Hold.Brake</button></fieldset>`,
    spring: () => bar1('Basic Unit ' + (bu + 1)) + perCar((i, c) => { const s = v => `<b class="${c.spring ? '' : 'bad'}">${f(v, 1)}</b>`; return `<div class="sp3"><u>Airspr<br>1A</u><u>Airspr<br>1B</u><u>Airspr<br>2A</u>${s(c.air)}<b>${f(c.air, 1)}</b><b>${f(c.air, 1)}</b><u>Airspr<br>2B</u><u>MR<br>Press</u><u>BP<br>Press</u><b>${f(c.air, 1)}</b><b>${f(S.mr, 1)}</b><b>${f(S.bp, 1)}</b></div>`; }),
    events: () => {
      const CATS = { aux: ['ACU'], prop: ['LTC', 'PANTO', 'HT'], brake: ['BCU', 'MAC', 'CCU'], air: ['SUSP'], comfort: ['DCU'], hv: ['PANTO', 'HT'], other: ['BOGIE', 'TCMS'] };
      const all = S.history.filter(h => filter === 'all' || (filter[0] === 'b' && filter.length === 2 ? h.bu === +filter[1] : (CATS[filter] || []).includes(h.iface))), pages = Math.max(1, Math.ceil(all.length / 7)); page = Math.max(0, Math.min(pages - 1, page));
      return `<div class="cat">${[['Auxiliary', 'aux'], ['Comfort', 'comfort'], ['Propulsion', 'prop'], ['Brake', 'brake'], ['Air Spring', 'air'], ['Other', 'other'], ['High Voltage', 'hv']].map(([l, k]) => `<button data-go="f:${k}" class="${filter === k ? 'sel' : ''}">${l}</button>`).join('')}</div><table class="ev"><tr><th>Basic<br>Unit</th><th>Inter<br>face</th><th>Cate<br>gory</th><th>Fault Description</th><th>Start<br>Date Time</th><th>End<br>Date Time</th><th>Flt Code</th></tr>${all.slice(page * 7, page * 7 + 7).map(h => `<tr><td>${h.bu >= 0 ? 'U' + (h.bu + 1) : 'Rake'}</td><td>${h.iface}</td><td>${h.cat}</td><td>${h.text}</td><td>${dt(h.t)}</td><td>${h.end === undefined ? '' : dt(h.end)}</td><td>${h.code || ''}</td></tr>`).join('')}</table><div class="pg">Page ${page + 1} of ${pages} · ${all.length} events</div>`;
    },
    maint: () => menu('Maintenance Mode', [['', 'Test Modes'], ['p:detail', 'Detailed View'], ['', 'Date and Time'], ['', 'Software Versions'], ['', 'DIO Screens'], ['', 'Network Screens'], ['', 'TCMS Comm. Screens'], ['p:control', 'Train Settings']]),
    control: () => menu('Train Control', [['p:panto', 'Panto VCB Settings'], ['p:bogie', 'Bogie Cutout'], ['p:buiso', 'BU Isolation'], ['p:mac', 'Compressor Control'], ['p:ep', 'EP Brake Isolation'], ['p:pbov', 'Parking Brake Override'], ['p:spov', 'Airspring Override Settings'], ['', 'BP Override Settings'], ['p:rmpu', 'RMPU Control'], ['p:door', 'DCU Control Settings'], ['', 'Route Selection'], ['', 'Line Isolator Control']]),
    pbov: () => bar1('Parking Brake BU' + (bu + 1)) + perCar((i, c) => `<div class="bcp">Status<b>${c.pb ? 'APPLIED' : 'released'}</b></div>${set('Parking Brake<br>Override', 'po:' + i, c.pbOv)}<hr>${set('Parking Brake<br>Normal', 'pn0:' + i, !c.pbOv)}`),
    spov: () => bar1('Air Spring Override BU' + (bu + 1)) + perCar((i, c) => `<div class="bcp">Air spring<b>${c.spring ? 'healthy' : 'FAILED'}</b></div>${set('Speed Restriction<br>Override', 'so:' + i, c.spOv)}<hr>${set('Speed Restriction<br>Activate', 'sa:' + i, !c.spOv)}`),
    acu: () => bar1('Auxiliary Converter') + units(b => { const u = S.bu[b]; return `<div class="bcp">415 V AC, 50 Hz<b>${u.acu ? '415 V' : '0 V'}</b></div><div class="bcp">DC link<b>${u.acu ? '600 V' : '0 V'}</b></div><div class="bcp">110 V DC bus<b>${f(S.battery)} V</b></div><div class="bcp">State<b>${u.fault.acu ? 'TRIPPED' : u.acu ? 'ON' : 'OFF'}</b></div>`; }),
    panto: () => bar1('Panto Vcb Setting') + units(b => { const u = S.bu[b]; return set('Panto Down', 'pd:' + b, u.pantoDown, u.iso) + set('Panto Normal', 'pn:' + b, !u.pantoDown, u.iso) + '<hr>' + set('Vcb Open', 'vo:' + b, u.vcbOpen, u.iso) + set('Vcb Normal', 'vn:' + b, !u.vcbOpen, u.iso); }),
    bogie: () => bar1('All Bogie Status') + units(b => cars(b).filter(i => CARS[i] === 'MC').map((i, n) => `<h6>MC${n + 1}</h6><div class="pair">${[0, 1].map(k => set(`Bogie ${k + 1}<br>Isolate`, `bi:${i}:${k}`, S.car[i].bogie[k])).join('')}${[0, 1].map(k => set(`Bogie ${k + 1}<br>Active`, `ba:${i}:${k}`, !S.car[i].bogie[k])).join('')}</div>`).join('')),
    buiso: () => bar1('Basic Unit Isolation') + units(b => set('Isolate', 'ui:' + b, S.bu[b].iso) + set('Activate', 'ua:' + b, !S.bu[b].iso)),
    mac: () => bar1('MAC Control') + units(b => ['ON', 'OFF', 'AUTO'].map(m => set(m, `mac:${b}:${m}`, S.bu[b].mac === m)).join('')),
    ep: () => bar1('EP Isolation BU' + (bu + 1)) + perCar((i, c) => `<div class="bcp">BC Pressure<b>${f(Math.max(...c.bc), 1)}</b></div>${set('Isolate<br>EP Brake', 'ei:' + i, c.iso[0] && c.iso[1])}${set('Release<br>EP Brake', 'er:' + i, !c.iso[0] && !c.iso[1])}<div class="pair">${[0, 1].map(k => set(`Isolate<br>Bogie${k + 1}`, `ci:${i}:${k}`, c.iso[k])).join('')}${[0, 1].map(k => set(`Release<br>Bogie${k + 1}`, `cr:${i}:${k}`, !c.iso[k])).join('')}</div>`),
    rmpu: () => `<table class="rm"><tr><th></th>${[1, 2, 3, 4].map(n => `<th colspan="4">BU${n}</th>`).join('')}</tr><tr><th>Coach</th>${CARS.map(c => `<th>${c}</th>`).join('')}</tr><tr><th>RMPU</th>${S.car.map((c, i) => `<td data-go="hv:${i}" class="${c.hvac ? 'on' : ''}">${c.hvac ? 'ON' : 'OFF'}</td>`).join('')}</tr><tr><th>Temp.</th>${S.car.map(c => `<td>${f(c.cabin)}</td>`).join('')}</tr></table><div class="rmall">${set('All 100%', 'hva:1', S.car.every(c => c.hvac))}${set('All OFF', 'hva:0', S.car.every(c => !c.hvac))}</div>`,
    door: () => bar1('DCU Control Settings') + `<div class="doors">${CARS.map((c, i) => { const k = S.car[i], cls = side => k.doorFault && !k.doorIso && side === 'L' ? 'bad' : k.doorIso ? 'iso' : k.door > .02 && (S.side === 'both' || S.side === side || k.doorFault) ? 'opn' : 'shut'; return `<div><h6>${i + 1} ${c}</h6><div class="four">${['R1', 'R2', 'L1', 'L2'].map(n => `<span class="d ${n === 'L2' && k.doorFault ? 'shut' : cls(n[0])}">${n}</span>`).join('')}</div>${set(k.doorIso ? 'Isolated' : 'Isolate', 'di:' + i, k.doorIso)}</div>`; }).join('')}</div><div class="tl"><span>ADCR</span>${set('Override', 'adcr:1', S.adcr)}${set('Activate', 'adcr:0', !S.adcr)}</div><div class="tl"><span>Train Level Commands</span>${set('Door Open Left', 'dopen:L', false)}${set('Door Open Right', 'dopen:R', false)}${set('Door Close', 'dclose', false)}</div>`,
    legend: () => `<div class="lg">${[['cab', 'Cab Occupation'], ['panto', 'Pantograph'], ['vcb', 'Line Circuit Breaker'], ['fault', 'Major Fault'], ['bell', 'Passenger Alarm'], ['lc', 'Line Converter'], ['acm', 'Auxiliary Converter'], ['motor', 'Motor Converter'], ['light', 'Passenger Light'], ['acc', 'Aux Air Compressor'], ['park', 'Parking State'], ['brake', 'Pneumatic Brake'], ['loop', 'Loops'], ['comp', 'Main Air Compressor']].map(([k, l]) => `<p>${tile(k, 'wht')}${l}</p>`).join('')}</div><div class="lk">${[['wht', 'Off/Ready State'], ['blu', 'On State'], ['red', 'Faulty State'], ['yel', 'Warning/Isolated State'], ['gry', 'Not Ready']].map(([c, l]) => `<p><i class="${c}"></i>${l}</p>`).join('')}</div>`
  };

  /* commands from the screen */
  function touch(go) {
    const [op, a, b] = go.split(':'), i = +a;
    if (op === 'p') { tab = a; page = 0; if (a === 'events') filter = 'all'; }
    else if (op === 'u') { bu = i; if (!['spring', 'ep', 'pbov', 'spov'].includes(tab)) tab = 'unit'; }
    else if (op === 'pg') page += i;
    else if (op === 'f') { filter = a; page = 0; }
    else if (op === 'bright') dim = dim === 1 ? .75 : dim === .75 ? .55 : 1;
    else if (op === 'pd' || op === 'pn') { const u = S.bu[i]; u.pantoDown = op === 'pd'; u.pantoUp = !u.pantoDown; if (!u.pantoDown) u.fault.add = false; event('BU' + (i + 1) + (u.pantoDown ? ': pantograph down' : ': pantograph normal')); }
    else if (op === 'vo' || op === 'vn') { const u = S.bu[i]; u.vcbOpen = op === 'vo'; u.vcb = !u.vcbOpen && u.panto === 1 && u.ohe > 19; event('BU' + (i + 1) + (u.vcbOpen ? ': VCB open' : ': VCB normal')); }
    else if (op === 'bi' || op === 'ba') { if (D.v > .1) return event('Bogie settings are changed only at standstill', 'warn'); S.car[i].bogie[+b] = op === 'bi'; event(name(i) + ': bogie ' + (+b + 1) + (op === 'bi' ? ' cut out' : ' active'), op === 'bi' ? 'warn' : 'info'); }
    else if (op === 'ui' || op === 'ua') { if (D.v > .1) return event('A basic unit is isolated only at standstill', 'warn'); const u = S.bu[i]; u.iso = op === 'ui'; u.pantoUp = !u.iso; u.pantoDown = u.iso; if (u.iso) u.vcb = false; event('BU' + (i + 1) + (u.iso ? ' isolated' : ' activated'), u.iso ? 'warn' : 'info'); }
    else if (op === 'mac') { S.bu[i].mac = b; event('BU' + (i + 1) + ': compressor ' + b); }
    else if (op === 'ei' || op === 'er') { S.car[i].iso = [op === 'ei', op === 'ei']; event(name(i) + (op === 'ei' ? ': EP brake isolated' : ': EP brake released')); }
    else if (op === 'ci' || op === 'cr') { S.car[i].iso[+b] = op === 'ci'; event(name(i) + ': bogie ' + (+b + 1) + (op === 'ci' ? ' brake isolated' : ' brake released')); }
    else if (op === 'hv') S.car[i].hvac = !S.car[i].hvac;
    else if (op === 'hva') S.car.forEach(c => c.hvac = !!i);
    else if (op === 'di') { const c = S.car[i]; c.doorIso = !c.doorIso; if (c.doorIso) c.door = 0; event(name(i) + (c.doorIso ? ': door isolated and locked' : ': door isolation removed')); }
    else if (op === 'dopen') { if (D.v > 0) return event('Doors stay locked while moving', 'warn'); S.side = a; api.doors(true); }
    else if (op === 'adcr') { S.adcr = !!i; event(S.adcr ? 'ADCR override: door proving loop ignored for traction' : 'ADCR normal', S.adcr ? 'warn' : 'info'); }
    else if (op === 'hold') { S.hold = !!i; event(S.hold ? 'Holding brake activated' : 'Holding brake released'); }
    else if (op === 'po' || op === 'pn0') { S.car[i].pbOv = op === 'po'; event(name(i) + (op === 'po' ? ': parking brake status overridden' : ': parking brake normal'), op === 'po' ? 'warn' : 'info'); }
    else if (op === 'so' || op === 'sa') { S.car[i].spOv = op === 'so'; event(name(i) + (op === 'so' ? ': air spring speed restriction overridden' : ': air spring restriction active'), op === 'so' ? 'warn' : 'info'); }
    else if (op === 'dclose') api.doors(false);
    else if (op === 'ack') S.history.forEach(h => h.ack = true);
    else if (op === 'ticker') ticker += i;
  }

  /* ───────────── instructor's test bench (not part of the train) ───────────── */
  const BENCH = {
    faults: () => `<div class="inj"><select id="dvWhat">${INJECT.map(x => `<option value="${x[0]}" ${x[0] === what ? 'selected' : ''}>${x[1]}</option>`).join('')}</select><select id="dvWhere">${whereList(what).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select><button data-t="inject">Put fault</button><button data-t="repair">Repair all</button></div>
      <p>${note ? '<b>Look for:</b> ' + note : 'Choose a fault and where to put it. What to watch for is written here.'}</p>`,
    test: () => `<table>${TESTS.map(([id, label, how]) => { const r = (S.test.results || {})[label], on = S.test.id === id; return `<tr><td><b>${label}</b><br>${how}${on ? `<br><em>${S.test.note}</em>` : ''}${r ? `<br><em class="${r.ok ? 'ok' : 'no'}">${r.ok ? 'PASS' : 'FAIL'}: ${r.text}</em>` : ''}</td><td><button data-t="${on ? 'stop' : 'test'}" data-i="${id}">${on ? 'Stop' : 'Start'}</button></td></tr>`; }).join('')}</table>`,
    rec: () => `<canvas id="dvChart"></canvas><div class="inj"><button data-t="csv">Download readings (CSV)</button><p></p></div>`,
    log: () => `<table>${S.events.slice(0, 20).map(e => `<tr><td>${dt(e.t).slice(9)}</td><td>${e.text}</td></tr>`).join('')}</table>`
  };

  const SWITCHES = () => [['panto', 'PANTOGRAPH', S.bu.filter(u => u.panto === 1).length + ' of 4 UP', S.bu.some(u => u.pantoUp)], ['vcb', 'VCB', S.bu.filter(u => u.vcb).length + ' of 4 CLOSED', S.bu.some(u => u.vcb)], ['pb', 'PARKING BRAKE', S.car.some(c => c.pb) ? 'APPLIED' : 'RELEASED', S.car.some(c => c.pb)], ['comp', 'COMPRESSOR', S.compCut ? 'OFF' : 'AUTO', !S.compCut], ['hvac', 'RMPU', S.car[0].hvac ? 'ON' : 'OFF', S.car[0].hvac], ['reset', 'FAULT RESET', 'PUSH', false], ['emoff', 'EMERGENCY OFF', S.emOff ? 'PRESSED' : '', S.emOff]];

  const CSS = `#dvCon{overflow:auto;background:#3b3e42;border-left:2px solid #17181a;font:12px Arial,Helvetica,sans-serif;color:#111;min-width:0}
#dvCon .lamps{display:grid;grid-template-columns:repeat(4,1fr);gap:1px 10px;padding:4px 12px;background:#55595e;border-bottom:2px solid #17181a}#dvCon .lamps div{display:flex;align-items:center;gap:7px;color:#f1f1f1;font:700 9.5px Arial;letter-spacing:.02em}
#dvCon .lamps i{width:14px;height:14px;border-radius:50%;flex:none;border:2px solid #9a9da1;background:#2a1c1c}#dvCon .lamps .y i{background:#332d14}#dvCon .lamps .g i{background:#152a1b}#dvCon .lamps .b i{background:#16223a}
#dvCon .lamps .on.r i{background:radial-gradient(#ffb0a0,#e8140a)}#dvCon .lamps .on.y i{background:radial-gradient(#fff6b0,#f2b800)}#dvCon .lamps .on.g i{background:radial-gradient(#c6ffd0,#0cae3c)}#dvCon .lamps .on.b i{background:radial-gradient(#c4dcff,#1463e6)}
#ddWrap{box-sizing:content-box;margin:5px auto;background:#17181a;border:6px solid #101113;border-radius:5px;overflow:hidden}#dd,#dd *{box-sizing:border-box}#dd{width:640px;height:480px;transform-origin:0 0;background:#000;color:#fff;position:relative;user-select:none}
#dd .hd{display:flex;gap:2px;height:22px;padding:1px}#dd .hd span{border:1px solid #fff;text-align:center;font:700 11px/18px Arial}#dd .hd span:nth-child(1){width:160px}#dd .hd span:nth-child(2){flex:1}#dd .hd span:nth-child(3){width:64px}#dd .hd span:nth-child(4){width:62px}
#dd .keys{display:grid;grid-template-columns:repeat(11,1fr);gap:2px;padding:1px;height:33px}#dd .keys button{background:#e9e5b4;border:1px solid #fffbe0;border-right-color:#8d8a66;border-bottom-color:#8d8a66;border-radius:4px;color:#111;font:700 9.5px/11px Arial;padding:0;cursor:pointer}#dd .keys button.sel{color:#999}#dd .keys button.off{color:#aaa;cursor:default}
#dd .main{position:absolute;left:0;top:58px;width:640px;height:345px;overflow:hidden}
#dd .gz{display:grid;grid-template-columns:196px 196px 80px 58px 1fr;gap:2px;height:96px;margin-top:7px;padding:0 1px}#dd fieldset{border:1px solid #fff;margin:0;padding:0 6px 2px;min-width:0}#dd legend{font:11px/13px Arial;padding:0 3px;white-space:nowrap}#dd .g{display:grid;grid-template-columns:76px 1fr;font:11px Arial;align-items:center;margin-top:3px}#dd .g em{height:9px;border:1px solid #fff;display:block}#dd .g b{display:block;height:100%}#dd .g s{grid-column:2;height:4px;background:repeating-linear-gradient(90deg,#fff 0 1px,transparent 1px 10%);border-right:1px solid #fff}#dd .g small{grid-column:2;display:flex;justify-content:space-between;font-size:10px}#dd u{text-decoration:none}
#dd strong{display:block;text-align:center;margin-top:20px}#dd .vcd{font-size:36px;color:#0a8a18}#dd .md{font-size:12px;margin-top:32px}#dd .sp{font-size:36px}
#dd h6{margin:0;background:#4a4a4a;font:700 11px/17px Arial;text-align:center;border:1px solid #aaa}#dd h6 small{font-weight:400}
#dd .cols{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;padding:6px 5px}#dd .rake>div,#dd .coach>div{cursor:pointer}#dd .tg{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;border:1px solid #888;padding:2px}#dd .tg.c{grid-template-columns:repeat(4,1fr)}
#dd .t{display:block;height:31px;background:#fff;color:#111}#dd .t svg{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.6}#dd .t text{fill:currentColor;stroke:none;text-anchor:middle;font:700 9px Arial}
#dd .blu{background:#128ce8;color:#04111f}#dd .red{background:#a82020;color:#fff}#dd .yel{background:#f4ee00;color:#111}#dd .gry{background:#9aa5a0;color:#333}#dd .wht{background:#fff;color:#111}#dd .blk-y{background:#000;color:#f4ee00;outline:1px solid #888}
#dd .te{display:flex;gap:6px;padding:5px 8px 0;height:238px}#dd .ax{display:flex;flex-direction:column;justify-content:space-between;font-size:11px;padding:18px 0 40px;text-align:right;width:26px}#dd .v{flex:1;display:flex;flex-direction:column;align-items:center}#dd .v small{height:16px;font:11px Arial;white-space:nowrap;align-self:flex-start}#dd .v em{flex:1;width:13px;border:1px solid #fff;position:relative;display:block}#dd .v b{position:absolute;bottom:0;left:0;right:0}#dd .v i{position:absolute;left:-11px;margin-bottom:-5px;border:5px solid transparent;border-left:8px solid #6cc8ff}#dd .v u{border:1px solid #fff;width:32px;text-align:center;margin:5px 0 3px;font:700 11px/17px Arial}#dd .v span{font:11px Arial}
#dd table{border-collapse:collapse;margin:6px auto;font-size:11px}#dd td,#dd th{border:1px solid #888;padding:3px 5px;text-align:center}
#dd .dv{width:96%;margin-top:14px;background:#1f4d42}#dd .dv th{background:#333;height:26px}#dd .dv td{height:32px;font-weight:700;cursor:pointer}#dd td.bad{background:#a82020}
#dd .en{width:98%;margin-top:4px}#dd .en th{background:#004b87;text-align:left;font-weight:400}#dd .en tr:first-child th{text-align:center;font-weight:700}#dd .en td{padding:2px 5px}#dd .en th{padding:2px 5px}#dd .band{background:#8a8a8a;color:#000;font:700 13px Arial}
#dd .bc{margin:6px}#dd .two{display:grid;grid-template-columns:1fr 1fr;gap:6px 18px;justify-items:center}#dd .two table{width:100%;margin:2px}#dd .two th{font-weight:700;border-color:#666;padding:2px}#dd .two tr:first-child th{background:#444}#dd .two td{color:#ff5a14;font-weight:700;padding:2px}#dd .bp p{margin:8px;border:1px solid #888;background:#444;width:80px;text-align:center;font-weight:700}#dd .bp b{display:block;color:#ff5a14}
#dd .cap{margin:10px 40px 4px;border:1px solid #fff;text-align:center;font:12px/22px Arial}#dd .box{border:1px solid #fff;padding:2px}#dd .sp3{display:grid;grid-template-columns:repeat(3,1fr);gap:1px;text-align:center}#dd .sp3 u{background:#128ce8;color:#000;font:10px/14px Arial;padding:6px 0}#dd .sp3 b{background:#fff;color:#000;font:11px/44px Arial}#dd .sp3 b.bad{background:#a82020;color:#fff}
#dd .ev{width:99%;margin:3px auto 1px;table-layout:fixed;background:#03100f}#dd .ev th{background:#04044a;font-size:10px}#dd .ev td{height:30px;font-weight:700;font-size:10px;padding:1px 3px;text-align:left;overflow:hidden}#dd .ev th:nth-child(1),#dd .ev th:nth-child(2),#dd .ev th:nth-child(3){width:36px}#dd .ev th:nth-child(4){width:262px}#dd .ev th:nth-child(5),#dd .ev th:nth-child(6){width:92px}#dd .pg{text-align:center;font-size:11px}
#dd .menu{width:300px;margin:6px auto}#dd .menu button:disabled{color:#6d7d78;cursor:default}#dd .cat{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;padding:0 2px}#dd .cat button{background:#e9e5b4;border:1px solid #8d8a66;border-radius:4px;font:700 9.5px/20px Arial;padding:0;cursor:pointer;color:#111}#dd .cat button.sel{color:#999}#dd .hb{margin:4px 6px;text-align:center;padding:2px 6px 6px}#dd .hb p{background:#8a8a8a;margin:3px 0 6px;font:11px/18px Arial;color:#000}#dd .hb button{background:#19d9e6;border:1px solid #9ff;font:12px/22px Arial;width:190px;margin:0 8px;cursor:pointer;color:#055}#dd .hb button.on{background:#e8c9b4;color:#111}#dd .four{display:grid;grid-template-columns:1fr 1fr;gap:2px;margin:3px auto;width:52px}#dd .menu h6{background:#04044a;font-size:14px;line-height:28px;margin-bottom:12px}#dd .menu button{display:block;width:100%;background:#04201c;color:#fff;border:0;border-bottom:1px solid #000;text-align:left;font:12px/22px Arial;padding:0 14px;cursor:pointer}#dd .menu button:hover{background:#04046e}
#dd .s{display:block;width:100%;margin:5px 0;background:#8a8a8a;color:#ddd;border:1px solid #bbb;font:700 10.5px/13px Arial;padding:5px 2px;cursor:pointer}#dd .s.on{background:#e8c9b4;color:#111}#dd .s:disabled{opacity:.35}#dd .pair{display:grid;grid-template-columns:1fr 1fr;gap:0 3px}#dd .pair .s{margin:2px 0;font-size:9.5px}#dd hr{border:0;border-top:1px solid #fff;margin:10px 0}#dd .bcp{text-align:center;font-size:11px;margin:3px}#dd .bcp b{display:block;border:1px solid #fff}
#dd .rm{width:99%;margin-top:26px}#dd .rm td,#dd .rm th{padding:6px 1px;font-size:10px}#dd .rm td.on{color:#3f3}#dd .rm td{cursor:pointer;color:#f55}#dd .rm tr:last-child td{color:#fff}#dd .rmall{display:flex;gap:10px;width:220px;margin:20px auto}
#dd .doors{display:grid;grid-template-columns:repeat(8,1fr);gap:3px 5px;padding:2px 6px;text-align:center}#dd .doors .s{margin:2px 0;padding:3px 1px}#dd .tl .s{margin:3px 0;padding:3px 2px}#dd .d{display:block;height:19px;border:1px solid #fff;background:#128ce8;font:9px/17px Arial;color:#fff}#dd .d.opn{background:#fff;color:#000}#dd .d.iso{background:#f4ee00;color:#000}#dd .d.bad{background:#a82020}#dd .tl{display:flex;gap:10px;align-items:center;border:1px solid #fff;margin:3px 6px;padding:0 10px}#dd .tl span{flex:1;color:#3cf;font-weight:700}#dd .tl .s{width:110px}
#dd .lg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:10px 14px}#dd .lg p,#dd .lk p{display:flex;align-items:center;gap:8px;margin:0;font-size:12px;color:#aaa}#dd .lg .t{width:40px;height:34px}#dd .lk{display:flex;flex-wrap:wrap;gap:8px 20px;border-top:1px solid #777;padding:10px 14px}#dd .lk i{width:16px;height:16px;display:block}
#dd .foot{position:absolute;left:0;top:404px;width:640px}#dd .foot>div{display:flex;align-items:center;gap:2px;height:23px;margin-bottom:2px;font:700 11px Arial;color:#000}#dd .foot span{border:1px solid #777;height:21px;line-height:21px;padding:0 5px;overflow:hidden;white-space:nowrap}#dd .foot .x{flex:1}#dd .foot button{height:23px;border:1px solid #777;font:700 10px Arial;cursor:pointer;padding:0;color:#000;background:inherit}
#dd .f1.live{background:#e41c1c}#dd .f2{background:#18e8b8}#dd .f3.live{background:#f4ee3c}#dd .foot .f3 .vm{background:#000;color:#fff;border-color:#fff}
#dvCon .desk{display:grid;grid-template-columns:repeat(7,1fr);gap:8px;padding:2px 12px 6px}#dvCon .desk button{background:linear-gradient(#d9d9d6,#a9aaa7);border:2px solid #222;border-radius:3px;padding:5px 1px;font:700 8.5px/12px Arial;color:#111;cursor:pointer;min-height:40px}#dvCon .desk button b{display:block;font-size:10px}#dvCon .desk button.on{box-shadow:inset 0 0 0 2px #f2b800}#dvCon .desk [data-c=emoff]{background:#c5271d;color:#fff}
#dvBench{background:#fff;border-top:2px solid #0E1726;min-height:220px}#dvBench nav{display:flex;border-bottom:1px solid #0E1726;align-items:stretch}#dvBench nav span{font:700 11px Inter,sans-serif;letter-spacing:.08em;padding:8px 12px;flex:1}#dvBench nav button{background:#fff;border:0;border-left:1px solid #0E1726;padding:0 14px;font:600 11px Inter,sans-serif;cursor:pointer}#dvBench nav button.on{background:#0E1726;color:#fff}
#dvBenchBody{padding:10px 12px;font:12px/1.45 Inter,sans-serif}#dvBenchBody table{border-collapse:collapse;width:100%}#dvBenchBody td{border-bottom:1px solid #c9ced6;padding:6px 4px;vertical-align:top}#dvBenchBody td:first-child{width:100%}#dvBenchBody em{font-style:normal;font-weight:700}#dvBenchBody em.ok{color:#137333}#dvBenchBody em.no{color:#b3261e}#dvBenchBody button,#dvBenchBody select{background:#fff;border:1px solid #0E1726;border-radius:0;font:600 11px Inter,sans-serif;padding:5px 10px;cursor:pointer}#dvBenchBody .inj{display:flex;gap:6px;flex-wrap:wrap;align-items:center}#dvChart{width:100%;height:300px;display:block;margin-bottom:8px}`;

  let note = '', what = 'door', past = { km: 0, trac: 0, regen: 0, aux: 0 }, bench = 'faults', bu = 0, page = 0, filter = 'all', ticker = 0, dim = 1;
  const cache = {};
  const put = (id, h) => { if (cache[id] !== h) { document.getElementById(id).innerHTML = h; cache[id] = h; } };

  function mount(el, a) {
    api = a; host = el;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    host.innerHTML = `<div class="lamps" id="dvLamps"></div><div id="ddWrap"><div id="dd"><div class="hd" id="ddHd"></div><div class="keys" id="ddKeys"></div><div class="main" id="ddMain"></div><div class="foot" id="ddFoot"></div></div></div><div class="desk" id="dvSw"></div>
      <div id="dvBench"><nav><span>TEST BENCH</span>${[['faults', 'Faults'], ['test', 'Tests'], ['rec', 'Recorder'], ['log', 'Log']].map(([k, l]) => `<button data-b="${k}">${l}</button>`).join('')}</nav><div id="dvBenchBody"></div></div>`;
    host.addEventListener('pointerdown', () => { holding = true; }, true); window.addEventListener('pointerup', () => setTimeout(() => { holding = false; }, 0), true);
    host.addEventListener('change', e => { if (e.target.id === 'dvWhat') { what = e.target.value; note = ''; cache.dvBenchBody = null; document.getElementById('dvBenchBody').innerHTML = BENCH.faults(); e.target.blur(); } });
    host.addEventListener('click', e => {
      const b = e.target.closest('button,[data-go]'); if (!b || !S) return; const i = b.dataset.i;
      if (b.dataset.go) touch(b.dataset.go);
      else if (b.dataset.b) { bench = b.dataset.b; cache.dvBenchBody = null; }
      else if (b.dataset.c) cmd[b.dataset.c]();
      else if (b.dataset.t === 'inject') inject(document.getElementById('dvWhat').value, +document.getElementById('dvWhere').value);
      else if (b.dataset.t === 'repair') repair();
      else if (b.dataset.t === 'test') startTest(i);
      else if (b.dataset.t === 'stop') { if (S.test.id === 'leak') S.compCut = S.test.was; S.test = { results: S.test.results }; }
      else if (b.dataset.t === 'csv') download();
      holding = false; if (b.blur) b.blur(); draw();
    });
  }

  function fit() {
    // the display comes first: all the width it can use, leaving room only for the lamps, desk switches and the bench's title bar
    const w = Math.min(host.clientWidth - 30, 1200), tall = host.clientHeight - document.getElementById('dvLamps').offsetHeight - document.getElementById('dvSw').offsetHeight - 66;
    const k = Math.max(.5, Math.min(w / 640, tall / 480)), wrap = document.getElementById('ddWrap'), dd = document.getElementById('dd');
    wrap.style.width = 640 * k + 'px'; wrap.style.height = 480 * k + 'px'; dd.style.transform = `scale(${k})`; dd.style.filter = `brightness(${dim})`;
  }

  function foot() {
    const act = [...S.faults.values()], un = S.history.filter(h => !h.ack && !h.end)[0];
    const t = act.length ? act[((ticker % act.length) + act.length) % act.length] : null;
    const warn = S.events[0] && S.events[0].kind === 'warn' && S.t - S.events[0].t < 8 ? S.events[0].text : '', pop = D.blocked || warn;
    const who = x => x.bu >= 0 ? 'U' + (x.bu + 1) : '';
    return `<div class="f1 ${un ? 'live' : ''}"><span style="width:40px">${un ? who(un) : ''}</span><span class="x">${un ? un.text : ''}</span>${un ? '<button data-go="ack" style="width:88px;color:#fff">Acknowledge</button>' : '<span style="width:88px"></span>'}</div>
      <div class="f2"><span style="width:28px">${t ? who(t) : ''}</span><span style="width:46px">${t ? t.iface : ''}</span><span class="x">${t ? t.text : ''}</span><span style="width:56px">${t && t.code || ''}</span><button data-go="ticker:1" style="width:34px">▼</button><button data-go="ticker:-1" style="width:34px">▲</button></div>
      <div class="f3 ${pop ? 'live' : ''}"><span style="width:28px"></span><span class="x">${pop || ''}</span><span class="vm" style="width:88px;text-align:center">${D.blocked ? 'Zero Force' : 'Vmax : ' + vmax()}</span></div>`;
  }

  function draw() {
    if (!host || !S || !D || holding) return;
    fit();
    const now = new Date();
    put('dvLamps', lamps().map(([n, c, on]) => `<div class="${c} ${on ? 'on' : ''}"><i></i>${n}</div>`).join(''));
    put('ddHd', `<span>Train: 22348</span><span>${TITLES[tab]}${tab === 'unit' ? ' ' + (bu + 1) : ''}</span><span>${now.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span><span>${now.toTimeString().slice(0, 8)}</span>`);
    put('ddKeys', KEYS().map(k => `<button class="${k.cls || ''}" ${k.go ? `data-go="${k.go}"` : ''}>${k.label}</button>`).join(''));
    put('ddMain', SCREEN[tab]());
    put('ddFoot', foot());
    put('dvSw', SWITCHES().map(([k, l, v, on]) => `<button data-c="${k}" class="${on ? 'on' : ''}">${l}<b>${v}</b></button>`).join(''));
    host.querySelectorAll('#dvBench nav button').forEach(b => b.classList.toggle('on', b.dataset.b === bench));
    const body = document.getElementById('dvBenchBody');
    if (bench === 'rec') { if (!body.querySelector('#dvChart')) { body.innerHTML = BENCH.rec(); cache.dvBenchBody = null; } body.querySelector('p').textContent = `${S.rec.length} samples, one a second, ${COLS.length} channels. Chart: last 3 minutes.`; return chart(body.querySelector('#dvChart')); }
    if (bench === 'faults') { const sig = what + note; if (cache.dvBenchBody === sig && body.querySelector('#dvWhat')) return; const at = body.querySelector('#dvWhere'), keep = at && at.value; body.innerHTML = BENCH.faults(); if (keep !== null && keep !== undefined && [...body.querySelector('#dvWhere').options].some(o => o.value === keep)) body.querySelector('#dvWhere').value = keep; cache.dvBenchBody = sig; return; }
    put('dvBenchBody', BENCH[bench]());
  }

  /* the same display, small, on the desk in the 3D cab */
  function canvas(g, w, h) {
    if (!S || !D) return;
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.textAlign = 'center'; g.strokeStyle = '#fff'; g.lineWidth = 1;
    g.strokeRect(2, 2, w - 4, 18); g.fillStyle = '#fff'; g.font = '700 11px Arial'; g.fillText('RAKE INFORMATION', w / 2, 11);
    for (let i = 0; i < 11; i++) { g.fillStyle = '#e9e5b4'; g.fillRect(3 + i * (w - 6) / 11, 23, (w - 6) / 11 - 2, 16); }
    const gauge = (x, y, v, c, label) => { g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = '10px Arial'; g.fillText(label, x, y); g.strokeRect(x + 62, y - 4, 56, 8); g.fillStyle = c; g.fillRect(x + 62, y - 4, 56 * Math.max(0, Math.min(1, v)), 8); };
    gauge(6, 52, trainKv() / 30, '#00f', f(trainKv()) + ' kV'); gauge(6, 68, S.mr / 11, '#ff0', 'MR ' + f(S.mr, 1)); const amps = Math.abs(S.bu.reduce((a, u) => a + u.current, 0)); gauge(132, 52, amps / 500, '#f00', f(amps) + ' A'); gauge(132, 68, S.bp / 6, '#0f0', 'BP ' + f(S.bp, 1));
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '700 28px Arial'; g.fillText(f(D.v * 3.6), w - 45, 60);
    const col = { blu: '#128ce8', red: '#a82020', yel: '#f4ee00', gry: '#9aa5a0', wht: '#fff', 'blk-y': '#333' };
    for (let b = 0; b < 4; b++) {
      const cell = document.createElement('div'); cell.innerHTML = tiles(cars(b), b);
      [...cell.children].forEach((el, i) => { g.fillStyle = col[el.className.split(' ')[1]]; g.fillRect(8 + b * (w - 12) / 4 + (i % 3) * 29, 86 + (i / 3 | 0) * 22, 27, 20); });
    }
    const act = [...S.faults.values()][0];
    g.fillStyle = act ? '#e41c1c' : '#18e8b8'; g.fillRect(3, h - 24, w - 6, 20); g.fillStyle = '#000'; g.font = '700 11px Arial'; g.fillText(act ? act.text.slice(0, 52) : 'Vmax : ' + vmax(), w / 2, h - 14);
  }

  window.DriveTCMS = {
    mount, step, draw, limits, csv, canvas,
    reset: (cold, drive) => { if (S) Object.keys(past).forEach(k => past[k] += S.energy[k]); S = fresh(cold); D = drive; note = ''; bu = page = ticker = 0; tab = 'rake'; Object.keys(cache).forEach(k => delete cache[k]); event(cold ? 'Cab activated: train is dead. Raise pantograph, close VCB, build air, release parking brake.' : 'Cab activated: train ready to run.'); },
    show: k => { tab = k; page = 0; draw(); }, bench: k => { bench = k; cache.dvBenchBody = null; draw(); }, touch: g => { touch(g); draw(); }, command: k => cmd[k](), inject, repair, startTest,
    get state() { return S; }
  };
})();
