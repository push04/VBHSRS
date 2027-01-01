/* Vande Bharat 3D coach: braking lab.
   One wheel, its two disc rings (one on each face of the web, flush with the rim) and the lever-type caliper unit that straddles the wheel, drawn large, with a small physics model behind them,
   so brake faults can be watched as they happen: binding, jammed pad, brake fail (cock shut, leak), hose snagged and torn, wheel slide with and
   without wheel slide protection, stuck parking spring, fade on a grade, and a failed slack adjuster.
   Dimensions come from the drawings (wheel 952 mm, disc 460 to 750 mm, pads 300 mm from the axle on both wheel faces, 1.5 mm clear each side: drawing TRAIN18/MC/AC-3-2-001 alt b; 2 to 4 mm in total: manuals).
   Pressures, forces and rates are illustrative, scaled to about 1 m/s2 full service braking; they are not drawing values. Pad gaps are drawn 3 times larger than real.
   coach.js calls BrakeLab.open() / frame() / close() for the modal type 'brake'. */
window.BrakeLab = (function () {
  'use strict';
  const T = THREE, TAU = Math.PI * 2, V3 = T.Vector3;
  const R = .476, MX = 12500, G = 9.81, FB_NOM = 12500, PN = 3.0, CD = 20000, TA = 25;
  let A = null, root = null, O = null, S = null, ui = null, hist = [], tele = 0, lastCtl = null;

  const mat = (c, m, r, o) => new T.MeshStandardMaterial({ color: c, metalness: m == null ? .6 : m, roughness: r == null ? .45 : r, transparent: o != null && o < 1, opacity: o == null ? 1 : o, envMapIntensity: .25 });
  const mk = (geo, m, x, y, z, rot, parent) => { const o = new T.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); if (rot) o.rotation.set(rot[0], rot[1], rot[2]); (parent || root).add(o); return o; };
  const cyl = (r, h, s) => new T.CylinderGeometry(r, r, h, s || 24), box = (w, h, d) => new T.BoxGeometry(w, h, d), ZR = [Math.PI / 2, 0, 0];
  const PZ = .0755;   // pad group centre when the lining (10 mm inside it) touches the ring face at 65 mm
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const fmt = (x, n) => (+x).toFixed(n == null ? 0 : n);

  /* ───────────────────────── scenarios ───────────────────────── */
  const SC = [
    { id: 'normal', n: 'Normal service stop', t: 'A healthy brake: pressure builds, the piston takes up the pad gap, the pads clamp, the disc warms and the train stops.',
      what: 'Air pressure fills the brake cylinder. The piston pushes the lever arms, the arms close the two pad holders on the disc, friction turns the train\'s energy into heat in the disc, and the pads release again when the air is vented.',
      see: 'Gap closes, clamp force and disc temperature rise together, train and wheel speed fall at the same rate. After release the gap returns to 2 to 4 mm.',
      check: 'Pad clearance 2 to 4 mm in total, about equal on both sides of the wheel (the drawing shows 1.5 mm each side); breather hole open; bellows undamaged; pad thickness above 5 mm (Knorr-Bremse and IRICEN checks).',
      setup: s => { s.N = 4; s.nf = 0; s.script = [[2, 'apply', 1], [999, 'noop']]; } },
    { id: 'bind', n: 'Brake binding (does not release)', t: 'After a brake application the piston or slack adjuster sticks and the pads keep rubbing the disc while the train runs.',
      what: 'The piston, its return spring or the slack adjuster is seized, so the pad gap does not come back. The pads drag on the disc with no air in the cylinder.',
      see: 'After release the gap stays at zero, the disc glows dull red then orange, smoke comes off the pads, the train loses speed without any brake applied. Raise the speed to 4x or 20x to watch it build.',
      check: 'Hot disc after a run on one wheel only (infrared check), pad gap, slack adjuster soiling or seizure, breather hole blocked, piston boot damage. Replace or free the adjuster and renew pads and disc if overheated.',
      setup: s => { s.heatK = 4; s.N = 16; s.nf = 1; s.script = [[2, 'apply', .6], [9, 'release'], [10, 'stick', .32]]; } },
    { id: 'jam', n: 'Jammed pad holder (one pad drags)', t: 'One pad holder seizes on its pin. The other pad opens, so only one side rubs the disc.',
      what: 'A pad holder is jammed in its guide (rust, a broken spring clip or a bent pin). The pad on that side never retreats, wears fast and unevenly and heats one face of the disc.',
      see: 'After release one pad stays on the disc and the other opens. Temperature rises on one face, with a hot spot. Over time the pad wears taper-shaped.',
      check: 'Both pad gaps must be about equal and within 2 to 4 mm in total; pad retaining pins and holder sliding faces free; pad wear equal on both sides; disc free of thermal cracks.',
      setup: s => { s.heatK = 4; s.N = 16; s.nf = 1; s.script = [[2, 'apply', .6], [9, 'release'], [10, 'jam', .16]]; } },
    { id: 'park', n: 'Parking brake stuck on', t: 'The spring-applied parking unit does not release when the train moves off.',
      what: 'The parking brake is a spring that applies the pads when its air chamber is vented. It should release when the chamber is filled. If the release air or the valve fails, the spring keeps the pads clamped.',
      see: 'The spring unit stays extended, pads pressed on the disc from the start, disc heats while the train tries to run. Release the chamber by hand with the release key to see it free.',
      check: 'Impulse magnet valve and its train-line signal, main reservoir pipe pressure (the parking brake always applies when it is lost), manual release (Bowden cable or key). Half of the wheels carry a parking unit, on diagonal corners.',
      setup: s => { s.heatK = 4; s.N = 16; s.nf = 1; s.parkStuck = true; s.drag = .35; s.script = [[2, 'noop']]; } },
    { id: 'cock', n: 'Brake fail: cylinder cock closed', t: 'The brake cylinder isolating cock is shut, so the bogie gets no brake air.',
      what: 'The red cock on the bogie brake pipe cuts the bogie off. Shut by mistake, or left shut after a test, it removes the friction brake on that bogie while the driver demands a full brake.',
      see: 'Demand goes up but cylinder pressure stays near zero, the piston does not move, the train barely slows. Compare the stopping distance with the normal stop: it is much longer.',
      check: 'The cock handle must be along the pipe (open). The driver display shows fault 2.230 for bogie 1 and 2.231 for bogie 2 when the cock is not open (codes 1025, 5121).',
      setup: s => { s.N = 4; s.nf = 2; s.cockClosed = true; s.script = [[2, 'apply', 1]]; } },
    { id: 'leak', n: 'Brake fail: air leak', t: 'A cracked pipe or fitting loses the air as fast as it arrives.',
      what: 'Air escapes through a split pipe, a loose test fitting or a torn bellows, so the cylinder cannot reach full pressure.',
      see: 'Air spray at the leak, pressure builds only to a fraction of the demand, the clamp force is weak, the stop is long and the pads heat unevenly.',
      check: 'Brake test with soap solution on pipes and fittings, hoses for cracks and ballast strikes, leakage test of the cylinder, bellows for damage.',
      setup: s => { s.N = 4; s.nf = 1; s.leak = .62; s.script = [[2, 'apply', 1]]; } },
    { id: 'hose', n: 'Hose entangled, torn off', t: 'A flexible brake hose hangs low, catches on the rotating wheel and is wound up until it tears.',
      what: 'The flexible hose from the pipe to the caliper is too long, badly clipped or has lost its support. It touches the turning disc or a wheel bolt, wraps round it and is pulled tight.',
      see: 'The hose is dragged round the wheel and stretches, then splits. Air blasts out, cylinder pressure drops to zero, and this wheel loses its brake. The other wheel on the axle keeps half the brake.',
      check: 'Hose length, routing and clips; look for chafe marks, ballast strikes and cracks at every inspection. Replace a damaged hose at once; a torn hose gives brake loss and an unequal brake on the axle.',
      setup: s => { s.N = 4; s.nf = 1; s.script = [[1, 'snag'], [2, 'apply', 1]]; } },
    { id: 'slide', n: 'Wheel slide on a slippery rail', t: 'The brake force is more than the rail can carry, so the wheel slows faster than the train and locks.',
      what: 'On a wet or leafy rail the adhesion is low. The wheel speed falls below the train speed (slip). A locked wheel skids, wears a flat and brakes less. Wheel slide protection watches each axle and dumps air from the cylinder until the wheel spins up again.',
      see: 'Wheel speed drops away from train speed. With protection on, the dump valve cycles and slip stays near 10 to 20 per cent. Turn protection off to see the wheel lock and the rail contact spark.',
      check: 'Speed sensor and pole wheel, sensor gap and cable, dump valve (item G01), WSP test run, cylinder pressure sensor, LAD05A board. A flat on the tread must stay under 60 mm.',
      setup: s => { s.N = 4; s.nf = 4; s.lowAdh = true; s.script = [[2, 'apply', 1]]; } },
    { id: 'fade', n: 'Overheated disc, brake fade', t: 'Holding the train on a long down grade keeps the brake on and the disc heats until the friction falls away.',
      what: 'The disc has to absorb the energy of a long descent. Above about 450 degrees the friction coefficient falls and the driver has to press harder; above about 650 degrees the disc can crack.',
      see: 'Temperature climbs to orange, the friction fades, the train speeds up on the grade even with full pressure. Use 20x time to see it. Heat marks and cracks appear.',
      check: 'Heat discolouration, thermal cracks (not acceptable beyond the drawing limits), pad and disc wear, use of the regenerative brake on motor coaches to share the load.',
      setup: s => { s.heatK = 4; s.N = 4; s.nf = 4; s.grade = .04; s.v = 22; s.script = [[1, 'hold']]; } },
    { id: 'adjust', n: 'Slack adjuster failed, worn pads', t: 'The slack adjuster no longer takes up wear. The pad gap grows until the piston runs out of stroke.',
      what: 'As pads and disc wear, the adjuster should reset the gap to 2 to 4 mm. If it is seized or soiled, the gap grows and the piston has to travel further.',
      see: 'The gap meter shows more than 4 mm, the brake builds late and weak, then at about 12 mm the piston bottoms and no clamp force is made at all.',
      check: 'Slack adjuster mechanism for soiling and correct action, adjuster return screw, pad thickness (replace at 5 mm or less), gap within 2 to 4 mm.',
      setup: s => { s.N = 4; s.nf = 1; s.clr = 3; s.clrGrow = .5; s.script = [[2, 'apply', 1], [26, 'release'], [30, 'apply', 1]]; } }
  ];

  /* ───────────────────────── scene ───────────────────────── */
  function discGeo() {
    const g = new T.LatheGeometry([[.23, -.0175], [.375, -.0175], [.375, .0175], [.23, .0175], [.23, -.0175]].map(p => new T.Vector2(p[0], p[1])), 64); g.rotateX(Math.PI / 2); return g;
  }
  function build() {
    O = {}; root = new T.Group(); root.userData.lab = true; A.lab.scene.add(root);
    const steel = mat(0x474F58, .7, .5), dark = mat(0x2B2E31, .6, .5), blue = mat(0x2F5FA3, .5, .5), cal = mat(0x2A3139, .5, .5);
    O.wheel = new T.Group(); root.add(O.wheel);
    const rim = new T.LatheGeometry([[.385, -.065], [R, -.065], [R, .065], [.385, .065], [.385, -.065]].map(p => new T.Vector2(p[0], p[1])), 64); rim.rotateX(Math.PI / 2); mk(rim, mat(0x58616B, .7, .45), 0, 0, 0, null, O.wheel);
    mk(cyl(.40, .03, 48), mat(0x3A424B, .75, .45), 0, 0, 0, ZR, O.wheel); mk(cyl(.15, .26, 32), steel, 0, 0, 0, ZR, O.wheel);
    O.discMat = mat(0x3A4149, .7, .55); O.discMat.emissive = new T.Color(0); [-1, 1].forEach(f => mk(discGeo(), O.discMat, 0, 0, f * .0475, null, O.wheel));
    [-1, 1].forEach(f => { for (let k = 0; k < 12; k++) { const a = k * TAU / 12; mk(cyl(.017, .004, 12), dark, Math.cos(a) * .3015, Math.sin(a) * .3015, f * .0662, ZR, O.wheel); mk(cyl(.009, .005, 6), steel, Math.cos(a) * .3015, Math.sin(a) * .3015, f * .0675, ZR, O.wheel); } });
    mk(cyl(.09, 1.1, 20), mat(0xB04BD0, .7, .4), 0, 0, 0, ZR, root);
    mk(cyl(.16, .2, 28), mat(0x5A6A9A, .6, .4), 0, 0, -.265, ZR, root);   // axle box (behind the wheel)
    /* track */
    mk(box(14, .18, .075), mat(0x30363D, .5, .6), 0, -R - .09, 0); O.sl = new T.Group(); root.add(O.sl);
    for (let k = -12; k < 12; k++) mk(box(.26, .14, 2.6), mat(0x6A5D4C, .1, .95), k * .6, -R - .26, 0, null, O.sl);
    mk(box(14, .02, 6), mat(0xE3E7EC, .1, 1), 0, -R - .34, 0);
    /* caliper unit (TRAIN18/MC/AC-3-2-001 alt b: the unit straddles the wheel, one lever and pad on each face, cylinder housing beyond the tread) */
    O.cal = new T.Group(); root.add(O.cal); const zd = -.115;   // puts the middle of the housing on the middle of the wheel
    /* housing outline taken from the bogie side view in the drawings: about 290 x 240 mm, cylinder cover 90 mm off its centre line, bolted flange on the outboard end */
    mk(box(.29, .24, .17), mat(0x2A3139, .5, .5, .5), .652, 0, zd + .115, null, O.cal);   // drawn see-through so the piston and levers show
    mk(box(.03, .26, .19), mat(0x3A424B, .6, .45), .80, 0, zd + .115, null, O.cal); mk(cyl(.017, .035, 14), dark, .815, 0, zd + .115, ZR, O.cal);
    [[.72, .105], [.72, -.105], [.58, .105], [.58, -.105]].forEach(([x, y]) => mk(cyl(.012, .016, 6), steel, x, y, zd + .205, ZR, O.cal));   // flange and cover bolts
    O.cap = mk(cyl(.09, .03, 32), mat(0x5A7DB5, .5, .5), .64, 0, zd + .215, ZR, O.cal); mk(cyl(.108, .012, 32), steel, .64, 0, zd + .2, ZR, O.cal);
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6; mk(cyl(.009, .012, 6), dark, .64 + Math.cos(a) * .1, Math.sin(a) * .1, zd + .228, ZR, O.cal); }
    mk(cyl(.058, .05, 20), mat(0x1B1D20, .1, .8), .64, 0, zd + .255, ZR, O.cal);
    O.vol = mk(cyl(.075, .13, 28), mat(0x39C6E6, .1, .3, .0), .64, 0, zd + .165, ZR, O.cal);    // air in the cylinder (cutaway), opacity follows pressure
    O.shell = mk(cyl(.095, .16, 28), mat(0xBFD4EA, .1, .2, .22), .64, 0, zd + .16, ZR, O.cal);
    O.pist = mk(cyl(.07, .02, 28), mat(0xD6A21E, .7, .35), .64, 0, zd + .1, ZR, O.cal);
    O.spr = new T.Group(); O.cal.add(O.spr); O.spr.position.set(.64, 0, zd + .045);
    for (let k = 0; k < 6; k++) mk(new T.TorusGeometry(.05, .006, 8, 20), mat(0xC7852E, .7, .4), 0, 0, k * .012, null, O.spr);
    O.levIn = new T.Group(); O.levOut = new T.Group(); O.cal.add(O.levIn); O.cal.add(O.levOut); O.levIn.position.set(.5, 0, 0); O.levOut.position.set(.5, 0, 0);
    [[O.levIn, -1], [O.levOut, 1]].forEach(([g, f]) => { [-1, 1].forEach(v => { const m = mk(box(.50, .03, .026), cal, .05, v * .105, f * .143, null, g); m.rotation.set(0, -f * .09, v * .10); }); mk(box(.05, .26, .04), cal, .29, 0, f * .165, null, g); mk(cyl(.014, .28, 10), steel, -.18, 0, f * .122, null, g); });
    mk(cyl(.02, .33, 12), steel, .79, 0, 0, ZR, O.cal);
    O.padIn = new T.Group(); O.padOut = new T.Group(); O.cal.add(O.padIn); O.cal.add(O.padOut);
    [[O.padIn, -1], [O.padOut, 1]].forEach(([g, f]) => { mk(box(.15, .30, .022), mat(0x59616B, .6, .5), 0, 0, f * .028, null, g); g.lining = mk(box(.13, .27, .012), mat(0x24262A, .9, .35), 0, 0, -f * .0, null, g); g.lining.position.z = -f * .004; g.lining.userData.f = f; });
    O.padIn.position.set(.30, 0, -PZ); O.padOut.position.set(.30, 0, PZ);
    O.slk = mk(cyl(.018, .30, 10), cal, .79, .10, 0, ZR, O.cal); O.slkKnob = mk(cyl(.026, .035, 8), mat(0xD6A21E, .7, .4), .79, .10, .20, ZR, O.cal);
    O.park = new T.Group(); O.cal.add(O.park); O.park.position.set(.64, 0, .215); O.park.rotation.x = -Math.PI / 2; mk(cyl(.058, .13, 20), mat(0x5A7DB5, .5, .5, .45), 0, 0, 0, null, O.park);
    O.parkSpr = new T.Group(); O.park.add(O.parkSpr); for (let k = 0; k < 7; k++) mk(new T.TorusGeometry(.04, .005, 8, 18), mat(0xC7852E, .7, .4), 0, -.055 + k * .018, 0, [Math.PI / 2, 0, 0], O.parkSpr);
    O.parkKey = mk(box(.06, .02, .02), mat(0xC4312E, .4, .5), 0, -.08, 0, null, O.park);
    /* pipe, cock, gauge, hose */
    const pm = mat(0xB9A27A, .7, .4);
    O.pipeA = new V3(1.15, .78, .38); mk(cyl(.014, .5, 10), pm, 1.15, .78, .38, [0, 0, Math.PI / 2]); mk(cyl(.014, .22, 10), pm, 1.4, .67, .38, null).rotation.z = 0;
    O.cock = new T.Group(); root.add(O.cock); O.cock.position.set(1.4, .78, .38); mk(cyl(.035, .1, 12), mat(0xC4312E, .4, .5), 0, 0, 0, null, O.cock);
    O.handle = new T.Group(); O.cock.add(O.handle); mk(box(.14, .02, .03), mat(0xC4312E, .4, .5), 0, .07, 0, null, O.handle);
    const gm = mk(cyl(.09, .03, 32), mat(0xEEF1F4, .2, .5), 1.4, 1.0, .4, ZR); mk(cyl(.011, .2, 8), pm, 1.4, .89, .39, null).rotation.z = 0;
    O.gauge = new T.Group(); root.add(O.gauge); O.gauge.position.set(1.4, 1.0, .42); O.needle = mk(box(.008, .075, .004), mat(0xC4312E, .2, .5), 0, .03, 0, null, O.gauge);
    mk(cyl(.026, .04, 6), mat(0x8A9099, .8, .4), 1.05, .78, .38, [0, 0, Math.PI / 2]); mk(cyl(.021, .02, 14), pm, 1.025, .78, .38, [0, 0, Math.PI / 2]); mk(cyl(.021, .02, 14), pm, 1.075, .78, .38, [0, 0, Math.PI / 2]);   // union nut in the pipe
    O.hoseMat = mat(0x1B1D20, .1, .8); O.hose = null; O.hoseStubs = [];
    O.port = new V3(.68, .13, 0); mk(cyl(.018, .03, 10), mat(0xD6A21E, .7, .4), .68, .125, 0, null, O.cal);
    O.leakAt = new V3(1.05, .78, .38);
    /* particles */
    const mkPts = (n, col, size, add, op) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); const p = new T.Points(g, new T.PointsMaterial({ color: col, size, transparent: true, opacity: op, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending })); p.frustumCulled = false; root.add(p); p.pool = Array.from({ length: n }, () => ({ l: 0, p: new V3(), v: new V3() })); p.i = 0; return p; };
    O.smoke = mkPts(110, 0x8F8F92, .12, false, .35); O.spark = mkPts(90, 0xFFA23A, .035, true, 1); O.air = mkPts(120, 0xDFF3FF, .05, false, .55);
    A.lab.cam.tTgt.set(.42, .18, .1);
  }
  const emit = (P, pos, vel, life, spread) => { const q = P.pool[P.i = (P.i + 1) % P.pool.length]; q.l = life; q.life = life; q.p.copy(pos); q.v.set(vel.x + (Math.random() - .5) * spread, vel.y + (Math.random() - .5) * spread, vel.z + (Math.random() - .5) * spread); };
  function stepParts(P, dt, g, drag) {
    const a = P.geometry.attributes.position.array;
    P.pool.forEach((q, i) => { if (q.l > 0) { q.l -= dt; q.v.y += g * dt; q.v.multiplyScalar(1 - drag * dt); q.p.addScaledVector(q.v, dt); a[i * 3] = q.p.x; a[i * 3 + 1] = q.p.y; a[i * 3 + 2] = q.p.z; } else { a[i * 3 + 1] = -50; } });
    P.geometry.attributes.position.needsUpdate = true;
  }
  const discWorld = (ang, r) => new V3(Math.cos(ang) * r, Math.sin(ang) * r, .068);

  /* ───────────────────────── simulation ───────────────────────── */
  function reset(id) {
    const sc = SC.find(x => x.id === id) || SC[0];
    S = { sc, id: sc.id, t: 0, v: 130 / 3.6, vw: 130 / 3.6, dist: 0, p: 0, pd: 0, fw: 1, clr: 3, thk: 12, T: 30, Tin: 30, Tout: 30, ang: 0, apply: false, held: false, release: 0, drag: 0, dragIn: 0, dragOut: 0, stuckPad: 0,
      cockClosed: false, leak: 0, grade: 0, lowAdh: false, parkStuck: false, parkManual: false, clrGrow: 0, script: [], si: 0, hose: 'ok', hoseTension: 0, snagAng: 0, hoseT: 0, wsp: S ? S.wsp : true, ts: S ? S.ts : 1, v0: 130 / 3.6,
      demand: 1, N: 4, nf: 0, ph: 0, f: 0, fb: 0, slip: 0, dec: 0, peakT: 30, dist0: 0, xp: 0, flags: {}, stopT: null, lockT: 0, wspCnt: 0, spark: 0, mu: 1, parkVent: 0, rel: false, hurt: false };
    sc.setup(S); S.v0 = S.v; S.vw = S.v; hist = []; tele = -1; S.dist0 = S.grade ? null : baseline();
    S.dragIn = S.dragOut = 0; if (O) { if (O.hose) { root.remove(O.hose); O.hose = null; } O.hoseStubs.forEach(m => root.remove(m)); O.hoseStubs = []; }
    renderInfo();
  }
  function baseline() {   // stopping distance of the same coach with a healthy brake, for comparison
    const keep = S; S = Object.assign({}, keep, { script: [[2, 'apply', 1]], si: 0, nf: 0, cockClosed: false, leak: 0, hose: 'ok', drag: 0, dragIn: 0, dragOut: 0, stuckPad: 0, parkStuck: false, clrGrow: 0, clr: 3, t: 0, v: keep.v0, vw: keep.v0, dist: 0, p: 0, ph: 0, T: 30, Tin: 30, Tout: 30, apply: false, held: false, stopT: null, fw: 1, slip: 0, lockT: 0, d0: null, flags: {} });
    for (let t = 0; t < 400 && S.v > .05; t += .004) physics(.004); const d = S.dist - (S.d0 || 0); S = keep; return d;
  }
  function command(c, a) {
    if (c === 'apply') { if (S.d0 == null) S.d0 = S.dist; S.apply = true; S.held = false; S.demand = a || 1; }
    else if (c === 'release') { S.apply = false; S.release = 1; }
    else if (c === 'stick') { S.drag = a; S.dragIn = S.dragOut = a / 2; }
    else if (c === 'jam') { S.dragIn = a; S.dragOut = 0; S.drag = a; S.stuckPad = 1; }
    else if (c === 'snag') { S.hose = 'snag'; S.snagAng = Math.atan2(.18, .6); }
    else if (c === 'hold') { S.grade = S.grade || .025; S.apply = true; S.held = true; S.demand = 1; }
  }
  function physics(h) {
    while (S.si < S.script.length && S.t >= S.script[S.si][0]) { const q = S.script[S.si++]; if (q[1] !== 'noop') command(q[1], q[2]); }
    /* demand and supply */
    let pd = S.apply ? PN * (S.demand || 1) : 0;
    if (S.held) { const target = 80 / 3.6, err = S.v - target; pd = clamp(PN * (.45 + err * .08), 0, PN * 1.2); if (S.v < target - 2) pd = 0; }
    if (S.cockClosed) pd = 0;
    if (S.leak) pd *= (1 - S.leak);
    if (S.hose === 'burst') pd = 0;
    S.pd = pd;
    /* wheel slide protection: dump factor */
    if (S.wsp) { if (S.slip > .2 && S.v > 3) S.fw = Math.max(.15, S.fw - 8 * h); else if (S.slip < .08) S.fw = Math.min(1, S.fw + 1.4 * h); if (S.slip > .2 && S.fw < .6) S.wspCnt += h; } else S.fw = 1;
    const pt = pd * S.fw, tau = (pt > S.p ? .75 : (S.fw < 1 ? .18 : 1.0)) * (S.hose === 'burst' ? .15 : 1);
    S.p += (pt - S.p) / tau * h; if (S.p < 0) S.p = 0;
    if (S.hose === 'burst' && S.p < .02) S.p = 0;
    /* pad gap, piston, clamp force */
    if (S.clrGrow && S.apply) S.clr = Math.min(14, S.clr + S.clrGrow * h * .55);
    const pT = .5 * (S.clr / 3), stroke = 14, noStroke = S.clr > 12;
    const reach = noStroke ? 0 : clamp((S.p - pT) / (PN - pT), 0, 1.15);
    S.xp = noStroke ? Math.min(stroke, S.p / PN * stroke * .9) : Math.min(S.clr, S.p / pT * S.clr);
    /* the healthy axles of the coach: normal cylinder pressure, with working wheel slide protection */
    const pdh = S.held ? pd : (S.apply ? PN * (S.demand || 1) : 0); S.ph += (pdh - S.ph) / (pdh > S.ph ? .75 : 1.0) * h;
    const fh = clamp((S.ph - .5) / (PN - .5), 0, 1.15);
    S.mu = 1 - .4 * clamp((S.T - 450) / 300, 0, 1);
    let ff = reach + S.drag * (S.parkStuck && S.parkManual ? 0 : 1) * (S.parkStuck ? 1 : 1);
    if (S.parkStuck && !S.parkManual) ff = Math.max(reach, S.drag);
    if (S.hose === 'burst') ff = .5 * fh;          // the other wheel of the axle still brakes, this one has no air
    S.f = Math.min(ff, 1.3); const Fb = FB_NOM * S.f * S.mu; S.fb = Fb;
    /* wheel and vehicle */
    const vref = Math.max(S.v, 8), slip = clamp((S.v - S.vw) / vref, 0, 1); S.slip = S.v > 2 ? slip : 0;
    const peak = S.lowAdh ? .075 : .17, mua = slip < .1 ? peak * slip / .1 : peak * (1 - .4 * (slip - .1) / .9);
    const Fadh = S.v > .1 ? mua * MX * G : 0;
    S.vw = Math.max(0, S.vw + (Fadh - Fb) / 500 * h); if (S.vw > S.v) S.vw = S.v;
    const Fh = S.v > .1 ? Math.min(FB_NOM * fh, peak * MX * G * (S.wsp || !S.lowAdh ? .92 : .6)) : 0;
    const Mt = S.N * MX, Ft = S.nf * Fadh + (S.N - S.nf) * Fh + S.N * 240 - Mt * G * S.grade;
    S.v = Math.max(0, S.v - Ft / Mt * h);
    if (S.grade && S.v > 40) S.v = 40;
    if (S.v < .05 && !S.grade) { S.v = 0; S.vw = 0; if (S.stopT == null) S.stopT = S.t; }
    S.dec = Ft / Mt; S.dist += S.v * h;
    if (S.vw < .3 && S.v > 3) S.lockT += h;
    /* heat */
    const Q = Fb * S.vw * .5, hA = 25 + 2.2 * S.vw;
    S.T += (Q - hA * (S.T - TA)) / (CD / (S.heatK || 1)) * h; S.peakT = Math.max(S.peakT, S.T);
    const share = S.stuckPad ? .85 : .5;   // jammed pad: hotter face
    S.Tin += (Q * (share) * 2 - hA * (S.Tin - TA)) / CD * h; S.Tout += (Q * (1 - share) * 2 - hA * (S.Tout - TA)) / CD * h;
    S.t += h;
  }

  /* ───────────────────────── drawing the state ───────────────────────── */
  const tc = new T.Color();
  function glowColor(Tc) { const k = clamp((Tc - 220) / 380, 0, 1); tc.setRGB(k > 0 ? .6 + .4 * k : 0, k * .35 * k, k * k * .05); return tc; }
  function hoseCurve() {
    const B = O.port.clone(), Ap = O.pipeA.clone().add(new V3(.3, 0, 0)); const pts = [];
    const sag = new V3((Ap.x + B.x) / 2 + .02, Math.min(Ap.y, B.y) - .07, (Ap.z + B.z) / 2 + .08);
    if (S.hose === 'snag') {
      /* the hose is picked up by a disc bolt at the rim, then winds inwards round the axle, a little more each turn */
      const wa = S.ang + S.snagAng, turns = .35 + 2.7 * clamp(S.hoseTension, 0, 1), n = Math.max(8, Math.round(turns * 14));
      const start = discWorld(wa, .33); start.z = .09; pts.push(Ap, Ap.clone().lerp(start, .55).add(new V3(0, -.04, .03)));
      for (let i = 0; i <= n; i++) { const u = i / n, a = wa + u * turns * TAU, r = .33 - .19 * Math.min(1, u * 1.6), q = discWorld(a, r); q.z = .09 + .26 * u + .006 * Math.sin(u * 40); pts.push(q); }
      const last = pts[pts.length - 1]; pts.push(last.clone().lerp(B, .5).add(new V3(0, .05, .1)), B);
    } else pts.push(Ap, Ap.clone().lerp(sag, .7), sag, B);
    return new T.CatmullRomCurve3(pts);
  }
  function drawHose(dt) {
    if (O.hose) { root.remove(O.hose); O.hose.geometry.dispose(); O.hose = null; }
    O.hoseStubs.forEach(m => { root.remove(m); m.geometry.dispose(); }); O.hoseStubs = [];
    if (S.hose === 'burst') {
      const B = O.port.clone(), Ap = O.pipeA.clone().add(new V3(.3, 0, 0)), w = S.hoseT - S.burstT;
      const c1 = new T.CatmullRomCurve3([Ap, Ap.clone().add(new V3(.07, -.05 - .05 * Math.sin(w * 7), .05)), Ap.clone().add(new V3(.14 + .04 * Math.sin(w * 9), -.15, .1))]);
      const c2 = new T.CatmullRomCurve3([B, B.clone().add(new V3(-.05, .05, .02)), B.clone().add(new V3(-.1 + .04 * Math.cos(w * 8), .13, .05))]);
      [c1, c2].forEach(c => { const m = new T.Mesh(new T.TubeGeometry(c, 10, .014, 8, false), O.hoseMat); root.add(m); O.hoseStubs.push(m); });
      return;
    }
    O.hose = new T.Mesh(new T.TubeGeometry(hoseCurve(), 160, .014, 8, false), O.hoseMat); root.add(O.hose);
  }
  function snagUpdate(dt) {
    if (S.hose === 'snag') {
      S.hoseT += dt; S.hoseTension += dt / 9 * clamp(S.v / S.v0, .4, 1);   // the hose takes up its slack turn by turn, about 10 s to tear at line speed
      if (S.hoseTension > 1) { S.hose = 'burst'; S.burstT = S.hoseT; S.p = Math.max(S.p, 1.5); for (let k = 0; k < 40; k++) emit(O.air, O.port, new V3(-1 + Math.random() * .5, .8 + Math.random() * .8, Math.random() - .5), .9, 1.8); S.flags.burst = 1; }
    } else if (S.hose === 'burst') S.hoseT += dt;
  }
  function update(dt) {
    const k = dt * S.ts, n = Math.max(1, Math.ceil(k / .004)), h = k / n;
    for (let i = 0; i < n; i++) physics(h);
    S.hoseT = S.hoseT || 0; snagUpdate(k);
    S.ang -= S.vw * k / R; S.ang = S.ang % TAU; O.wheel.rotation.z = S.ang;
    O.sl.position.x = (O.sl.position.x - S.v * k) % 1.2;
    /* temperature glow, per face when one pad drags */
    const Tm = S.T; O.discMat.emissive.copy(glowColor(Tm)); O.discMat.emissiveIntensity = 1;
    O.discMat.color.setRGB(.17 + clamp((Tm - 250) / 600, 0, 1) * .2, .19 - clamp((Tm - 200) / 500, 0, 1) * .1, .21 - clamp((Tm - 200) / 400, 0, 1) * .15);
    /* pads (gap drawn 3 times real); a stuck piston or a parking spring keeps both on the disc, a jammed holder keeps one */
    const gn = Math.max(0, (S.clr - S.xp) / 2), bothOn = S.drag > 0 && (S.id === 'bind' || S.id === 'park'), inOn = S.id === 'jam' && S.stuckPad;
    O.padIn.position.z = -(PZ + (bothOn ? 0 : gn / 1000 * 3)); O.padOut.position.z = PZ + (bothOn || inOn ? 0 : gn / 1000 * 3);   // the jammed pad is the one on the near side, where it can be seen
    O.padIn.children[1].scale.z = O.padOut.children[1].scale.z = Math.max(.35, S.thk / 12);
    /* actuator cutaway */
    O.vol.material.opacity = clamp(S.p / PN, 0, 1.2) * .65; O.pist.position.z = -.015 + clamp(S.xp, 0, 14) * .0035; O.spr.scale.z = Math.max(.35, 1 - S.xp * .045);
    O.slkKnob.rotation.y += (S.apply && !S.clrGrow ? dt * 1.5 : 0);
    const parkApplied = S.parkStuck && !S.parkManual; O.parkSpr.scale.y = parkApplied ? 1 : .55; O.parkKey.rotation.z = parkApplied ? 0 : Math.PI / 2;
    O.cock.children[0].material.color.setHex(S.cockClosed ? 0x7A1612 : 0xC4312E); O.handle.rotation.z = S.cockClosed ? Math.PI / 2 : 0;
    O.needle.rotation.z = -(clamp(S.p, 0, 4) / 4 * 4.4 - 2.2);
    drawHose(dt);
    /* particles */
    const rate = dt * 60;
    const pad = new V3(.30, 0, PZ);
    if (S.T > 330 && Math.random() < rate * clamp((S.T - 330) / 400, 0, 1) * .5) emit(O.smoke, new V3(.34 + (Math.random() - .5) * .12, .18 + (Math.random() - .5) * .1, .12 + Math.random() * .1), new V3(.05, .22, .05), 2.4, .1);
    if (S.lockT > .15 && S.vw < .5 && S.v > 3) for (let q = 0; q < 2; q++) emit(O.spark, new V3(0, -R, 0), new V3(S.v * .015 + Math.random() * .6, .4 + Math.random() * .7, (Math.random() - .5) * .8), .45, .3);
    if (S.leak && S.p > .05 && Math.random() < rate * .7) emit(O.air, O.leakAt.clone().add(new V3((Math.random() - .5) * .02, .02, .01)), new V3(.1, .5, .2), .7, .5);
    if (S.hose === 'burst' && S.p > .05) for (let q = 0; q < 2; q++) emit(O.air, O.port.clone().add(new V3(-.08, .09, .05)), new V3(-.5, 1.1, .4), .6, 1.3);
    if (S.stuckPad && S.T > 300 && Math.random() < rate * .4) emit(O.spark, discWorld(S.ang, .3), new V3(0, .2, .1), .25, .4);
    stepParts(O.smoke, dt, .35, .6); stepParts(O.spark, dt, -2.2, 1.2); stepParts(O.air, dt, 0, 1.4);
    /* history for the chart */
    if (S.t - tele >= .4) { tele = S.t; hist.push([S.t, S.v * 3.6, S.vw * 3.6, S.p, S.T]); if (hist.length > 360) hist.shift(); }
  }

  /* ───────────────────────── stage overlay ───────────────────────── */
  const SEV = { normal: 'ok', bind: 'warn', jam: 'warn', park: 'warn', cock: 'fail', leak: 'fail', hose: 'fail', slide: 'warn', fade: 'warn', adjust: 'warn' };
  const FOCUS = {
    normal: ['Brake cylinder', () => new V3(.64, .09, .14)],
    bind: ['Pad stays on the disc', () => new V3(.30, .14, .10)],
    jam: ['Pad holder seized', () => new V3(.30, -.1, .11)],
    park: ['Parking spring stuck applied', () => new V3(.64, -.03, .27)],
    cock: ['Isolating cock closed', () => new V3(1.4, .78, .42)],
    leak: ['Air escaping at the pipe joint', () => O.leakAt],
    hose: ['Hose hangs low and can snag', () => O.port.clone().lerp(new V3(1.4, .78, .38), .62)],
    slide: ['Wheel skidding on the rail', () => new V3(0, -R, .05)],
    fade: ['Disc overheating', () => new V3(-.22, .28, .1)],
    adjust: ['Slack adjuster not taking up wear', () => new V3(.79, .10, .22)]
  };
  const NAMES = [['Brake disc', () => new V3(-.22, .28, .1)], ['Pads', () => new V3(.30, .14, .10)], ['Brake cylinder', () => new V3(.64, .09, .14)], ['Parking spring', () => new V3(.64, -.03, .27)], ['Hose', () => new V3(1.0, .6, .42)], ['Isolating cock', () => new V3(1.4, .78, .42)]];
  function scr(v, w, h) { const p = v.clone().project(A.lab.camera); return { x: (p.x * .5 + .5) * w, y: (-p.y * .5 + .5) * h, z: p.z }; }
  function state() {
    if (S.hose === 'burst') return ['Hose torn: this wheel has no brake', 'fail']; if (S.hose === 'snag') return ['Hose is being dragged round the wheel', 'warn'];
    if (S.T > 650) return ['Disc overheated, crack risk', 'fail']; if (S.T > 450) return ['Brake fade: friction falling', 'warn'];
    if (S.slip > .2 && S.v > 3) return [S.vw < .5 ? 'Wheel locked and sliding' : 'Wheel slide ' + fmt(S.slip * 100) + ' %', 'fail'];
    if (S.cockClosed && S.apply) return ['Brake applied, but no air reaches the cylinder', 'fail']; if (S.leak && S.apply) return ['Brake applied, but air is leaking out', 'fail'];
    if (S.parkStuck && !S.parkManual) return ['Parking spring holds the pads on the disc', 'warn']; if (S.clr > 12) return ['Pad gap too large: piston runs out of stroke', 'fail']; if (S.clr > 4.5) return ['Pad gap ' + fmt(S.clr, 1) + ' mm, limit 4 mm', 'warn'];
    if (S.drag > 0 && S.p < .1 && S.d0 != null) return ['Brake released, pads still rubbing the disc', 'warn'];
    if (S.v < .1) return ['Train stopped', 'ok']; if (S.apply) return ['Brake applied', 'ok']; return ['Running, brake off', 'ok'];
  }
  function hud(w, h) {
    const cv = A.$('m2d'), dpr = Math.min(devicePixelRatio || 1, 2); if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const F = '"IBM Plex Sans", system-ui, sans-serif', COL = { ok: '#1F9D6B', warn: '#E8890C', fail: '#D63B3B' };
    /* state chip, top left */
    const [msg, lv] = state(); c.font = '600 13px ' + F; const tw = c.measureText(msg).width + 34;
    c.fillStyle = 'rgba(12,18,28,.82)'; c.fillRect(14, 14, tw, 32); c.fillStyle = COL[lv]; c.fillRect(14, 14, 4, 32); c.beginPath(); c.arc(32, 30, 5, 0, TAU); c.fill(); c.fillStyle = '#F2F5F9'; c.fillText(msg, 44, 35);
    /* the one part that matters for this fault */
    const fc = S.id === 'hose' && S.hose !== 'ok' ? [S.hose === 'burst' ? 'Hose torn off here' : 'Hose wrapping round the axle', S.hose === 'burst' ? () => O.pipeA.clone().add(new V3(.1, -.08, .06)) : () => new V3(-.2, .22, .16)] : FOCUS[S.id];
    if (fc) {
      const p = scr(fc[1](), w, h);
      if (p.z < 1) {
        const k = (S.t * 1.6) % 1; c.strokeStyle = '#FFB020'; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, 12 + k * 16, 0, TAU); c.globalAlpha = 1 - k; c.stroke(); c.globalAlpha = 1;
        c.beginPath(); c.arc(p.x, p.y, 5, 0, TAU); c.fillStyle = '#FFB020'; c.fill();
        c.font = '700 13px ' + F; const lw = c.measureText(fc[0]).width + 20, left = p.x > w * .55, bx = left ? p.x - 46 - lw : p.x + 46, by = Math.max(60, p.y - 70);
        c.strokeStyle = '#FFB020'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(left ? bx + lw : bx, by + 15); c.stroke();
        c.fillStyle = '#FFB020'; c.fillRect(bx, by, lw, 30); c.fillStyle = '#1A1205'; c.fillText(fc[0], bx + 10, by + 20);
      }
    }
    /* optional plain part names, no leader lines */
    if (ui && ui.names.checked) {
      c.font = '600 12px ' + F;
      NAMES.forEach(([t, fn]) => { const p = scr(fn(), w, h); if (p.z >= 1) return; c.fillStyle = '#F2F5F9'; c.beginPath(); c.arc(p.x, p.y, 3.5, 0, TAU); c.fill(); const tw2 = c.measureText(t).width + 12; c.fillStyle = 'rgba(12,18,28,.8)'; c.fillRect(p.x + 8, p.y - 11, tw2, 22); c.fillStyle = '#F2F5F9'; c.fillText(t, p.x + 14, p.y + 4); });
    }
  }
  /* ───────────────────────── side panel ───────────────────────── */
  function css() {
    if (document.getElementById('blcss')) return; const s = document.createElement('style'); s.id = 'blcss';
    s.textContent = `.bl-h{font:700 10.5px var(--mono,monospace);letter-spacing:.08em;text-transform:uppercase;color:var(--tx3);margin:14px 0 6px}.bl-h:first-child{margin-top:0}
.bl-list{display:flex;flex-direction:column;gap:1px}.bl-item{display:flex;align-items:center;gap:9px;padding:7px 9px;border:1px solid transparent;border-radius:3px;font:500 12.5px var(--sans,inherit);cursor:pointer;background:none;color:var(--tx);text-align:left;width:100%}
.bl-item:hover{background:var(--blue-pale)}.bl-item.on{border-color:var(--blue);background:var(--blue-pale);font-weight:700;color:var(--blue-dk)}.bl-dot{width:8px;height:8px;border-radius:50%;flex:none;background:#1F9D6B}.bl-dot.warn{background:#E8890C}.bl-dot.fail{background:#D63B3B}
.bl-m{display:grid;grid-template-columns:1fr 1fr;gap:8px}.bl-m div{border:1px solid var(--line);border-radius:3px;padding:7px 9px}.bl-m small{display:block;font:700 9.5px var(--sans,inherit);letter-spacing:.05em;text-transform:uppercase;color:var(--tx3)}.bl-m b{display:block;font:600 17px var(--mono,monospace);color:var(--tx);margin:1px 0 4px}.bl-m i{display:block;height:4px;background:var(--line2);border-radius:2px;overflow:hidden}.bl-m i s{display:block;height:100%;width:0;background:var(--blue);transition:width .15s}
.bl-cmp{font-size:12px;color:var(--tx2);margin:8px 0 0}.bl-cmp b{color:var(--tx)}#blChart{width:100%;height:96px;display:block;border:1px solid var(--line);border-radius:3px;margin-top:8px}.bl-lg{display:flex;gap:12px;font-size:11px;color:var(--tx2);margin-top:4px}.bl-lg span:before{content:"";display:inline-block;width:10px;height:3px;margin-right:5px;vertical-align:middle;background:var(--c)}
.bl-p{font-size:13px;line-height:1.55;margin:0 0 6px;color:var(--tx)}.bl-opt{display:flex;flex-direction:column;gap:6px;margin-top:10px;font-size:12px}.bl-opt label{display:flex;gap:6px;align-items:center}.bl-opt button{align-self:flex-start}
.mc .seg{display:inline-flex}.mc .seg button{border-radius:0;margin-left:-1px}.mc .seg button:first-child{border-radius:3px 0 0 3px;margin:0}.mc .seg button:last-child{border-radius:0 3px 3px 0}.mc .go{background:var(--blue);color:#fff;border-color:var(--blue)}.bl-det{margin-top:14px;font-size:11.5px;color:var(--tx2)}.bl-det summary{cursor:pointer;font-weight:600;color:var(--tx)}.bl-det p{margin:6px 0;line-height:1.5}`;
    document.head.appendChild(s);
  }
  function renderInfo() {
    if (!ui) return; const sc = S.sc;
    ui.info.innerHTML = `<div class="bl-h">Choose a situation</div><div class="bl-list">${SC.map(x => `<button class="bl-item${x.id === S.id ? ' on' : ''}" data-id="${x.id}"><span class="bl-dot ${SEV[x.id]}"></span>${x.n}</button>`).join('')}</div>
      <div class="bl-h">Live readings</div><div class="bl-m"><div><small>Train speed</small><b id="blV">0</b><i><s id="blVb"></s></i></div><div><small>Cylinder pressure</small><b id="blP">0</b><i><s id="blPb"></s></i></div><div><small>Clamp force</small><b id="blF">0</b><i><s id="blFb"></s></i></div><div><small>Disc temperature</small><b id="blT">0</b><i><s id="blTb"></s></i></div></div>
      <div class="bl-cmp" id="blCmp"></div><canvas id="blChart"></canvas><div class="bl-lg"><span style="--c:#4C9AFF">Train speed</span><span style="--c:#FF6B5B">Disc temperature</span></div>
      <div class="bl-h">What is happening</div><p class="bl-p">${sc.what}</p><div class="bl-h">What you will see</div><p class="bl-p">${sc.see}</p><div class="bl-h">How it is found and fixed</div><p class="bl-p">${sc.check}</p>
      <div class="bl-opt">${S.id === 'slide' ? '<label><input type="checkbox" id="blWsp"' + (S.wsp ? ' checked' : '') + '> Wheel slide protection on</label>' : ''}${S.id === 'park' ? '<button id="blKey" type="button">Release the spring by hand</button>' : ''}<label><input type="checkbox" id="blNames"' + (ui.names && ui.names.checked ? ' checked' : '') + '> Show part names</label></div>
      <details class="bl-det"><summary>What is drawn from the drawings</summary><p>From the drawings: wheel 952 mm new, disc 460 to 750 mm with 12 bolts, caliper at the bogie frame end level with the axle (pads 300 mm and cylinder cover 640 mm from the axle), pad gap 2 to 4 mm, wear limit 5 mm, and the outline of the caliper housing (about 290 by 240 mm, with the cylinder cover and bolted end flange).</p><p>Simplified because no drawing gives it: the inside of the housing (drawn see-through), lever shape, spring and piston internals, hose route, pipe union and gauge. Pressures, forces and heating are illustrative, scaled to about 1 m/s2 full service braking. Disc heating is sped up about 4 times in the heating scenarios so it can be watched. The pad gap is drawn 3 times real size.</p></details>`;
    ui.info.querySelectorAll('.bl-item').forEach(b => b.onclick = () => { const ts = S.ts; reset(b.dataset.id); S.ts = ts; });
    ui.names = A.$('blNames'); ui.names.onchange = null;
    const w = A.$('blWsp'); if (w) w.onchange = e => S.wsp = e.target.checked;
    const k = A.$('blKey'); if (k) k.onclick = () => { S.parkManual = true; S.drag = 0; };
  }
  function telemetry() {
    const g = id => document.getElementById(id); if (!g('blV')) return;
    const set = (id, txt, frac, col) => { g(id).textContent = txt; const b = g(id + 'b'); b.style.width = clamp(frac, 0, 1) * 100 + '%'; b.style.background = col || ''; };
    set('blV', fmt(S.v * 3.6) + ' km/h', S.v / Math.max(1, S.v0)); set('blP', fmt(S.p, 2) + ' bar', S.p / 3.5);
    set('blF', fmt(Math.min(1.3, S.f) * 100) + ' %', S.f / 1.3); set('blT', fmt(S.T) + ' deg C', S.T / 700, S.T > 650 ? '#D63B3B' : S.T > 450 ? '#E8890C' : '');
    const d = S.d0 == null ? 0 : S.dist - S.d0; g('blCmp').innerHTML = S.dist0 ? (S.v > .1 ? `Distance since braking began <b>${fmt(d)} m</b>. A healthy brake stops this train in <b>${fmt(S.dist0)} m</b>.` : `Stopped in <b>${fmt(d)} m</b>. A healthy brake stops this train in <b>${fmt(S.dist0)} m</b>.`) : `Braking distance <b>${fmt(d)} m</b>`;
    const cv = g('blChart'), dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w) return; if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const t1 = hist.length ? hist[hist.length - 1][0] : 1, t0 = Math.max(0, t1 - 90), span = Math.max(30, t1 - t0);
    [[1, S.v0 * 3.6 * 1.05, '#4C9AFF'], [4, 700, '#FF6B5B']].forEach(([ix, mx, col]) => { c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); let st = false; hist.forEach(r => { if (r[0] < t0) return; const x = 4 + (r[0] - t0) / span * (w - 8), y = h - 5 - clamp(r[ix] / mx, 0, 1) * (h - 10); st ? c.lineTo(x, y) : c.moveTo(x, y); st = true; }); c.stroke(); });
  }

  /* ───────────────────────── interface ───────────────────────── */
  function open(ctx) {
    A = ctx; const ctl = ctx.ctl, info = ctx.info; ctx.lab.type = 'brake'; css();
    A.$('m2d').style.display = 'block'; A.$('m2d').style.pointerEvents = 'none';
    A.$('mt').textContent = 'Braking lab';
    ctl.innerHTML = `<button id="blApply" class="go">Apply brake</button><button id="blRel">Release</button><button id="blRun">Restart</button><span class="seg" role="group" aria-label="Simulation speed"><button data-ts="1" class="on">1x</button><button data-ts="4">4x</button><button data-ts="20">20x</button></span>`;
    ui = { info, names: { checked: false } };
    if (!O || !root || root.parent !== ctx.lab.scene) { if (root && root.parent) root.parent.remove(root); build(); }
    S = null; reset(SC[0].id); S.ts = 1;
    A.$('blRun').onclick = () => { const w = S.wsp, ts = S.ts; reset(S.id); S.wsp = w; S.ts = ts; };
    A.$('blApply').onclick = () => { command('apply', 1); S.script = []; };
    A.$('blRel').onclick = () => { command('release'); S.script = []; };
    ctl.querySelectorAll('[data-ts]').forEach(b => b.onclick = () => { S.ts = +b.dataset.ts; ctl.querySelectorAll('[data-ts]').forEach(x => x.classList.toggle('on', x === b)); });
    Object.assign(ctx.lab.cam, { tYaw: -.38, tPitch: .1, tDist: 3.2, yaw: -.38, pitch: .1, dist: 3.2 }); ctx.lab.cam.tTgt.set(.45, .1, .12); ctx.lab.cam.tgt.set(.45, .1, .12);
    root.visible = true;
  }
  function frame(dt, w, h) {
    if (!S || !O) return; update(Math.min(dt, .1)); hud(w, h);
    if (S.t - (S.lastTele || 0) > .2 || S.t < .3) { S.lastTele = S.t; telemetry(); }
  }
  function close() { if (A) {  const m = A.$('m2d'); m.style.pointerEvents = ''; m.style.display = 'none'; } if (root) root.visible = false; }
  return { sim: sec => { for (let t = 0; t < sec; t += .004) { physics(.004); snagUpdate(.004); if (S.t - tele >= .4) { tele = S.t; hist.push([S.t, S.v * 3.6, S.vw * 3.6, S.p, S.T]); } } return S; }, open, frame, close, hist: () => hist, scenarios: SC, state: () => S, set: id => { reset(id); }, ts: v => { if (S) S.ts = v; }, cmd: command };
})();
