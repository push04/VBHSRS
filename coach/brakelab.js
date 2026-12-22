/* Vande Bharat 3D coach: braking lab.
   One wheel, its wheel-mounted disc and the lever-type caliper unit (Knorr-Bremse RZS) drawn large, with a small physics model behind them,
   so brake faults can be watched as they happen: binding, jammed pad, brake fail (cock shut, leak), hose snagged and torn, wheel slide with and
   without wheel slide protection, stuck parking spring, fade on a grade, and a failed slack adjuster.
   Dimensions come from the drawings (wheel 952 mm, disc 460 to 750 mm, pads straddling the disc 300 mm from the axle, pad clearance 2 to 4 mm).
   Pressures, forces and rates are illustrative, scaled to about 1 m/s2 full service braking; they are not drawing values. Pad gaps are drawn 3 times larger than real.
   coach.js calls BrakeLab.open() / frame() / close() for the modal type 'brake'. */
window.BrakeLab = (function () {
  'use strict';
  const T = THREE, TAU = Math.PI * 2, V3 = T.Vector3;
  const R = .476, MX = 12500, G = 9.81, FB_NOM = 12500, PN = 3.0, CD = 20000, TA = 25;
  let A = null, root = null, O = null, S = null, ui = null, hist = [], tele = 0, lastCtl = null;

  const mat = (c, m, r, o) => new T.MeshStandardMaterial({ color: c, metalness: m == null ? .6 : m, roughness: r == null ? .45 : r, transparent: o != null && o < 1, opacity: o == null ? 1 : o });
  const mk = (geo, m, x, y, z, rot, parent) => { const o = new T.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); if (rot) o.rotation.set(rot[0], rot[1], rot[2]); (parent || root).add(o); return o; };
  const cyl = (r, h, s) => new T.CylinderGeometry(r, r, h, s || 24), box = (w, h, d) => new T.BoxGeometry(w, h, d), ZR = [Math.PI / 2, 0, 0];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const fmt = (x, n) => (+x).toFixed(n == null ? 0 : n);

  /* ───────────────────────── scenarios ───────────────────────── */
  const SC = [
    { id: 'normal', n: 'Normal service stop', t: 'A healthy brake: pressure builds, the piston takes up the pad gap, the pads clamp, the disc warms and the train stops.',
      what: 'Air pressure fills the brake cylinder. The piston pushes the lever arms, the arms close the two pad holders on the disc, friction turns the train\'s energy into heat in the disc, and the pads release again when the air is vented.',
      see: 'Gap closes, clamp force and disc temperature rise together, train and wheel speed fall at the same rate. After release the gap returns to 2 to 4 mm.',
      check: 'Pad clearance 2 to 4 mm in total, about equal on both sides of the disc; breather hole open; bellows undamaged; pad thickness above 5 mm (Knorr-Bremse and IRICEN checks).',
      setup: s => { s.N = 4; s.nf = 0; s.script = [[2, 'apply', 1], [999, 'noop']]; } },
    { id: 'bind', n: 'Brake binding (does not release)', t: 'After a brake application the piston or slack adjuster sticks and the pads keep rubbing the disc while the train runs.',
      what: 'The piston, its return spring or the slack adjuster is seized, so the pad gap does not come back. The pads drag on the disc with no air in the cylinder.',
      see: 'After release the gap stays at zero, the disc glows dull red then orange, smoke comes off the pads, the train loses speed without any brake applied. Raise the speed to 4x or 20x to watch it build.',
      check: 'Hot disc after a run on one wheel only (infrared check), pad gap, slack adjuster soiling or seizure, breather hole blocked, piston boot damage. Replace or free the adjuster and renew pads and disc if overheated.',
      setup: s => { s.N = 16; s.nf = 1; s.script = [[2, 'apply', .6], [9, 'release'], [10, 'stick', .32]]; } },
    { id: 'jam', n: 'Jammed pad holder (one pad drags)', t: 'One pad holder seizes on its pin. The other pad opens, so only one side rubs the disc.',
      what: 'A pad holder is jammed in its guide (rust, a broken spring clip or a bent pin). The pad on that side never retreats, wears fast and unevenly and heats one face of the disc.',
      see: 'After release one pad stays on the disc and the other opens. Temperature rises on one face, with a hot spot. Over time the pad wears taper-shaped.',
      check: 'Both pad gaps must be about equal and within 2 to 4 mm in total; pad retaining pins and holder sliding faces free; pad wear equal on both sides; disc free of thermal cracks.',
      setup: s => { s.N = 16; s.nf = 1; s.script = [[2, 'apply', .6], [9, 'release'], [10, 'jam', .16]]; } },
    { id: 'park', n: 'Parking brake stuck on', t: 'The spring-applied parking unit does not release when the train moves off.',
      what: 'The parking brake is a spring that applies the pads when its air chamber is vented. It should release when the chamber is filled. If the release air or the valve fails, the spring keeps the pads clamped.',
      see: 'The spring unit stays extended, pads pressed on the disc from the start, disc heats while the train tries to run. Release the chamber by hand with the release key to see it free.',
      check: 'Impulse magnet valve and its train-line signal, main reservoir pipe pressure (the parking brake always applies when it is lost), manual release (Bowden cable or key). Half of the wheels carry a parking unit, on diagonal corners.',
      setup: s => { s.N = 16; s.nf = 1; s.parkStuck = true; s.drag = .35; s.script = [[2, 'noop']]; } },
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
      setup: s => { s.N = 4; s.nf = 4; s.grade = .04; s.v = 22; s.script = [[1, 'hold']]; } },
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
    const steel = mat(0x9AA3AD, .8, .35), dark = mat(0x2B2E31, .6, .5), blue = mat(0x2F5FA3, .5, .5), cal = mat(0x2D6FB5, .5, .5);
    O.wheel = new T.Group(); root.add(O.wheel);
    mk(cyl(R, .13, 64), mat(0x55606B, .75, .4), 0, 0, 0, ZR, O.wheel); mk(cyl(R - .005, .131, 64), mat(0x0E5E3E, .6, .5), 0, 0, 0, ZR, O.wheel).scale.set(.985, 1, .985);
    mk(cyl(.40, .03, 48), mat(0x66707B, .75, .4), 0, 0, 0, ZR, O.wheel); mk(cyl(.15, .26, 32), steel, 0, 0, 0, ZR, O.wheel);
    O.discMat = mat(0x8E959C, .8, .35); O.discMat.emissive = new T.Color(0); O.disc = mk(discGeo(), O.discMat, 0, 0, .09, null, O.wheel);
    for (let k = 0; k < 12; k++) { const a = k * TAU / 12; mk(cyl(.014, .1, 8), steel, Math.cos(a) * .3025, Math.sin(a) * .3025, .05, ZR, O.wheel); mk(cyl(.02, .012, 8), steel, Math.cos(a) * .3025, Math.sin(a) * .3025, .11, ZR, O.wheel); }
    for (let k = 0; k < 12; k++) { const a = k * TAU / 12 + .26; mk(box(.03, .09, .016), dark, Math.cos(a) * .32, Math.sin(a) * .32, .0, null, O.wheel).rotation.z = a - Math.PI / 2; }
    mk(cyl(.09, 1.1, 20), mat(0xB04BD0, .7, .4), 0, 0, 0, ZR, root);
    mk(cyl(.16, .2, 28), mat(0x5A6A9A, .6, .4), 0, 0, -.42, ZR, root);   // axle box (behind the wheel)
    /* track */
    mk(box(14, .18, .075), mat(0x5B646E, .7, .5), 0, -R - .09, 0); O.sl = new T.Group(); root.add(O.sl);
    for (let k = -12; k < 12; k++) mk(box(.26, .14, 2.6), mat(0x5E5648, .1, .9), k * .6, -R - .26, 0, null, O.sl);
    mk(box(14, .02, 6), mat(0x39404A, .1, .95), 0, -R - .34, 0);
    /* caliper unit (the real arrangement: pads on the disc at 300 mm, levers out to a housing at 600 mm) */
    O.cal = new T.Group(); root.add(O.cal); const zd = .09;
    mk(box(.40, .35, .17), mat(0x2D6FB5, .5, .5, .3), .60, .055, zd + .115, null, O.cal); mk(box(.24, .03, .20), cal, .60, .25, zd + .115, null, O.cal);   // housing drawn as a cutaway so the piston and levers show
    O.cap = mk(cyl(.09, .03, 32), mat(0x5A7DB5, .5, .5), .64, 0, zd + .215, ZR, O.cal); mk(cyl(.108, .012, 32), steel, .64, 0, zd + .2, ZR, O.cal);
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6; mk(cyl(.009, .012, 6), dark, .64 + Math.cos(a) * .1, Math.sin(a) * .1, zd + .228, ZR, O.cal); }
    mk(cyl(.058, .05, 20), mat(0x1B1D20, .1, .8), .64, 0, zd + .255, ZR, O.cal);
    O.vol = mk(cyl(.075, .13, 28), mat(0x39C6E6, .1, .3, .0), .64, 0, zd + .165, ZR, O.cal);    // air in the cylinder (cutaway), opacity follows pressure
    O.shell = mk(cyl(.095, .16, 28), mat(0xBFD4EA, .1, .2, .22), .64, 0, zd + .16, ZR, O.cal);
    O.pist = mk(cyl(.07, .02, 28), mat(0xD6A21E, .7, .35), .64, 0, zd + .1, ZR, O.cal);
    O.spr = new T.Group(); O.cal.add(O.spr); O.spr.position.set(.64, 0, zd + .045);
    for (let k = 0; k < 6; k++) mk(new T.TorusGeometry(.05, .006, 8, 20), mat(0xC7852E, .7, .4), 0, 0, k * .012, null, O.spr);
    O.levIn = new T.Group(); O.levOut = new T.Group(); O.cal.add(O.levIn); O.cal.add(O.levOut); O.levIn.position.set(.5, 0, 0); O.levOut.position.set(.5, 0, 0);
    mk(box(.34, .06, .02), cal, -.16, 0, -.07, null, O.levIn); mk(box(.34, .06, .02), cal, -.16, 0, .07, null, O.levOut);
    mk(cyl(.02, .2, 12), steel, 0, 0, 0, ZR, O.cal).position.set(.5, 0, 0);
    O.padIn = new T.Group(); O.padOut = new T.Group(); O.cal.add(O.padIn); O.cal.add(O.padOut);
    [[O.padIn, -1], [O.padOut, 1]].forEach(([g, f]) => { mk(box(.15, .30, .022), mat(0x9AA3AD, .6, .5), 0, 0, f * .028, null, g); g.lining = mk(box(.13, .27, .012), mat(0x24262A, .9, .35), 0, 0, -f * .0, null, g); g.lining.position.z = -f * .004; g.lining.userData.f = f; });
    O.padIn.position.set(.30, 0, zd); O.padOut.position.set(.30, 0, zd);
    O.slk = mk(box(.22, .028, .03), cal, .52, .2, zd + .1, null, O.cal); O.slkKnob = mk(cyl(.022, .035, 8), mat(0xD6A21E, .7, .4), .62, .2, zd + .1, null, O.cal);
    O.park = new T.Group(); O.cal.add(O.park); O.park.position.set(.6, -.19, zd + .115); mk(cyl(.058, .13, 20), mat(0x5A7DB5, .5, .5, .45), 0, 0, 0, null, O.park);
    O.parkSpr = new T.Group(); O.park.add(O.parkSpr); for (let k = 0; k < 7; k++) mk(new T.TorusGeometry(.04, .005, 8, 18), mat(0xC7852E, .7, .4), 0, -.055 + k * .018, 0, [Math.PI / 2, 0, 0], O.parkSpr);
    O.parkKey = mk(box(.06, .02, .02), mat(0xC4312E, .4, .5), 0, -.08, 0, null, O.park);
    /* pipe, cock, gauge, hose */
    const pm = mat(0xB9A27A, .7, .4);
    O.pipeA = new V3(1.15, .78, .38); mk(cyl(.014, .5, 10), pm, 1.15, .78, .38, [0, 0, Math.PI / 2]); mk(cyl(.014, .22, 10), pm, 1.4, .67, .38, null).rotation.z = 0;
    O.cock = new T.Group(); root.add(O.cock); O.cock.position.set(1.4, .78, .38); mk(cyl(.035, .1, 12), mat(0xC4312E, .4, .5), 0, 0, 0, null, O.cock);
    O.handle = new T.Group(); O.cock.add(O.handle); mk(box(.14, .02, .03), mat(0xC4312E, .4, .5), 0, .07, 0, null, O.handle);
    const gm = mk(cyl(.09, .03, 32), mat(0xEEF1F4, .2, .5), 1.4, 1.0, .4, ZR); mk(cyl(.011, .2, 8), pm, 1.4, .89, .39, null).rotation.z = 0;
    O.gauge = new T.Group(); root.add(O.gauge); O.gauge.position.set(1.4, 1.0, .42); O.needle = mk(box(.008, .075, .004), mat(0xC4312E, .2, .5), 0, .03, 0, null, O.gauge);
    O.hoseMat = mat(0x1B1D20, .1, .8); O.hose = null; O.hoseStubs = [];
    O.port = new V3(.68, .175, zd + .12);
    O.leakAt = new V3(1.15, .78, .38);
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
  const discWorld = (ang, r) => new V3(Math.cos(ang) * r, Math.sin(ang) * r, .09);

  /* ───────────────────────── simulation ───────────────────────── */
  function reset(id) {
    const sc = SC.find(x => x.id === id) || SC[0];
    S = { sc, id: sc.id, t: 0, v: 130 / 3.6, vw: 130 / 3.6, dist: 0, p: 0, pd: 0, fw: 1, clr: 3, thk: 12, T: 30, Tin: 30, Tout: 30, ang: 0, apply: false, held: false, release: 0, drag: 0, dragIn: 0, dragOut: 0, stuckPad: 0,
      cockClosed: false, leak: 0, grade: 0, lowAdh: false, parkStuck: false, parkManual: false, clrGrow: 0, script: [], si: 0, hose: 'ok', hoseTension: 0, snagAng: 0, hoseT: 0, wsp: S ? S.wsp : true, ts: S ? S.ts : 1, v0: 130 / 3.6,
      demand: 1, N: 4, nf: 0, ph: 0, f: 0, fb: 0, slip: 0, dec: 0, peakT: 30, dist0: 0, xp: 0, flags: {}, stopT: null, lockT: 0, wspCnt: 0, spark: 0, mu: 1, parkVent: 0, rel: false, hurt: false };
    sc.setup(S); S.v0 = S.v; S.vw = S.v; hist = []; tele = -1; S.dist0 = S.grade ? null : baseline();
    S.dragIn = S.dragOut = 0; if (O) { if (O.hose) { root.remove(O.hose); O.hose = null; } O.hoseStubs.forEach(m => root.remove(m)); O.hoseStubs = []; }
    if (ui) ui.sel.value = sc.id; renderInfo();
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
    S.T += (Q - hA * (S.T - TA)) / CD * h; S.peakT = Math.max(S.peakT, S.T);
    const share = S.stuckPad ? .85 : .5;   // jammed pad: hotter face
    S.Tin += (Q * (share) * 2 - hA * (S.Tin - TA)) / CD * h; S.Tout += (Q * (1 - share) * 2 - hA * (S.Tout - TA)) / CD * h;
    S.t += h;
  }

  /* ───────────────────────── drawing the state ───────────────────────── */
  const tc = new T.Color();
  function glowColor(Tc) { const k = clamp((Tc - 300) / 450, 0, 1); tc.setRGB(k > 0 ? .6 + .4 * k : 0, k * .35 * k, k * k * .05); return tc; }
  function hoseCurve() {
    const B = O.port.clone(), Ap = O.pipeA.clone().add(new V3(.3, 0, 0)); const pts = [];
    const sag = new V3((Ap.x + B.x) / 2 + .02, Math.min(Ap.y, B.y) - .07, (Ap.z + B.z) / 2 + .08);
    if (S.hose === 'snag') {
      const wa = S.ang + S.snagAng, r = .31 + .02 * Math.sin(S.hoseT * 3), m = discWorld(wa, r);
      m.x += 0; pts.push(Ap, Ap.clone().lerp(m, .5).add(new V3(0, -.05, .05)), m, B);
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
    O.hose = new T.Mesh(new T.TubeGeometry(hoseCurve(), 28, .014, 8, false), O.hoseMat); root.add(O.hose);
  }
  function snagUpdate(dt) {
    if (S.hose === 'snag') {
      S.hoseT += dt; S.hoseTension += (S.v / 36) * dt * .2 * (1 + S.hoseTension);   // winds up faster as the slack goes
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
    O.discMat.color.setRGB(.55 + clamp((Tm - 250) / 600, 0, 1) * .15, .58 - clamp((Tm - 200) / 500, 0, 1) * .25, .6 - clamp((Tm - 200) / 400, 0, 1) * .4);
    /* pads (gap drawn 3 times real); a stuck piston or a parking spring keeps both on the disc, a jammed holder keeps one */
    const gn = Math.max(0, (S.clr - S.xp) / 2), bothOn = S.drag > 0 && (S.id === 'bind' || S.id === 'park'), inOn = S.id === 'jam' && S.stuckPad;
    O.padIn.position.z = .09 - (.0275 + (bothOn || inOn ? 0 : gn / 1000 * 3)); O.padOut.position.z = .09 + (.0275 + (bothOn ? 0 : gn / 1000 * 3));
    O.padIn.children[1].scale.z = O.padOut.children[1].scale.z = Math.max(.35, S.thk / 12);
    /* actuator cutaway */
    O.vol.material.opacity = clamp(S.p / PN, 0, 1.2) * .65; O.pist.position.z = .09 + .1 + clamp(S.xp, 0, 14) * .0035; O.spr.scale.z = Math.max(.35, 1 - S.xp * .045);
    O.slkKnob.rotation.y += (S.apply && !S.clrGrow ? dt * 1.5 : 0);
    const parkApplied = S.parkStuck && !S.parkManual; O.parkSpr.scale.y = parkApplied ? 1 : .55; O.parkKey.rotation.z = parkApplied ? 0 : Math.PI / 2;
    O.cock.children[0].material.color.setHex(S.cockClosed ? 0x7A1612 : 0xC4312E); O.handle.rotation.z = S.cockClosed ? Math.PI / 2 : 0;
    O.needle.rotation.z = -(clamp(S.p, 0, 4) / 4 * 4.4 - 2.2);
    drawHose(dt);
    /* particles */
    const rate = dt * 60;
    const pad = new V3(.30, 0, .09);
    if (S.T > 330 && Math.random() < rate * clamp((S.T - 330) / 400, 0, 1) * .5) emit(O.smoke, new V3(.34 + (Math.random() - .5) * .12, .18 + (Math.random() - .5) * .1, .12 + Math.random() * .1), new V3(.05, .22, .05), 2.4, .1);
    if (S.lockT > .15 && S.vw < .5 && S.v > 3) for (let q = 0; q < 2; q++) emit(O.spark, new V3(0, -R, 0), new V3(S.v * .015 + Math.random() * .6, .4 + Math.random() * .7, (Math.random() - .5) * .8), .45, .3);
    if (S.leak && S.p > .05 && Math.random() < rate * .7) emit(O.air, O.leakAt.clone().add(new V3((Math.random() - .5) * .02, .02, .01)), new V3(.1, .5, .2), .7, .5);
    if (S.hose === 'burst' && S.p > .05) for (let q = 0; q < 2; q++) emit(O.air, O.port.clone().add(new V3(-.08, .09, .05)), new V3(-.5, 1.1, .4), .6, 1.3);
    if (S.stuckPad && S.T > 300 && Math.random() < rate * .4) emit(O.spark, discWorld(S.ang, .3), new V3(0, .2, .1), .25, .4);
    stepParts(O.smoke, dt, .35, .6); stepParts(O.spark, dt, -2.2, 1.2); stepParts(O.air, dt, 0, 1.4);
    /* history for the chart */
    if (S.t - tele >= .4) { tele = S.t; hist.push([S.t, S.v * 3.6, S.vw * 3.6, S.p, S.T]); if (hist.length > 360) hist.shift(); }
  }

  /* ───────────────────────── HUD ───────────────────────── */
  const CALL = [['Brake cylinder (actuator)', () => new V3(.64, .1, .3)], ['Piston and spring', () => new V3(.64, .03, .2)], ['Lever arms', () => new V3(.45, .03, .16)], ['Pad holders and linings', () => new V3(.30, .16, .15)], ['Brake disc', () => new V3(-.22, .28, .1)], ['Slack adjuster', () => new V3(.55, .22, .2)], ['Parking spring unit', () => new V3(.6, -.27, .2)], ['Flexible hose', () => new V3(1.0, .6, .42)], ['Isolating cock', () => new V3(1.4, .78, .42)], ['Pressure gauge', () => new V3(1.4, 1.0, .46)]];
  function hud(w, h) {
    const cv = A.$('m2d'), dpr = Math.min(devicePixelRatio || 1, 2); if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const dark = document.body.classList.contains('dark'), ink = dark ? '#E7EDF5' : '#1B2735', sub = dark ? '#9FB0C4' : '#546579', bg = dark ? 'rgba(14,22,34,.78)' : 'rgba(255,255,255,.84)';
    c.font = '600 12px "IBM Plex Sans", system-ui, sans-serif';
    /* callouts */
    if (ui && ui.lbl.checked) {
      c.font = '600 11px "IBM Plex Sans", system-ui, sans-serif';
      const it = CALL.map(([t, fn]) => { const p = fn().project(A.lab.camera); return { t, x: (p.x * .5 + .5) * w, y: (-p.y * .5 + .5) * h, z: p.z }; }).filter(o => o.z < 1);
      [it.filter(o => o.x < w * .5), it.filter(o => o.x >= w * .5)].forEach((col, side) => {
        col.sort((a, b) => a.y - b.y); const y0 = 70, y1 = h - 150, st = col.length > 1 ? Math.min(34, (y1 - y0) / (col.length - 1)) : 0;
        col.forEach((o, i) => { const ty = y0 + i * st, tw = c.measureText(o.t).width + 12, bx = side ? w - tw - 14 : 14; c.strokeStyle = '#E07B00'; c.lineWidth = 1; c.beginPath(); c.moveTo(o.x, o.y); c.lineTo(side ? bx : bx + tw, ty); c.stroke(); c.fillStyle = '#E07B00'; c.beginPath(); c.arc(o.x, o.y, 3, 0, TAU); c.fill(); c.fillStyle = bg; c.fillRect(bx, ty - 10, tw, 20); c.strokeStyle = '#E07B00'; c.strokeRect(bx + .5, ty - 9.5, tw - 1, 19); c.fillStyle = ink; c.fillText(o.t, bx + 6, ty + 4); });
      });
    }
    /* status flags */
    const fl = []; if (S.drag > 0 && S.p < .1 && S.id !== 'park') fl.push(['BINDING: pads on the disc with no air', '#D9480F']); if (S.parkStuck) fl.push(['PARKING SPRING APPLIED', '#D9480F']); if (S.cockClosed) fl.push(['CYLINDER COCK CLOSED: no brake air', '#C92A2A']); if (S.leak && S.apply) fl.push(['AIR LEAK: pressure low', '#C92A2A']);
    if (S.hose === 'snag') fl.push(['HOSE SNAGGED ON THE WHEEL', '#D9480F']); if (S.hose === 'burst') fl.push(['HOSE TORN: this wheel has no brake', '#C92A2A']); if (S.slip > .2 && S.v > 3) fl.push([S.vw < .5 ? 'WHEEL LOCKED: sliding' : 'WHEEL SLIDE ' + fmt(S.slip * 100) + ' %', '#C92A2A']); if (S.fw < .7 && S.wsp) fl.push(['WSP dump valve venting', '#1971C2']);
    if (S.T > 650) fl.push(['DISC OVERHEATED: crack risk', '#C92A2A']); else if (S.T > 450) fl.push(['BRAKE FADE: friction falling', '#D9480F']); if (S.clr > 4.5) fl.push(['PAD GAP ' + fmt(S.clr, 1) + ' mm: above 4 mm', '#D9480F']); if (S.clr > 12) fl.push(['PISTON OUT OF STROKE', '#C92A2A']);
    c.font = '700 12px "IBM Plex Sans", system-ui, sans-serif'; fl.forEach(([t, col], i) => { const tw = c.measureText(t).width + 16, y = 12 + i * 26; c.fillStyle = col; c.fillRect(12, y, tw, 22); c.fillStyle = '#fff'; c.fillText(t, 20, y + 15); });
    /* chart */
    const cw = Math.min(w - 24, 420), ch = 112, cx = 12, cy = h - ch - 12;
    c.fillStyle = bg; c.fillRect(cx, cy, cw, ch); c.strokeStyle = dark ? '#3B4C63' : '#C9D3DF'; c.strokeRect(cx + .5, cy + .5, cw, ch);
    const ser = [[1, S.v0 * 3.6 * 1.05, '#1971C2', 'Train km/h'], [2, S.v0 * 3.6 * 1.05, '#E8590C', 'Wheel km/h'], [3, 4, '#0CA678', 'Cylinder bar'], [4, 700, '#C92A2A', 'Disc deg C']];
    const t1 = hist.length ? hist[hist.length - 1][0] : 1, t0 = Math.max(0, t1 - 90);
    ser.forEach(([ix, mx, col]) => { c.strokeStyle = col; c.lineWidth = 1.6; c.beginPath(); let st = false; hist.forEach(r => { if (r[0] < t0) return; const x = cx + 4 + (r[0] - t0) / Math.max(30, t1 - t0) * (cw - 8), y = cy + ch - 6 - clamp(r[ix] / mx, 0, 1) * (ch - 30); st ? c.lineTo(x, y) : c.moveTo(x, y); st = true; }); c.stroke(); });
    c.font = '600 10px "IBM Plex Sans", system-ui, sans-serif'; ser.forEach(([, , col, t], i) => { c.fillStyle = col; c.fillRect(cx + 8 + i * 98, cy + 8, 8, 8); c.fillStyle = sub; c.fillText(t, cx + 20 + i * 98, cy + 16); });
    c.fillStyle = sub; c.fillText('last 90 s of simulated time, 4 values on their own scales', cx + 8, cy + ch - 2 - 4);
  }
  function renderInfo() {
    if (!ui) return; const sc = S.sc;
    ui.info.innerHTML = `<div class="hd"><span class="tag">BRAKING LAB</span><div class="ttl">${sc.n}</div></div><p class="t">${sc.t}</p>
      <div class="tele" id="blTele"></div>
      <h4>What is happening</h4><p class="t">${sc.what}</p><h4>What to watch</h4><p class="t">${sc.see}</p><h4>How it is found and fixed</h4><p class="t">${sc.check}</p>
      <div class="note"><b>What is drawn from the drawings and what is not:</b> from the drawings, the wheel (952 mm new), disc (460 mm inside, 750 mm outside, 12 bolts on a 605 mm circle), the caliper position (pads 300 mm from the axle, actuator cover 640 mm out, level with the axle, under the beam end), the 2 to 4 mm pad gap and the 5 mm wear limit. Drawn as a simplified shape because no drawing gives it: the housing outline, the lever arm shape, the spring and piston internals, the hose route and the gauge. Pressures, forces and heating are illustrative, scaled to about 1 m/s2 full service braking, and the pad gap is drawn 3 times larger than real.</div>`;
  }
  function telemetry() {
    const el = document.getElementById('blTele'); if (!el) return;
    el.innerHTML = `<div><small>Train</small><b>${fmt(S.v * 3.6)} km/h</b></div><div><small>Wheel</small><b>${fmt(S.vw * 3.6)} km/h</b></div><div><small>Slip</small><b>${fmt(S.slip * 100)} %</b></div>
      <div><small>Cylinder</small><b>${fmt(S.p, 2)} bar</b></div><div><small>Clamp force</small><b>${fmt(Math.min(1.3, S.f) * 100)} %</b></div><div><small>Pad gap</small><b>${fmt(S.clr - Math.min(S.clr, S.xp), 1)} mm</b></div>
      <div><small>Disc</small><b>${fmt(S.T)} deg C</b></div><div><small>Peak</small><b>${fmt(S.peakT)} deg C</b></div><div><small>Braking distance</small><b>${S.d0 == null ? '0' : fmt(S.dist - S.d0)} m</b></div>
      ${S.dist0 ? `<div><small>Healthy brake, same speed</small><b>${fmt(S.dist0)} m</b></div>` : ''}`;
  }

  /* ───────────────────────── interface ───────────────────────── */
  function open(ctx) {
    A = ctx; const ctl = ctx.ctl, info = ctx.info; ctx.lab.type = 'brake';
    A.$('m2d').style.display = 'block'; A.$('m2d').style.pointerEvents = 'none';
    A.$('mt').textContent = 'Braking lab';
    ctl.innerHTML = `<select id="blSel" aria-label="Scenario">${SC.map(x => `<option value="${x.id}">${x.n}</option>`).join('')}</select><button id="blRun">Replay</button><button id="blApply">Apply brake</button><button id="blRel">Release</button>
      Speed <select id="blTs"><option value="1">1x</option><option value="4">4x</option><option value="20">20x</option></select><label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" id="blWsp" checked> Wheel slide protection</label><label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" id="blLbl" checked> Labels</label><button id="blKey" title="Release the parking spring by hand">Manual release</button>`;
    ui = { sel: A.$('blSel'), lbl: A.$('blLbl'), info };
    if (!O || !root || root.parent !== ctx.lab.scene) { if (root && root.parent) root.parent.remove(root); build(); }
    S = null; reset(SC[0].id); S.ts = 1;
    ui.sel.onchange = () => { reset(ui.sel.value); S.ts = +A.$('blTs').value; };
    A.$('blRun').onclick = () => { const w = S.wsp, ts = S.ts; reset(S.id); S.wsp = w; S.ts = ts; };
    A.$('blApply').onclick = () => { command('apply', 1); S.script = []; };
    A.$('blRel').onclick = () => { command('release'); S.script = []; };
    A.$('blTs').onchange = e => S.ts = +e.target.value; A.$('blWsp').onchange = e => S.wsp = e.target.checked;
    A.$('blKey').onclick = () => { S.parkManual = true; S.drag = 0; };
    Object.assign(ctx.lab.cam, { tYaw: -.38, tPitch: .1, tDist: 3.3 }); ctx.lab.cam.tTgt.set(.6, .12, .12);
    root.visible = true;
  }
  function frame(dt, w, h) {
    if (!S || !O) return; update(Math.min(dt, .1)); hud(w, h);
    if (S.t - (S.lastTele || 0) > .2 || S.t < .3) { S.lastTele = S.t; telemetry(); }
  }
  function close() { if (A) { const m = A.$('m2d'); m.style.pointerEvents = ''; m.style.display = 'none'; } if (root) root.visible = false; }
  return { sim: sec => { for (let t = 0; t < sec; t += .004) physics(.004); return S; }, open, frame, close, hist: () => hist, scenarios: SC, state: () => S, set: id => { reset(id); }, ts: v => { if (S) S.ts = v; }, cmd: command };
})();
