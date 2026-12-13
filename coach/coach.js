/* Vande Bharat motor coach — 3D anatomy viewer.
   Geometry notes: x = along the coach, y = up (rail head = 0), z = across. Dimensions come from the ICF GA drawings
   in the IRIMEE/SSB presentations: body 23,100 mm, 24,000 mm over gangway shrouds, width 3,240 mm, bogie centres 14,900 mm,
   wheelbase 2,700 mm (assumed from the bogie slide proportions), floor 1,320 mm, broad gauge 1,676 mm. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const V3 = THREE.Vector3;
const C = h => new THREE.Color(h).convertSRGBToLinear();
const TAU = Math.PI * 2;

/* ───────────────────────── state ───────────────────────── */
const state = {
  explode: 0.8, target: 0.8, mode: 'classic', variant: 'cc', labels: true, sim: true, edges: false, dark: false,
  vis: { 1: true, 2: true, 3: true, 4: true, 5: true }, iso: null, sel: 'ltc', hov: null, t: 0, ga: false
};
const mkCam = (yaw, pitch, dist, tx, ty, tz) => ({ yaw, pitch, dist, tgt: new V3(tx, ty, tz), tYaw: yaw, tPitch: pitch, tDist: dist, tTgt: new V3(tx, ty, tz) });
const cam = mkCam(-0.62, 0.28, 50, -2.2, 2.2, 0);

/* ───────────────────────── materials ───────────────────────── */
const matCache = {};
function std(color, metal = 0.3, rough = 0.5, extra = {}) {
  const k = color + '|' + metal + '|' + rough + '|' + JSON.stringify(extra);
  if (!matCache[k]) matCache[k] = new THREE.MeshStandardMaterial(Object.assign({ color: C(color), metalness: metal, roughness: rough }, extra));
  return matCache[k];
}
const M = {
  white: new THREE.MeshPhysicalMaterial({ color: C(0xF3F5F7), metalness: 0.12, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.25 }),
  roof: new THREE.MeshPhysicalMaterial({ color: C(0xC4CBD3), metalness: 0.3, roughness: 0.4, clearcoat: 0.4 }),
  blue: new THREE.MeshPhysicalMaterial({ color: C(0x0B3A8F), metalness: 0.2, roughness: 0.3, clearcoat: 0.8 }),
  glass: new THREE.MeshPhysicalMaterial({ color: C(0x0A1322), metalness: 0.1, roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.62, envMapIntensity: 1.4 }),
  glassClear: new THREE.MeshPhysicalMaterial({ color: C(0xBFD8E8), metalness: 0, roughness: 0.05, transparent: true, opacity: 0.28, envMapIntensity: 1.2 }),
  steel: std(0xB9C0C8, 0.85, 0.35),
  dark: std(0x2A3039, 0.6, 0.5),
  rubber: std(0x1B1D21, 0.0, 0.9),
  led: new THREE.MeshBasicMaterial({ color: C(0xFFF6DC) })
};
const PAINT_MODES = {
  classic: { white: 0xF3F5F7, blue: 0x0B3A8F, roof: 0xC4CBD3 },
  saffron: { white: 0xE9E5DE, blue: 0xE8742A, roof: 0x9AA3AD }
};

function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

/* ───────────────────────── geometry helpers ───────────────────────── */
function rrectShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function rbox(sx, sy, sz, r, bev = 0.015) {            // rounded-corner box, sx along x, sy up, sz along z
  const g = new THREE.ExtrudeGeometry(rrectShape(sx, sz, Math.min(r, sx / 2.2, sz / 2.2)), { depth: Math.max(0.001, sy - 2 * bev), bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); g.center(); return g;
}
function exX(shape, x0, d, opt) {                      // extrude a (z,y) shape along +x
  const g = new THREE.ExtrudeGeometry(shape, Object.assign({ depth: d, bevelEnabled: false, curveSegments: 10 }, opt));
  g.rotateY(-Math.PI / 2); g.translate(x0 + d, 0, 0); return g;
}
const HW = y => y <= 1.0 ? 1.5 : y < 1.25 ? 1.5 + (y - 1.0) * 0.48 : y <= 3.15 ? 1.62 : 1.62 - 0.22 * Math.pow((y - 3.15) / 0.45, 2);
function sidePts(y0, y1, t) {
  const ys = [y0, 1.0, 1.25, 3.15, 3.25, 3.35, 3.45, 3.55, 3.6, y1].filter(y => y >= y0 - 1e-6 && y <= y1 + 1e-6);
  const u = [...new Set(ys.map(v => +v.toFixed(4)))].sort((a, b) => a - b);
  const pts = [];
  u.forEach(y => pts.push(new THREE.Vector2(HW(y) - t, y)));
  for (let i = u.length - 1; i >= 0; i--) pts.push(new THREE.Vector2(-(HW(u[i]) - t), u[i]));
  return pts;
}
function tubeShape(y0, y1, t = 0.05) {
  const s = new THREE.Shape(sidePts(y0, y1, 0));
  s.holes.push(new THREE.Path(sidePts(y0 + t, y1 - t, t)));
  return s;
}
function roofShape() {
  const top = (hw, base, h) => { const p = []; for (let i = 0; i <= 28; i++) { const z = -hw + (2 * hw * i) / 28; p.push(new THREE.Vector2(z, base + h * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z) / hw, 2.4)), 0.8))); } return p; };
  const o = top(1.4, 3.6, 0.46);
  const sh = new THREE.Shape(); sh.moveTo(-1.4, 3.6); sh.lineTo(1.4, 3.6); for (let i = o.length - 1; i >= 0; i--) sh.lineTo(o[i].x, o[i].y);
  const hole = new THREE.Path(); const ip = top(1.34, 3.65, 0.38); hole.moveTo(-1.34, 3.65); hole.lineTo(1.34, 3.65); for (let i = ip.length - 1; i >= 0; i--) hole.lineTo(ip[i].x, ip[i].y);
  sh.holes.push(hole); return sh;
}

/* ───────────────────────── scene registry ───────────────────────── */
let renderer, scene, camera, key, trackGroup;
const parts = [];            // {g, vec, layer, id, center}
const picks = [];            // meshes that carry userData.comp
const spinners = [];         // {obj, k}
const fans = [];
const seatSets = { cc: [], ec: [] };

function addMesh(g, geo, mat, x = 0, y = 0, z = 0, rot, o = {}) {
  const m = o.instances ? new THREE.InstancedMesh(geo, mat, o.instances) : new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = o.noShadow ? false : true; m.receiveShadow = true;
  m.userData.comp = g.userData.id; m.userData.m0 = mat;
  g.add(m); if (!o.noPick) picks.push(m);
  return m;
}
function newPart(id, vec, parent, registry) {
  const g = new THREE.Group(); g.userData.id = id;
  (parent || scene).add(g);
  (registry || parts).push({ g, vec: new V3(vec[0], vec[1], vec[2]), layer: COMP_MAP[id].layer, id });
  return g;
}

/* ───────────────────────── environment ───────────────────────── */
function makeEnv(r) {
  const t = tex(512, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5E86C8'); g.addColorStop(.38, '#BFD3EC'); g.addColorStop(.5, '#F4F2EC'); g.addColorStop(.58, '#8B8F95'); g.addColorStop(1, '#3E4349');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const s = c.createRadialGradient(w * .62, h * .2, 2, w * .62, h * .2, 60); s.addColorStop(0, 'rgba(255,255,255,1)'); s.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = s; c.fillRect(0, 0, w, h);
  });
  t.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(r); const rt = pm.fromEquirectangular(t); pm.dispose(); t.dispose();
  return rt.texture;
}
function addLights(sc, shadows) {
  sc.add(new THREE.HemisphereLight(0xffffff, 0x4a5568, 0.35));
  const k = new THREE.DirectionalLight(0xffffff, 1.5); k.position.set(14, 26, 18);
  if (shadows) {
    k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.03;
    const c = k.shadow.camera; c.left = -20; c.right = 20; c.top = 16; c.bottom = -16; c.near = 5; c.far = 90;
  }
  sc.add(k);
  const f = new THREE.DirectionalLight(0x9db8e6, 0.45); f.position.set(-18, 8, -14); sc.add(f);
  return k;
}

/* ───────────────────────── bogie (shared by main scene and the lab) ───────────────────────── */
class Helix extends THREE.Curve {
  constructor(r, h, n) { super(); this.r = r; this.h = h; this.n = n; }
  getPoint(t, o = new V3()) { const a = t * TAU * this.n; return o.set(Math.cos(a) * this.r, (t - 0.5) * this.h, Math.sin(a) * this.r); }
}
function wheelGeo(sign) {
  let P = [[.092, -.0675], [.19, -.0675], [.19, -.0225], [.39, -.0225], [.39, -.0675], [.505, -.0675], [.505, -.0525], [.476, -.035], [.470, .0675], [.39, .0675], [.39, .0225], [.19, .0225], [.19, .0675], [.092, .0675], [.092, -.0675]];
  P = P.map(p => new THREE.Vector2(p[0], p[1] * sign)); if (sign < 0) P.reverse();
  const g = new THREE.LatheGeometry(P, 64); g.rotateX(Math.PI / 2); return g;
}
const discGeo = (() => { const g = new THREE.LatheGeometry([[.21, -.0175], [.375, -.0175], [.375, .0175], [.21, .0175], [.21, -.0175]].map(p => new THREE.Vector2(p[0], p[1])), 56); g.rotateX(Math.PI / 2); return g; })();
const airSpringGeo = new THREE.LatheGeometry([[.001, 0], [.25, 0], [.29, .04], [.30, .10], [.27, .17], [.22, .20], [.001, .20]].map(p => new THREE.Vector2(p[0], p[1])), 32);
const helixGeo = new THREE.TubeGeometry(new Helix(0.07, 0.22, 5.5), 90, 0.014, 6, false);
function frameSideGeo() {
  const s = new THREE.Shape();
  [[-1.75, .98], [-1.0, .98], [-.7, .80], [.7, .80], [1.0, .98], [1.75, .98], [1.75, .82], [1.05, .82], [.78, .62], [-.78, .62], [-1.05, .82], [-1.75, .82]].forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]));
  const g = new THREE.ExtrudeGeometry(s, { depth: .17, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2 }); g.translate(0, 0, -.085); return g;
}

function buildBogie(root, o) {
  o = o || {}; const cad = !!o.cad;
  const comps = [], spin = [];
  const P = cad
    ? { frame: 0x22D3EE, link: 0x6366F1, motor: 0x60A5FA, gear: 0x3B82F6, wheel: 0x4ADE80, axle: 0xC026D3, disc: 0xF59E0B, cal: 0xD9F99D, abox: 0x06B6D4, air: 0xF87171, spring: 0xFACC15, damp: 0xFB7185 }
    : { frame: 0x2F3A46, link: 0x3B4553, motor: 0x2B6A68, gear: 0x8D96A0, wheel: 0x7A838E, axle: 0x9AA3AD, disc: 0x6B5B52, cal: 0x4C5560, abox: 0x20252B, air: 0xB23A3A, spring: 0xB8A24A, damp: 0x3A6EA5 };
  const mat = (c, m, r) => cad ? std(c, 0.1, 0.55) : std(c, m, r);
  const comp = (id, vec) => { const g = new THREE.Group(); g.userData.id = id; root.add(g); comps.push({ id, g, vec }); return g; };
  const put = (g, geo, m, x, y, z, rot, extra) => addMesh(g, geo, m, x, y, z, rot, Object.assign({ noPick: !!o.noPick }, extra));
  const ds = (c, m, r) => { const k = mat(c, m, r); return k; };
  const wheelMat = new THREE.MeshStandardMaterial({ color: C(P.wheel), metalness: cad ? 0.1 : 0.85, roughness: cad ? 0.5 : 0.38, side: THREE.DoubleSide });
  const discMat = new THREE.MeshStandardMaterial({ color: C(P.disc), metalness: 0.7, roughness: 0.5, side: THREE.DoubleSide });
  const AX = [-1.35, 1.35], Y = 0.476;

  // 5.1 frame: two side frames, two transoms, two air-spring outriggers
  let g = comp('bogie_frame', [0, 0.5, 0]);
  const sideGeo = frameSideGeo();
  [-1, 1].forEach(s => {
    put(g, sideGeo, mat(P.frame, .5, .55), 0, 0, s * .62);
    put(g, new THREE.BoxGeometry(.56, .14, .5), mat(P.frame, .5, .55), 0, .69, s * .86);
  });
  [-.3, .3].forEach(x => put(g, new THREE.BoxGeometry(.2, .18, 1.1), mat(P.frame, .5, .55), x, .71, 0));
  // 5.2 centre pivot and traction link
  g = comp('traction_link', [0, 1.0, 0]);
  put(g, rbox(.36, .2, .5, .03), mat(P.link, .5, .5), 0, .76, 0);
  put(g, new THREE.CylinderGeometry(.1, .1, .3, 20), mat(P.link, .6, .4), 0, .86, 0);
  [-.17, .17].forEach(z => put(g, new THREE.BoxGeometry(.9, .06, .06), mat(P.link, .5, .5), 0, .70, z));
  // 5.10 air springs
  g = comp('airspring', [0, 0.85, 0]);
  [-1, 1].forEach(s => {
    put(g, airSpringGeo, mat(P.air, .05, .75), 0, .76, s * .90);
    put(g, new THREE.CylinderGeometry(.24, .24, .02, 24), mat(0x9AA3AD, .8, .4), 0, .97, s * .90);
  });
  // 5.11 dampers (yaw)
  g = comp('damper', [0.25, 0.45, 0]);
  [-1, 1].forEach(s => [-1, 1].forEach(sx => {
    put(g, new THREE.CylinderGeometry(.04, .04, .72, 14), mat(P.damp, .5, .45), sx * .86, .66, s * 1.0, [0, 0, Math.PI / 2]);
    put(g, new THREE.CylinderGeometry(.055, .055, .30, 14), mat(0x20252B, .5, .5), sx * .62, .66, s * 1.0, [0, 0, Math.PI / 2]);
  }));
  // 5.5 wheelsets (spin)
  g = comp('wheelset', [0, -0.55, 0]);
  AX.forEach(ax => {
    const pv = new THREE.Object3D(); pv.userData.id = 'wheelset'; pv.position.set(ax, Y, 0); g.add(pv);
    put(pv, new THREE.CylinderGeometry(.0895, .0895, 1.9, 24), mat(P.axle, .85, .35), 0, 0, 0, [Math.PI / 2, 0, 0]);
    [-1, 1].forEach(s => { const w = put(pv, wheelGeo(s > 0 ? 1 : -1), wheelMat, 0, 0, s * .838); });
    spin.push({ obj: pv });
  });
  // 5.6 discs (spin)
  g = comp('disc', [0, -0.3, 0]);
  AX.forEach(ax => [-1, 1].forEach(s => {
    const pv = new THREE.Object3D(); pv.userData.id = 'disc'; pv.position.set(ax, Y, s * .75); g.add(pv);
    put(pv, discGeo, discMat, 0, 0, 0); spin.push({ obj: pv });
  }));
  // 5.7 calipers
  g = comp('caliper', [0, -0.1, 0]);
  AX.forEach(ax => { const d = Math.sign(ax); [-1, 1].forEach(s => {
    put(g, new THREE.BoxGeometry(.17, .21, .10), mat(P.cal, .6, .5), ax + d * .36, Y, s * .75);
    put(g, new THREE.CylinderGeometry(.045, .045, .12, 14), mat(P.cal === 0x4C5560 ? 0xC9A227 : P.cal, .7, .4), ax + d * .36, Y + .13, s * .75);
  }); });
  // 5.8 axle boxes + WSP sensor
  g = comp('axlebox', [0, -0.75, 0]);
  AX.forEach(ax => [-1, 1].forEach(s => {
    put(g, rbox(.30, .20, .22, .03), mat(P.abox, .6, .5), ax, Y, s * .62);
    put(g, new THREE.CylinderGeometry(.018, .018, .12, 8), mat(0xC9A227, .5, .5), ax + .1, Y + .13, s * .62);
  }));
  // 5.9 primary coil springs
  g = comp('primary', [0, -0.2, 0]);
  AX.forEach(ax => [-1, 1].forEach(s => [-.14, .14].forEach(dx => put(g, helixGeo, mat(P.spring, .6, .4), ax + dx, .69, s * .62))));
  // 5.3 motors + 5.4 gear drives (point-symmetric diagonal layout)
  const gm = comp('motor', [0, 0.3, 0]), gg = comp('gearbox', [0, 0.1, 0]);
  AX.forEach(ax => {
    const d = Math.sign(ax), mx = ax - d * .5, mz = d * .2, gz = -d * .42;
    put(gm, new THREE.CylinderGeometry(.27, .27, .62, 28), mat(P.motor, .45, .55), mx, Y, mz, [Math.PI / 2, 0, 0]);
    for (let i = -2; i <= 2; i++) put(gm, new THREE.CylinderGeometry(.285, .285, .018, 28), mat(P.motor, .45, .55), mx, Y, mz + i * .11, [Math.PI / 2, 0, 0]);
    put(gm, new THREE.BoxGeometry(.17, .12, .22), mat(0x30363D, .4, .6), mx, Y + .3, mz);
    put(gm, rbox(.2, .16, .2, .03), M.rubber, mx, Y + .42, mz);
    put(gg, new THREE.CylinderGeometry(.26, .26, .22, 36), mat(P.gear, .7, .42), ax, Y, gz, [Math.PI / 2, 0, 0]);
    put(gg, new THREE.CylinderGeometry(.16, .16, .22, 28), mat(P.gear, .7, .42), mx, Y, gz, [Math.PI / 2, 0, 0]);
    put(gg, rbox(.55, .26, .22, .06), mat(P.gear, .7, .42), (mx + ax) / 2, Y, gz);
    put(gg, new THREE.CylinderGeometry(.09, .09, .22, 18), mat(0x5D6670, .8, .4), mx, Y, (mz - .31 + gz + .11) / 2, [Math.PI / 2, 0, 0]);
    put(gg, new THREE.BoxGeometry(.05, .5, .05), mat(0x4C5560, .6, .5), ax - d * .12, Y + .35, gz); // reaction rod
  });
  return { comps, spin };
}

/* ───────────────────────── main coach ───────────────────────── */
let ledTex;
function buildCoach() {
  const E = {   // explode vectors (full explode = 1.0)
    roof: [0, 5.0, 0], rmpu: [0, 6.2, 0], shell: 3.4
  };
  let g;

  /* ── L1 roof ── */
  g = newPart('roof_skin', [0, 5.0, 0]); g.userData.id = 'roof_skin';
  addMesh(g, exX(roofShape(), -11.55, 23.1), M.roof, 0, 0, 0);
  g = newPart('roof_frame', [0, 4.2, 0]);
  for (let x = -10.8; x <= 10.81; x += 1.8) addMesh(g, new THREE.BoxGeometry(.08, .10, 2.7), std(0x7C8793, .7, .5), x, 3.58, 0);
  g = newPart('rmpu', [0, 6.4, 0]);
  addMesh(g, rbox(2.6, .26, 1.9, .12, .03), std(0xC9CED4, .5, .45), 10.1, 4.17, 0);
  addMesh(g, rbox(2.62, .08, 1.94, .1, .02), std(0x8D959E, .5, .5), 10.1, 4.33, 0);
  [-.45, .45].forEach(z => { const f = addMesh(g, new THREE.CylinderGeometry(.3, .3, .02, 28), std(0x3B4047, .6, .5), 10.1, 4.375, z); fans.push(f); for (let b = 0; b < 4; b++) addMesh(g, new THREE.BoxGeometry(.54, .012, .07), std(0x2A2E33, .4, .6), 10.1, 4.385, z, [0, b * Math.PI / 4, 0]); });
  for (let i = 0; i < 9; i++) addMesh(g, new THREE.BoxGeometry(.02, .12, 1.8), std(0x6E7680, .6, .5), 8.95 + i * .06, 4.1, 0);
  g = newPart('roof_inlet', [0, 5.9, 0]);
  addMesh(g, rbox(2.6, .2, 1.5, .1, .02), std(0xBCC3CA, .5, .5), -10.1, 4.12, 0);
  for (let i = 0; i < 12; i++) addMesh(g, new THREE.BoxGeometry(.02, .1, 1.3), std(0x4B535B, .5, .5), -11.2 + i * .18, 4.2, 0);
  addMesh(g, new THREE.SphereGeometry(.09, 12, 8), new THREE.MeshBasicMaterial({ color: C(0xFF3B30) }), -8.6, 4.12, .5);
  g = newPart('roof_cable', [0, 5.5, 0]);
  addMesh(g, new THREE.CylinderGeometry(.04, .04, 5.5, 10), M.rubber, -5.2, 4.12, .75, [0, 0, Math.PI / 2]);
  addMesh(g, new THREE.CylinderGeometry(.04, .04, 5.5, 10), M.rubber, 5.2, 4.12, .75, [0, 0, Math.PI / 2]);

  /* ── L2 shell ── */
  g = newPart('shell', [0, 3.4, 0]);
  addMesh(g, exX(tubeShape(1.0, 3.6), -11.55, 3.48), M.white, 0, 0, 0);
  addMesh(g, exX(tubeShape(1.0, 3.6), 8.07, 3.48), M.white, 0, 0, 0);
  for (let i = 0; i < 9; i++) addMesh(g, exX(tubeShape(1.0, 3.6), -7.84 + i * 1.96 - .23, .46), M.white, 0, 0, 0);
  for (let i = 0; i < 8; i++) {
    const x0 = -7.84 + i * 1.96 + .23;
    addMesh(g, exX(tubeShape(1.0, 2.05), x0, 1.5), M.white, 0, 0, 0);
    addMesh(g, exX(tubeShape(2.95, 3.6), x0, 1.5), M.white, 0, 0, 0);
  }
  [-1, 1].forEach(s => {
    addMesh(g, new THREE.BoxGeometry(23.1, .07, .008), M.blue, 0, 1.5, s * 1.6245);
    addMesh(g, new THREE.BoxGeometry(23.1, .26, .008), M.blue, 0, 1.2, s * 1.6);
    addMesh(g, new THREE.BoxGeometry(23.1, .09, .008), M.blue, 0, 3.02, s * 1.6245);
    [-9.85, 9.85].forEach(x => addMesh(g, new THREE.BoxGeometry(1.5, 2.3, .008), M.blue, x, 2.38, s * 1.6245));
  });
  g = newPart('windows', [0, 3.4, 0.9]); const gW = g; g = newPart('windows', [0, 3.4, -0.9]); const gW2 = g;
  [[gW, 1], [gW2, -1]].forEach(([gr, s]) => {
    for (let i = 0; i < 8; i++) addMesh(gr, new THREE.BoxGeometry(1.5, .9, .03), M.glass, -6.86 + i * 1.96, 2.5, s * 1.615, null, { noShadow: true });
    for (let i = 0; i < 8; i++) addMesh(gr, new THREE.BoxGeometry(1.52, .02, .035), std(0x9AA3AD, .8, .3), -6.86 + i * 1.96, 2.96, s * 1.615);
  });
  const dA = newPart('doors', [0, 3.4, 1.4]), dB = newPart('doors', [0, 3.4, -1.4]);
  [[dA, 1], [dB, -1]].forEach(([gr, s]) => [-9.85, 9.85].forEach(x => {
    addMesh(gr, new THREE.BoxGeometry(1.06, 2.04, .04), std(0x1C2530, .6, .5), x, 2.34, s * 1.6);
    addMesh(gr, new THREE.BoxGeometry(1.0, 1.98, .05), M.blue, x, 2.34, s * 1.625);
    addMesh(gr, new THREE.BoxGeometry(.5, .8, .055), M.glass, x, 2.7, s * 1.63, null, { noShadow: true });
    addMesh(gr, new THREE.BoxGeometry(.04, .24, .06), M.steel, x + .38, 2.2, s * 1.635);
    addMesh(gr, new THREE.BoxGeometry(.86, .05, .26), std(0x6C757F, .7, .45), x, 1.3, s * 1.72);
  }));
  const tA = newPart('tm_duct', [0, 3.4, .5]), tB = newPart('tm_duct', [0, 3.4, -.5]);
  [[tA, 1], [tB, -1]].forEach(([gr, s]) => [-7.45, 7.45].forEach(x => {
    addMesh(gr, new THREE.BoxGeometry(.6, .26, .03), std(0x20373A, .5, .5), x, 3.2, s * 1.635);
    for (let i = 0; i < 5; i++) addMesh(gr, new THREE.BoxGeometry(.58, .015, .045), std(0x6E7B80, .6, .45), x, 3.1 + i * .05, s * 1.64);
    addMesh(gr, new THREE.BoxGeometry(.5, 1.9, .07), std(0x5E8F8B, .5, .5), x, 2.1, s * 1.5);
  }));
  [-1, 1].forEach(e => {
    g = newPart('end_wall', [e * 0.9, 3.0, 0]);
    addMesh(g, new THREE.BoxGeometry(.22, .30, 3.0), std(0x59626C, .6, .5), e * 11.45, 1.15, 0);
    addMesh(g, new THREE.BoxGeometry(.06, 2.3, .8), std(0x39414A, .6, .5), e * 11.5, 2.55, 0);
    g = newPart('gangway', [e * 1.6, 3.2, 0]);
    for (let i = 0; i < 7; i++) {
      const sc = 1 - i * .012;
      const sh = rrectShape(3.0 * sc, 2.55 * sc, .32); sh.holes.push(new THREE.Path(rrectShape(2.8 * sc, 2.35 * sc, .28).getPoints(12)));
      addMesh(g, exX(sh, e > 0 ? 11.55 + i * .06 : -11.55 - i * .06 - .05, .05), std(i % 2 ? 0x3A3F46 : 0x4A5058, .2, .8), 0, 2.63, 0);
    }
    g = newPart('coupler', [e * 1.7, 2.6, 0]);
    addMesh(g, new THREE.CylinderGeometry(.085, .085, 1.0, 20), std(0x6E7680, .8, .35), e * 11.5, .94, 0, [0, 0, Math.PI / 2]);
    addMesh(g, new THREE.BoxGeometry(.34, .3, .38), std(0x3B4048, .7, .4), e * 12.02, .94, 0);
    addMesh(g, new THREE.BoxGeometry(.8, .28, .5), std(0x4B535B, .7, .45), e * 10.95, .94, 0);
    addMesh(g, new THREE.CylinderGeometry(.13, .13, .12, 20), std(0x20252B, .6, .5), e * 11.7, .94, 0, [0, 0, Math.PI / 2]);
  });
  ledTex = tex(512, 64, (c, w, h) => { c.fillStyle = '#05080C'; c.fillRect(0, 0, w, h); c.fillStyle = '#FFB000'; c.font = '700 34px Arial'; c.textBaseline = 'middle'; c.fillText('22436  NEW DELHI', 18, h / 2 + 2); });
  const lA = newPart('led_board', [0, 3.6, .6]), lB = newPart('led_board', [0, 3.6, -.6]);
  [[lA, 1], [lB, -1]].forEach(([gr, s]) => {
    const m = addMesh(gr, new THREE.PlaneGeometry(1.4, .175), new THREE.MeshBasicMaterial({ map: ledTex }), -4.2 * 1, 3.33, s * 1.632, [0, s > 0 ? 0 : Math.PI, 0], { noShadow: true });
    m.position.x = s > 0 ? -4.2 : 4.2;
    addMesh(gr, new THREE.BoxGeometry(1.46, .22, .02), std(0x9AA3AD, .8, .3), m.position.x, 3.33, s * 1.625);
  });

  /* ── L3 interior ── */
  g = newPart('floor', [0, -0.45, 0]);
  addMesh(g, new THREE.BoxGeometry(22.8, .06, 3.1), std(0x9AA1A9, .2, .8), 0, 1.30, 0);
  addMesh(g, new THREE.BoxGeometry(17.0, .008, .62), std(0x2B2F36, 0, 1), 0, 1.337, -.1, null, { noShadow: true });

  const seatCC = newPart('seats', [0, 0, 0]), seatEC = newPart('seats', [0, 0, 0]);
  const mkSeats = (gr, list, geoC, geoB, geoH, cc, cb, ch, set) => {
    const n = list.length;
    const ic = addMesh(gr, geoC, std(cc, .05, .85), 0, 0, 0, null, { instances: n });
    const ib = addMesh(gr, geoB, std(cb, .05, .85), 0, 0, 0, null, { instances: n });
    const ih = addMesh(gr, geoH, std(ch, .05, .8), 0, 0, 0, null, { instances: n });
    const ip = addMesh(gr, new THREE.BoxGeometry(.1, .34, .1), std(0x5B636C, .7, .5), 0, 0, 0, null, { instances: n });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(1, 1, 1);
    list.forEach((p, i) => {
      ic.setMatrixAt(i, m.compose(new V3(p[0], 1.80, p[1]), q.identity(), sc));
      ib.setMatrixAt(i, m.compose(new V3(p[0] - .22, 2.14, p[1]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, .12)), sc));
      ih.setMatrixAt(i, m.compose(new V3(p[0] - .27, 2.52, p[1]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, .12)), sc));
      ip.setMatrixAt(i, m.compose(new V3(p[0] - .05, 1.57, p[1]), q.identity(), sc));
    });
    [ic, ib, ih, ip].forEach(x => { x.instanceMatrix.needsUpdate = true; });
  };
  const ccList = []; for (let i = 0; i < 15; i++) { const x = -7.4 + i * 1.06;[.34, .79, 1.24, -.62, -1.07].forEach(z => ccList.push([x, z])); }
  [.4, .85, 1.3].forEach(z => ccList.push([8.55, z]));                       // 3 tip-up seats at the vestibule: 75 + 3 = 78
  mkSeats(seatCC, ccList, rbox(.5, .12, .44, .05), rbox(.1, .62, .44, .05), rbox(.13, .2, .36, .06), 0xB69A6C, 0xB69A6C, 0xA23A6B);
  const ecList = []; for (let i = 0; i < 13; i++) { const x = -7.1 + i * 1.18;[-1.1, -.55, .55, 1.1].forEach(z => ecList.push([x, z])); }
  mkSeats(seatEC, ecList, rbox(.54, .13, .5, .06), rbox(.11, .66, .5, .06), rbox(.14, .22, .4, .07), 0x6E2A3A, 0x6E2A3A, 0xB9A27A);
  seatEC.visible = false;

  g = newPart('racks', [0, 0.25, 0]);
  [-1, 1].forEach(s => {
    addMesh(g, new THREE.BoxGeometry(16.8, .025, .5), M.glassClear, 0, 2.86, s * 1.17, null, { noShadow: true });
    addMesh(g, new THREE.BoxGeometry(16.8, .07, .03), M.steel, 0, 2.89, s * 0.92);
    addMesh(g, new THREE.BoxGeometry(16.8, .012, .035), M.led, 0, 2.93, s * 1.40, null, { noShadow: true });
    addMesh(g, new THREE.BoxGeometry(16.8, .22, .02), std(0xD7DBE0, .3, .6), 0, 2.98, s * 1.42);
  });
  g = newPart('ceiling', [0, 0.7, 0]);
  addMesh(g, new THREE.BoxGeometry(17.8, .03, 3.0), std(0xECEEF0, .1, .7), 0, 3.40, 0);
  addMesh(g, new THREE.BoxGeometry(17.8, .02, .24), std(0xB8BEC5, .6, .4), 0, 3.385, 0);
  [-.5, .5].forEach(z => addMesh(g, new THREE.BoxGeometry(17.8, .012, .05), M.led, 0, 3.382, z, null, { noShadow: true }));
  addMesh(g, new THREE.BoxGeometry(17.8, .15, .6), std(0xB4BBC2, .7, .4), 0, 3.47, 0);
  g = newPart('safety_roof', [0, 0.7, 0]);
  [-5, 0, 5].forEach(x => [-.85, .85].forEach(z => {
    addMesh(g, new THREE.SphereGeometry(.07, 14, 8, 0, TAU, 0, Math.PI / 2), std(0x15181C, .3, .4), x, 3.37, z, [Math.PI, 0, 0]);
    addMesh(g, new THREE.CylinderGeometry(.05, .05, .02, 14), std(0xFFFFFF, 0, .5), x + 1.3, 3.38, z);
    addMesh(g, new THREE.BoxGeometry(.18, .015, .1), std(0x2B2F36, .3, .6), x + 2.1, 3.38, z);
  }));
  const hexTex = tex(256, 256, (c, w, h) => {
    c.fillStyle = '#E7E9EC'; c.fillRect(0, 0, w, h); c.strokeStyle = '#A9AEB6'; c.fillStyle = '#C7CBD1'; c.lineWidth = 2;
    for (let r = -1; r < 8; r++) for (let q = -1; q < 8; q++) { const cx = q * 44 + (r % 2) * 22, cy = r * 38; c.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; c.lineTo(cx + 21 * Math.cos(a), cy + 21 * Math.sin(a)); } c.closePath(); if ((q + r) % 3 === 0) c.fill(); c.stroke(); }
  }, [1, 1.5]);
  g = newPart('partition', [0, 0.2, 0]);
  [-8.15, 8.15].forEach(x => {
    [-1, 1].forEach(s => addMesh(g, new THREE.BoxGeometry(.06, 2.0, 1.0), new THREE.MeshStandardMaterial({ map: hexTex, roughness: .6 }), x, 2.34, s * 1.05));
    addMesh(g, new THREE.BoxGeometry(.04, 1.9, 1.04), M.glassClear, x, 2.3, 0, null, { noShadow: true });
    addMesh(g, new THREE.BoxGeometry(.06, .08, 1.12), M.steel, x, 1.37, 0);
    addMesh(g, new THREE.BoxGeometry(.06, .08, 1.12), M.steel, x, 3.32, 0);
    addMesh(g, new THREE.BoxGeometry(.05, .05, .05), std(0xFF4B3A, 0, .5), x - Math.sign(x) * .05, 2.6, .58);
  });
  g = newPart('pis', [0, 0.2, 0]);
  [-8.15, 8.15].forEach(x => {
    addMesh(g, new THREE.BoxGeometry(.03, .22, .7), new THREE.MeshBasicMaterial({ color: C(0x0F1C2C) }), x - Math.sign(x) * .05, 3.2, 0);
    addMesh(g, new THREE.PlaneGeometry(.62, .12), new THREE.MeshBasicMaterial({ map: ledTex }), x - Math.sign(x) * .07, 3.2, 0, [0, -Math.sign(x) * Math.PI / 2, 0]);
    [-1, 1].forEach(s => addMesh(g, new THREE.BoxGeometry(.03, .34, .6), new THREE.MeshBasicMaterial({ color: C(0x16263B) }), x - Math.sign(x) * .05, 2.55, s * 1.05));
  });
  g = newPart('pantry', [0, 0.2, 0]);
  addMesh(g, new THREE.BoxGeometry(1.0, 1.9, .95), std(0xC4CAD1, .6, .4), -10.85, 2.3, 1.1);
  addMesh(g, new THREE.BoxGeometry(.9, .04, .85), std(0x8E96A0, .8, .3), -10.85, 2.25, 1.1);
  addMesh(g, new THREE.BoxGeometry(.04, .6, .8), std(0x30363D, .5, .5), -10.35, 2.8, 1.1);
  g = newPart('ecc', [0, 0.2, 0]);
  addMesh(g, new THREE.BoxGeometry(.7, 1.9, .95), std(0x59626C, .5, .55), -10.85, 2.3, -1.1);
  for (let i = 0; i < 6; i++) addMesh(g, new THREE.BoxGeometry(.02, .02, .7), std(0x2B2F36, .4, .6), -10.5, 1.6 + i * .06, -1.1);
  g = newPart('lavatory', [0, 0.2, 0]);
  [-1, 1].forEach(s => {
    addMesh(g, new THREE.BoxGeometry(1.2, 2.0, 1.0), std(0xE6E9EC, .1, .65), 10.5, 2.32, s * 1.05);
    addMesh(g, new THREE.BoxGeometry(.04, 1.75, .8), std(0xB9C4CF, .2, .6), 9.89, 2.3, s * 1.05);
    addMesh(g, new THREE.BoxGeometry(.03, .06, .14), new THREE.MeshBasicMaterial({ color: C(0x2ECC71) }), 9.86, 3.16, s * 1.05);
    addMesh(g, rbox(.5, .4, .38, .12), std(0xF4F5F6, .1, .3), 10.9, 1.6, s * 1.05);
  });

  /* ── L4 underframe + equipment ── */
  g = newPart('underframe', [0, -0.9, 0]);
  [-1, 1].forEach(s => addMesh(g, new THREE.BoxGeometry(22.8, .3, .12), std(0x6A737E, .6, .5), 0, 1.15, s * 1.38));
  addMesh(g, new THREE.BoxGeometry(22.8, .3, .3), std(0x59626C, .6, .5), 0, 1.15, 0);
  for (let x = -10.5; x <= 10.5; x += 1.5) addMesh(g, new THREE.BoxGeometry(.12, .2, 2.7), std(0x6A737E, .6, .5), x, 1.15, 0);
  [-7.45, 7.45].forEach(x => addMesh(g, new THREE.BoxGeometry(.8, .3, 2.8), std(0x474F59, .6, .5), x, 1.12, 0));
  g = newPart('cover_sheet', [0, -1.3, 0]);
  addMesh(g, new THREE.BoxGeometry(22.8, .014, 3.0), std(0x8B939C, .85, .4), 0, .96, 0);
  const eq = (id, vy) => newPart(id, [0, vy, 0]);
  g = eq('ltc', -1.7);
  addMesh(g, rbox(3.2, .55, 1.3, .05), std(0x3E4C5E, .55, .45), -2.6, .675, 0);
  addMesh(g, rbox(3.0, .05, 1.1, .03), std(0x5E6F85, .55, .45), -2.6, .965, 0);
  for (let i = 0; i < 9; i++) addMesh(g, new THREE.BoxGeometry(.05, .45, .04), std(0x2A3440, .6, .5), -3.9 + i * .33, .66, .67);
  addMesh(g, new THREE.BoxGeometry(.5, .2, .02), std(0xE9ECEF, 0, .6), -2.6, .74, -.66);
  g = eq('bcr', -1.7);
  addMesh(g, rbox(.85, .46, .95, .04), std(0x8A5A2B, .6, .5), -.3, .72, 0);
  for (let i = 0; i < 9; i++) addMesh(g, new THREE.BoxGeometry(.76, .015, .97), std(0x20150C, .4, .6), -.3, .53 + i * .045, 0);
  g = eq('ep_panel', -1.7);
  [[-5.35, .7, .8], [5.6, .7, .8], [.9, .5, .7]].forEach(([x, w, d]) => {
    addMesh(g, rbox(w, .45, d, .04), std(0x4B5766, .55, .5), x, .73, 0);
    addMesh(g, new THREE.CylinderGeometry(.05, .05, .1, 12), std(0xD33F33, .4, .5), x, .98, .15);
    addMesh(g, new THREE.CylinderGeometry(.018, .018, d + .5, 8), std(0xAEB6BF, .8, .35), x + .1, .6, 0, [Math.PI / 2, 0, 0]);
  });
  g = eq('reservoir', -1.7);
  [1.7, 2.2].forEach(x => addMesh(g, new THREE.CylinderGeometry(.18, .18, 1.0, 22), std(0x6F7A86, .75, .4), x, .72, 0, [Math.PI / 2, 0, 0]));
  g = eq('water_tank', -1.7);
  addMesh(g, rbox(2.2, .5, 1.05, .1), std(0xAEB6BF, .85, .35), 3.85, .72, 0);
  addMesh(g, new THREE.CylinderGeometry(.05, .05, .1, 10), std(0x20252B, .5, .5), 3.3, .99, .2);
  g = eq('iv_coupler', -1.7);
  [-10.6, 10.6].forEach(x => [-.5, .5].forEach(z => addMesh(g, rbox(.45, .32, .42, .05), std(0x39414A, .5, .55), x, .84, z)));
  const perf = tex(64, 64, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#000'; for (let y = 4; y < h; y += 8) for (let x = 4 + ((y / 8) % 2) * 4; x < w; x += 8) { c.beginPath(); c.arc(x, y, 2.2, 0, TAU); c.fill(); } }, [14, 4]);
  g = newPart('shroud', [0, -1.9, 0]);
  [-5.95, 5.95].forEach(x => addMesh(g, new THREE.BoxGeometry(.02, .55, 2.4), new THREE.MeshStandardMaterial({ color: C(0x3B4048), metalness: .7, roughness: .5, alphaMap: perf, alphaTest: .5, transparent: false, side: THREE.DoubleSide }), x, .68, 0));

  /* ── L5 bogies ── */
  [-7.45, 7.45].forEach(bx => {
    const root = new THREE.Group(); root.position.x = bx; scene.add(root);
    const res = buildBogie(root, {});
    res.comps.forEach(c => parts.push({ g: c.g, vec: new V3(c.vec[0], c.vec[1] - 2.55, c.vec[2]), layer: 5, id: c.id, bogieRoot: root }));
    res.spin.forEach(s => spinners.push(s));
  });

  parts.filter(p => p.id === 'seats')[1].hide = true;
  // cache assembled centres for callouts
  scene.updateMatrixWorld(true);
  parts.forEach(p => { p.center = new THREE.Box3().setFromObject(p.g).getCenter(new V3()); });
}

function buildTrack() {
  trackGroup = new THREE.Group(); scene.add(trackGroup);
  const gravel = tex(256, 256, (c, w, h) => { c.fillStyle = '#8B8C8C'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 90 + Math.random() * 110 | 0; c.fillStyle = `rgb(${v},${v},${v - 4})`; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.4, 0, TAU); c.fill(); } }, [60, 3]);
  const bal = new THREE.Mesh(new THREE.BoxGeometry(120, .5, 4.4), new THREE.MeshStandardMaterial({ map: gravel, roughness: 1 }));
  bal.position.y = -.55; bal.receiveShadow = true; trackGroup.add(bal);
  const rm = std(0x8A9099, .9, .4);
  [-.838, .838].forEach(z => {
    [[.04, .07, -.02], [.1, .02, -.09], [.025, .15, -.1595]].forEach(([h, w, y]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(120, h, w), rm); m.position.set(0, y, z); m.castShadow = true; m.receiveShadow = true; trackGroup.add(m); });
  });
  const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(.26, .2, 2.6), std(0x7C7F83, .1, .9), 200);
  const mm = new THREE.Matrix4(); for (let i = 0; i < 200; i++) { mm.makeTranslation(-60 + i * .6, -.27, 0); sl.setMatrixAt(i, mm); } sl.receiveShadow = true; sl.castShadow = true; trackGroup.add(sl);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(160, 40), new THREE.ShadowMaterial({ opacity: .22 })); sh.rotation.x = -Math.PI / 2; sh.position.y = -.81; sh.receiveShadow = true; trackGroup.add(sh);
}

/* ───────────────────────── materials per mode / selection ───────────────────────── */
const derived = new Map();
function variant(base, kind) {
  const k = base.uuid + kind; if (derived.has(k)) return derived.get(k);
  let m;
  if (kind === 'hi' || kind === 'hv') { m = base.clone(); if (m.emissive) { m.emissive = C(kind === 'hi' ? 0xFF6A00 : 0x2D7BFF); m.emissiveIntensity = kind === 'hi' ? 0.55 : 0.4; } }
  else if (kind === 'xr') { m = base.clone(); m.transparent = true; m.opacity = base.userData.isGlass ? 0.1 : 0.14; m.depthWrite = false; }
  else if (kind === 'bp') { m = new THREE.MeshStandardMaterial({ color: C(state.dark ? 0x17325E : 0xEAF0FA), roughness: .9, metalness: 0, transparent: !!base.transparent, opacity: base.transparent ? .35 : 1, side: base.side }); }
  derived.set(k, m); return m;
}
function matFor(mesh) {
  let m = mesh.userData.m0; const id = mesh.userData.comp, layer = COMP_MAP[id].layer;
  if (state.mode === 'blueprint') m = variant(m, 'bp');
  else if (state.mode === 'xray' && (layer <= 2 || id === 'floor' || id === 'underframe' || id === 'cover_sheet')) m = variant(m, 'xr');
  if (id === state.sel) m = variant(m, 'hi'); else if (id === state.hov) m = variant(m, 'hv');
  return m;
}
let edgesBuilt = false;
function applyMaterials() {
  picks.forEach(m => { m.material = matFor(m); });
  if (state.edges || state.mode === 'blueprint') {
    if (!edgesBuilt) { picks.forEach(m => { if (m.isInstancedMesh || !m.geometry || m.geometry.attributes.position.count > 20000) return; const l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 28), new THREE.LineBasicMaterial({ color: 0x1B2B45, transparent: true, opacity: .45 })); l.userData.edge = true; m.add(l); }); edgesBuilt = true; }
    picks.forEach(m => m.children.forEach(c => { if (c.userData.edge) { c.visible = true; c.material.color.setHex(state.mode === 'blueprint' ? (state.dark ? 0x6FB0FF : 0x103E8F) : 0x1B2B45); c.material.opacity = state.mode === 'blueprint' ? .85 : .4; } }));
  } else picks.forEach(m => m.children.forEach(c => { if (c.userData.edge) c.visible = false; }));
}
function setMode(mode) {
  state.mode = mode;
  const p = PAINT_MODES[mode] || PAINT_MODES.classic;
  M.white.color.copy(C(p.white)); M.blue.color.copy(C(p.blue)); M.roof.color.copy(C(p.roof));
  document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  applyMaterials();
}

/* ───────────────────────── orbit controls ───────────────────────── */
function attachOrbit(canvas, c, onHover, onClick) {
  let drag = false, pan = false, moved = 0, lx = 0, ly = 0;
  canvas.addEventListener('pointerdown', e => { drag = true; pan = e.shiftKey || e.button === 2; moved = 0; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerup', e => { drag = false; if (moved < 4 && onClick) onClick(e); });
  canvas.addEventListener('pointermove', e => {
    if (drag) {
      const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (pan) { const k = c.tDist * 0.0017; c.tTgt.x -= Math.cos(c.yaw) * dx * k; c.tTgt.z += Math.sin(c.yaw) * dx * k; c.tTgt.y += dy * k; }
      else { c.tYaw -= dx * 0.006; c.tPitch = Math.max(-1.4, Math.min(1.5, c.tPitch + dy * 0.006)); }
    } else if (onHover) onHover(e);
  });
  canvas.addEventListener('wheel', e => { e.preventDefault(); c.tDist = Math.max(3, Math.min(70, c.tDist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
}
function stepCam(c, k) {
  c.yaw += (c.tYaw - c.yaw) * k; c.pitch += (c.tPitch - c.pitch) * k; c.dist += (c.tDist - c.dist) * k; c.tgt.lerp(c.tTgt, k);
}
function placeCam(camera, c) {
  camera.position.set(c.tgt.x + c.dist * Math.cos(c.pitch) * Math.sin(c.yaw), c.tgt.y + c.dist * Math.sin(c.pitch), c.tgt.z + c.dist * Math.cos(c.pitch) * Math.cos(c.yaw));
  camera.lookAt(c.tgt);
}

/* ───────────────────────── picking ───────────────────────── */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let pendingHover = null;
function pickAt(e) {
  const r = $('gl').getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(picks.filter(m => { let o = m; while (o) { if (!o.visible) return false; o = o.parent; } return true; }), false);
  for (const h of hit) { const mat = h.object.material; if (mat && mat.transparent && mat.opacity < 0.2) continue; return h.object.userData.comp; }
  return null;
}
function onHover(e) { pendingHover = e; }
function onClick(e) { const id = pickAt(e); if (id) select(id, true); }
function processHover() {
  if (!pendingHover) return; const e = pendingHover; pendingHover = null;
  const id = pickAt(e), tip = $('tip'), r = $('stage').getBoundingClientRect();
  if (id !== state.hov) { state.hov = id; applyMaterials(); }
  if (id) { const c = COMP_MAP[id]; tip.querySelector('.tc').textContent = c.code + ' · ' + c.qty; tip.querySelector('.tn').textContent = c.name; tip.style.opacity = 1; tip.style.left = Math.min(r.width - 300, e.clientX - r.left + 16) + 'px'; tip.style.top = Math.max(8, e.clientY - r.top - 12) + 'px'; $('gl').style.cursor = 'pointer'; }
  else { tip.style.opacity = 0; $('gl').style.cursor = 'grab'; }
}

/* ───────────────────────── side panels ───────────────────────── */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function select(id, scrollTab) {
  state.sel = id; const c = COMP_MAP[id], L = LAYERS[c.layer - 1];
  $('tab-inspect').innerHTML = `
    <div class="hd" style="border-left-color:${L.color}"><span class="tag">${c.code}</span><span class="conf ${c.conf}" title="${CONF[c.conf].title}">${CONF[c.conf].label}</span>
    <div class="ttl">${esc(c.name)}</div><div class="lyl">Layer ${c.layer} · ${L.name} · qty ${esc(c.qty)}</div></div>
    <h4>What it is</h4><p class="t">${esc(c.desc)}</p>
    <h4>How it works</h4><p class="t">${esc(c.how)}</p>
    <h4>Key data</h4><div class="kv">${c.kv.map(k => `<div><b>${esc(k[0])}</b><span>${esc(k[1])}</span></div>`).join('')}</div>
    <h4>Sub-components</h4><ul class="pl">${c.parts.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
    ${c.note ? `<div class="note"><b>Depot field note.</b> ${esc(c.note)}</div>` : ''}`;
  document.querySelectorAll('.pr').forEach(r => r.classList.toggle('sel', r.dataset.id === id));
  if (!state.vis[c.layer]) { state.vis[c.layer] = true; renderLayers(); }
  applyMaterials(); if (scrollTab) tab('inspect');
}
function tab(name) {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === 'tab-' + name));
}
function renderParts(q = '') {
  q = q.toLowerCase(); let h = '';
  LAYERS.forEach(L => {
    const it = COMPONENTS.filter(c => c.layer === L.id && (!q || (c.name + c.code + c.desc + c.parts.join(' ')).toLowerCase().includes(q)));
    if (!it.length) return; h += `<div class="gh" style="color:${L.color}">Layer ${L.id} · ${L.name}</div>`;
    it.forEach(c => h += `<div class="pr${c.id === state.sel ? ' sel' : ''}" data-id="${c.id}"><em>${c.code}</em><span>${esc(c.name)}</span><u>${c.conf}</u></div>`);
  });
  $('partlist').innerHTML = h || '<p class="t">No part matches.</p>';
  document.querySelectorAll('.pr').forEach(r => r.addEventListener('click', () => select(r.dataset.id, true)));
}
const tbl = (head, rows) => `<table class="st"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
function renderStatic() {
  const T = SPEC_TABLES;
  $('tab-specs').innerHTML = `<div class="hd"><span class="tag">IRIMEE · SSB</span><div class="ttl">Train 18 reference data</div><div class="lyl">All values in this tab are copied from the two presentations.</div></div>
    <h4>Trainset</h4>${tbl(['Item', 'Value'], T.train)}
    <h4>Measured fleet figures</h4>${tbl(['Attribute', 'Rake 1', 'Rake 2'], T.fleet)}
    <h4>Emergency and service stopping distance</h4>${tbl(['Speed', 'Service ED+EP', 'Service, auto-brake handle', 'Emergency'], T.ebd)}
    <h4>Equipment by coach type</h4>${tbl(['Coach', 'Equipment'], T.equip)}
    <h4>Coach variants per rake</h4>${tbl(['Type', 'Qty', 'Seats', 'Difference'], T.variants)}
    <h4>Changes required in new rakes</h4><ul class="pl">${T.newRakes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <h4>TCMS communication network</h4><ul class="pl"><li>ECN (Ethernet Consist Network): inside a Basic Unit</li><li>ETB (Ethernet Train Backbone): between Basic Units, in TC1 and MC2</li><li>Train line signal: loop from front DTC to rear DTC and back</li><li>Frequency Generator Unit: if the train line fails, Vmax drops to 100 km/h (rescue drive)</li><li>CAN: if both fail, Vmax drops to 60 km/h</li></ul>`;
  const mx = Math.max(...T.warranty.map(w => w[1]));
  const notes = COMPONENTS.filter(c => c.note);
  $('tab-field').innerHTML = `<div class="hd" style="border-left-color:#B45309"><span class="tag">SSB DEPOT</span><div class="ttl">What went wrong in service, and what was changed</div><div class="lyl">Rake 1 since 17.02.2019, Rake 2 since 05.10.2019; over 15 lakh km; 1 line failure in 15 lakh km attributable to the train.</div></div>
    <h4>Line failures</h4><ul class="pl"><li>2 × surge-arrester insulator flashed over (OHE voltage surge)</li><li>1 × primary spring failure</li><li>1 × air pipes broken by ballast hit</li></ul>
    <h4>Warranty complaints by item</h4>${T.warranty.map(w => `<div class="bar"><span>${w[0]}</span><i style="width:${w[1] / mx * 100}%"></i><b>${w[1]}</b></div>`).join('')}
    <h4>Per-part notes</h4>${notes.map(c => `<div class="note" style="margin-top:6px"><b>${esc(c.name)}.</b> ${esc(c.note)}</div>`).join('')}`;
  $('tab-src').innerHTML = `<div class="hd"><span class="tag">PROVENANCE</span><div class="ttl">Where each fact comes from</div></div>
    <p class="t"><span class="conf S">Source</span> stated in the IRIMEE or SSB slides. <span class="conf D">Drawing</span> read from the GA drawings inside them. <span class="conf G">General</span> from public supplier information or engineering convention; not in either PDF.</p>
    <h4>Documents</h4><ul class="pl">${SOURCES.map(s => `<li><a href="${s.u}" target="_blank" rel="noopener">${esc(s.t)}</a></li>`).join('')}</ul>
    <h4>Limits of this model</h4><ul class="pl"><li>Positions of underframe equipment are read from the GA side view and are approximate.</li><li>The presentations do not give kVA, DC-link voltage, motor kW, bearing type or brake-chopper resistance, so none are shown as facts. Public figures for motor power range from 210 to 252 kW.</li><li>Bogie parts are modelled to be plausible and in proportion; the bogie slide photographs show the real arrangement.</li></ul>`;
}
function renderLayers() {
  $('layers').innerHTML = '';
  LAYERS.forEach(L => {
    const d = document.createElement('div'); d.className = 'ly' + (!state.vis[L.id] ? ' off' : '') + (state.iso === L.id ? ' iso' : '');
    d.innerHTML = `<i style="background:${L.color}"></i><span>${L.id}. ${L.name}</span><button data-iso="1">ISO</button>`;
    d.addEventListener('click', e => {
      if (e.target.dataset.iso) { if (state.iso === L.id) { state.iso = null; LAYERS.forEach(x => state.vis[x.id] = true); } else { state.iso = L.id; LAYERS.forEach(x => state.vis[x.id] = x.id === L.id); } }
      else { state.iso = null; state.vis[L.id] = !state.vis[L.id]; }
      renderLayers();
    });
    $('layers').appendChild(d);
  });
}

/* ───────────────────────── camera presets ───────────────────────── */
function preset(p) {
  const set = (yaw, pitch, dist, x, y, z, e, layers, cut) => {
    Object.assign(cam, { tYaw: yaw, tPitch: pitch, tDist: dist }); cam.tTgt.set(x, y, z); setExplode(e); state.iso = null;
    LAYERS.forEach(L => state.vis[L.id] = layers ? layers.includes(L.id) : true);
    parts.forEach(q => { if (q.id === 'ceiling' || q.id === 'safety_roof') q.hide = !!cut; });
    renderLayers();
  };
  if (p === 'iso') set(-0.62, 0.28, 50, -2.2, 2.2, 0, 0.8);
  if (p === 'assembled') set(-0.62, 0.2, 36, -1.8, 2.0, 0, 0);
  if (p === 'side') set(0, 0.03, 52, -2.2, 2.2, 0, 0.8);
  if (p === 'under') set(-0.5, -0.25, 24, -1.8, 0.3, 0, 0.35);
  if (p === 'bogie') set(-0.7, 0.3, 13, -8.6, -0.4, 0, 0.55);
  if (p === 'interior') { set(-1.0, 0.55, 17, -1.0, 2.0, 0, 0, [3], true); state.iso = 3; renderLayers(); }
}
function setExplode(e) { state.target = e; $('explode').value = Math.round(e * 100); $('exv').textContent = Math.round(e * 100) + '%'; }

/* ───────────────────────── 2D GA drawing ───────────────────────── */
function drawGA() {
  const cv = $('ga'), dpr = Math.min(devicePixelRatio || 1, 2), r = cv.parentElement.getBoundingClientRect();
  const w = Math.floor(r.width), h = Math.floor(r.height); if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cs = getComputedStyle(document.body), ink = state.dark ? '#7DB6FF' : '#0B2F7A', dim = '#B45309', bg = cs.getPropertyValue('--bg').trim();
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.strokeStyle = state.dark ? 'rgba(125,182,255,.07)' : 'rgba(0,63,165,.06)'; for (let x = 0; x < w; x += 24) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  const bw = Math.min(w - 440, 860), x0 = 270 + (w - 300 - bw) / 2, s = bw / 24.0, ox = x0 + .45 * s;
  const rail = h * .42, X = m => ox + (m + 11.55) * s;
  c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 1.6; c.font = '600 12px IBM Plex Mono, monospace';
  c.fillText('GENERAL ARRANGEMENT (schematic) — motor coach, ' + (state.variant === 'cc' ? 'chair car, 78 seats, 3+2' : 'executive, 52 seats, 2+2 revolving'), x0, 30);
  c.beginPath(); c.moveTo(x0 - 20, rail); c.lineTo(x0 + bw + 20, rail); c.stroke();
  const yy = m => rail - m * s;
  c.strokeRect(X(-11.55), yy(3.6), 23.1 * s, (3.6 - 1.0) * s);
  c.beginPath(); c.moveTo(X(-11.55), yy(3.6)); c.quadraticCurveTo(X(0), yy(4.5), X(11.55), yy(3.6)); c.stroke();
  c.strokeRect(X(-11.55 - .45), yy(3.9), .45 * s, 2.5 * s); c.strokeRect(X(11.55), yy(3.9), .45 * s, 2.5 * s);
  c.strokeRect(X(8.8), yy(4.4), 2.6 * s, .26 * s);
  for (let i = 0; i < 8; i++) c.strokeRect(X(-7.61 + i * 1.96), yy(2.95), 1.5 * s, .9 * s);
  [-9.85, 9.85].forEach(x => c.strokeRect(X(x - .5), yy(3.34), 1.01 * s, 2.02 * s));
  [-7.45, 7.45].forEach(bx => { c.strokeRect(X(bx - 1.75), yy(.98), 3.5 * s, .36 * s);[-1.35, 1.35].forEach(a => { c.beginPath(); c.arc(X(bx + a), rail - .476 * s, .476 * s, 0, TAU); c.stroke(); }); });
  const box = (x, wd, lbl, y) => { c.strokeRect(X(x - wd / 2), yy(.95), wd * s, .55 * s); c.save(); c.font = '600 9.5px Inter, sans-serif'; c.textAlign = 'center'; c.fillStyle = dim; c.fillText(lbl, X(x), rail + 30 + (y || 0)); c.restore(); };
  box(-5.35, .7, 'End pneum. panel', 0); box(-2.6, 3.2, 'Line & traction converter', 12); box(-.3, .85, 'Brake chopper res.', 0); box(.9, .5, 'Mid pneum.', 12); box(3.85, 2.2, 'Fresh water 1,100 L', 0); box(5.6, .8, 'End pneum. panel', 12);
  c.strokeStyle = dim; c.fillStyle = dim; c.lineWidth = 1; c.font = '600 10px IBM Plex Mono, monospace'; c.textAlign = 'center';
  const dm = (xa, xb, y, t) => { c.beginPath(); c.moveTo(X(xa), y); c.lineTo(X(xb), y); c.stroke(); c.fillText(t, X((xa + xb) / 2), y - 4); };
  dm(-12, 12, rail + 80, '24,000 mm over gangway shrouds'); dm(-11.55, 11.55, rail + 98, '23,100 mm body'); dm(-7.45, 7.45, rail + 116, '14,900 mm bogie centres');
  c.textAlign = 'left'; c.fillText('4,128 mm', X(12) + 10, (yy(0) + yy(4.1)) / 2);
  c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 1.6;
  const py = h * .74, ph = 3.24 * s * .62, sy = ph / 3.24;
  c.strokeRect(X(-11.55), py, 23.1 * s, ph); c.strokeRect(X(-11.55), py, 3.5 * s, ph); c.strokeRect(X(8.07), py, 3.48 * s, ph);
  c.font = '600 9px IBM Plex Mono, monospace'; c.fillText('PANTRY / ECC', X(-11.4), py + 12); c.fillText('TOILETS', X(9.3), py + 12);
  const rows = state.variant === 'cc' ? 15 : 13, pitch = state.variant === 'cc' ? 1.06 : 1.18, st = state.variant === 'cc' ? -7.4 : -7.1;
  const zs = state.variant === 'cc' ? [.34, .79, 1.24, -.62, -1.07] : [-1.1, -.55, .55, 1.1];
  for (let i = 0; i < rows; i++) zs.forEach(z => c.strokeRect(X(st + i * pitch - .25), py + ph / 2 - z * sy - .22 * sy, .5 * s, .44 * sy));
  c.textAlign = 'left'; c.fillStyle = dim; c.fillText('3,240 mm', X(12) + 10, py + ph / 2);
}

/* ───────────────────────── callout pins ───────────────────────── */
const PINS = [['rmpu', 'Roof-mounted AC unit', 'r'], ['windows', 'Continuous flush windows', 'l'], ['doors', 'Plug doors + sliding step', 'r'], ['gangway', 'Sealed gangway + fairing', 'r'], ['seats', 'Seating', 'l'], ['ceiling', 'Ceiling duct + diffuser', 'l'], ['ltc', 'Line & traction converter', 'l'], ['bcr', 'Brake chopper resistor', 'r'], ['water_tank', 'Fresh-water tank 1,100 L', 'r'], ['motor', 'Frame-suspended motors', 'l'], ['airspring', 'Secondary air springs', 'r'], ['wheelset', 'Wheelsets + discs', 'l'], ['coupler', 'Semi-permanent coupler', 'r']];
const tmp = new V3();
function drawCallouts(w, h) {
  const cv = $('callouts'), dpr = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  if (!state.labels || state.ga) return;
  const L = [], R = [];
  PINS.forEach(([id, label, side]) => {
    const pt = parts.find(p => p.id === id && p.g.visible && state.vis[p.layer]); if (!pt) return;
    tmp.copy(pt.center).addScaledVector(pt.vec, state.explode); if (pt.bogieRoot) { /* center already includes root offset */ }
    tmp.project(camera); if (tmp.z > 1) return;
    const it = { id, label, sx: (tmp.x * .5 + .5) * w, sy: (-tmp.y * .5 + .5) * h };
    (it.sx < w / 2 ? L : R).push(it);
  });
  const lay = a => { a.sort((p, q) => p.sy - q.sy); let cur = 24; a.forEach(it => { it.ly = Math.max(cur, Math.min(h - 70, it.sy)); cur = it.ly + 24; }); };
  lay(L); lay(R); c.font = '600 10.5px Inter, sans-serif';
  const col = (a, left) => a.forEach(it => {
    const act = it.id === state.sel || it.id === state.hov, tw = c.measureText(it.label).width, bx = left ? 258 : w - tw - 30, ex = left ? bx + tw + 14 : bx;
    c.strokeStyle = act ? '#FF6A00' : (state.dark ? 'rgba(150,180,220,.5)' : 'rgba(11,26,46,.4)'); c.lineWidth = act ? 1.6 : .9;
    c.beginPath(); c.moveTo(it.sx, it.sy); c.lineTo(left ? ex + 6 : ex - 6, it.ly); c.lineTo(left ? ex : ex, it.ly); c.stroke();
    c.fillStyle = act ? '#FF6A00' : '#1A5FBF'; c.beginPath(); c.arc(it.sx, it.sy, act ? 3.6 : 2.6, 0, TAU); c.fill();
    c.fillStyle = act ? '#FF6A00' : (state.dark ? 'rgba(16,28,48,.92)' : 'rgba(255,255,255,.92)'); c.strokeStyle = act ? '#FF6A00' : (state.dark ? '#2C456E' : '#C8D4E8');
    c.beginPath(); c.roundRect ? c.roundRect(bx, it.ly - 10, tw + 14, 20, 3) : c.rect(bx, it.ly - 10, tw + 14, 20); c.fill(); c.stroke();
    c.fillStyle = act ? '#fff' : (state.dark ? '#E6EEFB' : '#0B1A2E'); c.fillText(it.label, bx + 7, it.ly + 3.6);
  });
  col(L, true); col(R, false);
}

/* ───────────────────────── modals ───────────────────────── */
const lab = { r: null, scene: null, camera: null, cam: mkCam(-0.7, 0.4, 7.5, 0, 0.7, 0), type: null, list: [], spin: [], explode: 0.4, speed: 130, cad: false, pin: null, bull: null, rotor: null, axle: null, ang: 0, ns: false, mode: 'motor', gearList: [] };
function ensureLab() {
  if (lab.r) return;
  lab.r = new THREE.WebGLRenderer({ canvas: $('mgl'), antialias: true, alpha: true }); lab.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  lab.r.outputEncoding = THREE.sRGBEncoding; lab.r.toneMapping = THREE.ACESFilmicToneMapping;
  lab.scene = new THREE.Scene(); lab.camera = new THREE.PerspectiveCamera(32, 1, .1, 100);
  lab.scene.environment = makeEnv(lab.r); addLights(lab.scene, false);
  attachOrbit($('mgl'), lab.cam);
}
function labClear() { for (let i = lab.scene.children.length - 1; i >= 0; i--) { const o = lab.scene.children[i]; if (o.userData.lab) lab.scene.remove(o); } lab.list = []; lab.spin = []; }
function buildLabBogie() {
  labClear(); const root = new THREE.Group(); root.userData.lab = true; lab.scene.add(root);
  const res = buildBogie(root, { cad: lab.cad, noPick: true }); lab.list = res.comps; lab.spin = res.spin;
}
function createGear(teeth, R, hole, th) {
  const sh = new THREE.Shape(), st = TAU / teeth, rr = R - Math.min(.06, R * .14);
  for (let i = 0; i < teeth; i++) { const a = i * st; const p = [[a, rr], [a + st * .22, rr], [a + st * .34, R], [a + st * .64, R], [a + st * .76, rr]]; p.forEach((q, k) => { const x = Math.cos(q[0]) * q[1], y = Math.sin(q[0]) * q[1]; (i === 0 && k === 0) ? sh.moveTo(x, y) : sh.lineTo(x, y); }); }
  sh.closePath(); const hp = new THREE.Path(); hp.absarc(0, 0, hole, 0, TAU, true); sh.holes.push(hp);
  const g = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false }); g.center(); g.rotateY(Math.PI / 2); return g;
}
function buildLabGear() {
  labClear(); lab.gearList = [];
  const add = (geo, col, x, y, z, ev, rot, op) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: C(col), metalness: .7, roughness: .38, transparent: !!op, opacity: op || 1 })); m.position.set(x, y, z); if (rot) m.rotation.set(...rot); m.userData.lab = true; lab.scene.add(m); lab.gearList.push({ m, base: m.position.clone(), ev: new V3(...ev) }); return m; };
  add(new THREE.CylinderGeometry(.75, .75, 1.35, 32), 0x2B6A68, -1.45, .35, 0, [-1.2, .1, 0], [0, 0, Math.PI / 2], .55);
  lab.rotor = add(new THREE.CylinderGeometry(.5, .5, .95, 28), 0xC77B30, -.55, .35, 0, [-.35, .05, 0], [0, 0, Math.PI / 2]);
  add(new THREE.CylinderGeometry(.2, .2, .3, 20), 0x5D6670, .32, .35, 0, [.18, .05, 0], [0, 0, Math.PI / 2]);
  lab.pin = add(createGear(19, .2, .07, .32), 0xD6A21E, .85, .35, 0, [.45, .05, 0]);
  lab.bull = add(createGear(98, .98, .2, .32), 0x9AA3AD, .85, .35 - 1.108, 0, [.45, -.3, 0]);
  lab.axle = add(new THREE.CylinderGeometry(.18, .18, 2.0, 20), 0xB04BD0, .85, .35 - 1.108, 0, [.45, -.3, 0], [0, 0, Math.PI / 2]);
  add(new THREE.BoxGeometry(.34, 2.3, 2.2), 0x59626C, 1.55, -.3, 0, [1.2, -.1, 0], null, .35);
}
const openModal = type => {
  ensureLab(); lab.type = type; $('modal').classList.add('open');
  const ctl = $('mctl'), info = $('mi');
  $('mgl').style.display = type === 'ns' ? 'none' : 'block'; $('m2d').style.display = type === 'ns' ? 'block' : 'none';
  if (type === 'bogie') {
    $('mt').textContent = 'Motor bogie lab: bolsterless, frame-suspended motors, wheel-mounted discs';
    ctl.innerHTML = `Explode <input type="range" id="lx" min="0" max="100" value="40" style="width:90px"> Speed <input type="range" id="ls" min="0" max="200" value="130" style="width:90px"><b id="lsv">130 km/h</b><button id="lTop">Top-down plan</button><button id="lIso">3D</button><button id="lCad">CAD colours</button>`;
    lab.explode = .4; lab.speed = 130; lab.cad = false; buildLabBogie(); Object.assign(lab.cam, { tYaw: -.7, tPitch: .4, tDist: 7.5 }); lab.cam.tTgt.set(0, .6, 0);
    info.innerHTML = `<div class="hd"><span class="tag">SLIDES 25–31</span><div class="ttl">Bolsterless bogie with fully suspended traction motors</div></div>
      <p class="t">The Fiat 160 km/h bogie could not be a motor bogie, so ICF developed a new bogie used under both motor and trailer coaches. Disc brakes are mounted on the wheel, not the axle, which frees the axle for the gearbox.</p>
      <h4>Why this layout</h4><ul class="pl"><li>Lower unsprung mass</li><li>Better ride comfort</li><li>Fewer wearing parts</li><li>Greater stability at speed (yaw dampers, rigid rubber items)</li><li>Better curving; speed potential 200 km/h</li></ul>
      <h4>Diagonal drive</h4><p class="t">The motor and gearbox of one axle sit on opposite sides from those of the other axle, so mass is balanced around the bogie centre. Use "Top-down plan" to see it. This arrangement is shown in the bogie CAD slide; part sizes here are proportional, not measured.</p>
      <div class="note"><b>Validation:</b> frame EN 13749:2011, bolted joints VDI 2230:2014, monobloc wheel EN 13979-1, running behaviour EN 14363:2016 (stable to 180 km/h).</div>`;
    $('lx').oninput = e => lab.explode = e.target.value / 100; $('ls').oninput = e => { lab.speed = +e.target.value; $('lsv').textContent = lab.speed + ' km/h'; };
    $('lTop').onclick = () => { Object.assign(lab.cam, { tYaw: 0, tPitch: 1.5, tDist: 6.5 }); lab.explode = 0; $('lx').value = 0; };
    $('lIso').onclick = () => { Object.assign(lab.cam, { tYaw: -.7, tPitch: .4, tDist: 7.5 }); lab.explode = .4; $('lx').value = 40; };
    $('lCad').onclick = e => { lab.cad = !lab.cad; e.target.classList.toggle('on', lab.cad); buildLabBogie(); };
  } else if (type === 'gear') {
    $('mt').textContent = 'Drive cutaway: motor, coupling, 19-tooth pinion and 98-tooth gear (5.158 : 1)';
    ctl.innerHTML = `Explode <input type="range" id="lx" min="0" max="100" value="45" style="width:90px"> Speed <input type="range" id="ls" min="0" max="200" value="130" style="width:100px"><b id="lsv">130 km/h</b><button id="lw">Wheel 952 new</button>`;
    lab.explode = .45; lab.speed = 130; lab.worn = false; buildLabGear(); Object.assign(lab.cam, { tYaw: -.55, tPitch: .28, tDist: 6.2 }); lab.cam.tTgt.set(.2, -.1, 0);
    info.innerHTML = `<div class="hd"><span class="tag">GENERAL</span><div class="ttl">Single-stage reduction</div></div><div class="tele" id="tele"></div>
      <p class="t">The pinion turns about 5.16 times for each turn of the axle gear, so a motor running at several thousand rpm drives a wheel at a few hundred. The tooth counts (19:98) and the 952 / 877 mm wheel diameters are supplier reference data (TSA), not figures in the IRIMEE or SSB slides. Teeth here are straight for clarity; the real gears are helical.</p>`;
    $('lx').oninput = e => lab.explode = e.target.value / 100; $('ls').oninput = e => { lab.speed = +e.target.value; $('lsv').textContent = lab.speed + ' km/h'; tele(); };
    $('lw').onclick = e => { lab.worn = !lab.worn; e.target.textContent = lab.worn ? 'Wheel 877 worn' : 'Wheel 952 new'; tele(); }; tele();
  } else {
    $('mt').textContent = 'Power flow and neutral section: what keeps working on 110 V DC';
    ctl.innerHTML = `<button data-pm="motor" class="on">Motoring</button><button data-pm="regen">Regenerating</button><button data-pm="dyn">Chopper braking</button><button id="lNS">Pass neutral section</button>`;
    lab.ns = false; lab.mode = 'motor'; nsInfo();
    ctl.querySelectorAll('[data-pm]').forEach(b => b.onclick = () => { lab.mode = b.dataset.pm; ctl.querySelectorAll('[data-pm]').forEach(x => x.classList.toggle('on', x === b)); });
    $('lNS').onclick = e => { lab.ns = !lab.ns; e.target.classList.toggle('on', lab.ns); nsInfo(); };
  }
};
function tele() {
  const d = lab.worn ? .877 : .952, wr = (lab.speed * 1000 / 60) / (Math.PI * d), mr = wr * 98 / 19;
  $('tele').innerHTML = `<div><small>Wheel</small><b>${Math.round(wr)} rpm</b></div><div><small>Motor</small><b>${Math.round(mr)} rpm</b></div><div><small>Stator freq. (4-pole, no slip)</small><b>${(mr * 2 / 60).toFixed(1)} Hz</b></div><div><small>Ratio</small><b>5.158</b></div>`;
}
function nsInfo() {
  const T = SPEC_TABLES;
  $('mi').innerHTML = `<div class="hd"><span class="tag">SSB SLIDES 46–48</span><div class="ttl">${lab.ns ? 'In the neutral section (no 25 kV)' : '25 kV supply present'}</div></div>
    <p class="t">Each Basic Unit has one pantograph, on the trailer coach. In a neutral section the pantograph is dead, so everything on 415 V / 220 V stops, while the 110 V DC battery bus keeps the train's control and safety systems alive.</p>
    <h4>Stays on (110 V DC)</h4><div>${T.nsOn.map(x => `<span class="pill on">${esc(x)}</span>`).join('')}</div>
    <h4>${lab.ns ? 'Switched off now' : 'Would switch off in a neutral section'}</h4><div>${T.nsOff.map(x => `<span class="pill ${lab.ns ? 'off' : ''}">${esc(x)}</span>`).join('')}</div>
    <div class="note"><b>Passenger effect:</b> phone charging pauses about 20 s and toilet water about 60 s (no overhead tank). The air-conditioning blower keeps running, so passengers do not hear it stop. Next rakes add a 415 V bus.</div>`;
}
function drawNS(c, w, h) {
  const dark = state.dark, ink = dark ? '#E6EEFB' : '#0B1A2E', mut = dark ? '#9DB2D0' : '#3A5270', card = dark ? '#101C30' : '#fff';
  c.clearRect(0, 0, w, h); const ns = lab.ns, m = lab.mode;
  const N = { ohe: [.15, .14, ns ? 'Neutral section' : '25 kV OHE', ns ? 'no supply' : 'single-phase AC', ns ? '#64748B' : '#DC2626'], tc: [.5, .14, 'Trailer coach (TC)', 'Pantograph, VCB, transformer, aux conv.', ns ? '#64748B' : '#EA580C'], dtc: [.85, .14, 'DTC / NDTC', 'Compressor, battery, charger', '#0284C7'],
    mc: [.5, .42, 'Motor coach: line & traction converter', 'Rectifier → DC link → inverter', '#1A5FBF'], bcr: [.17, .62, 'Brake chopper resistor', 'absorbs surplus braking energy', '#B45309'], mot: [.5, .74, 'Four traction motors', 'frame-suspended, 2 per bogie', '#00724D'], bus: [.83, .62, '110 V DC bus', 'control, lights, brakes, doors', '#0F766E'] };
  const P = {}; Object.entries(N).forEach(([k, v]) => P[k] = { x: v[0] * w, y: v[1] * h, t: v[2], s: v[3], c: v[4] });
  const E = [['ohe', 'tc', !ns && m !== 'dyn', m === 'regen', '#DC2626'], ['tc', 'mc', !ns && m !== 'dyn', m === 'regen', '#EA580C'], ['mc', 'mot', !ns, m !== 'motor', '#00724D'], ['mc', 'bcr', m === 'dyn' || (ns && m !== 'motor'), false, '#B45309'], ['dtc', 'bus', true, false, '#0F766E'], ['bus', 'mc', true, false, '#0F766E']];
  const t0 = (state.t * .5) % 1;
  E.forEach(([a, b, on, rev, col]) => {
    let A = P[rev ? b : a], B = P[rev ? a : b]; c.globalAlpha = on ? .9 : .2; c.strokeStyle = col; c.lineWidth = on ? 2.6 : 1.3; c.beginPath(); c.moveTo(A.x, A.y); c.lineTo(B.x, B.y); c.stroke();
    if (on) for (let k = 0; k < 3; k++) { const t = (t0 + k / 3) % 1; c.fillStyle = '#fff'; c.beginPath(); c.arc(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t, 4, 0, TAU); c.fill(); c.stroke(); }
  }); c.globalAlpha = 1;
  Object.values(P).forEach(n => { const bw = 262, bh = 54, x = n.x - bw / 2, y = n.y - bh / 2; c.fillStyle = card; c.strokeStyle = n.c; c.lineWidth = 2; c.fillRect(x, y, bw, bh); c.strokeRect(x, y, bw, bh); c.fillStyle = n.c; c.fillRect(x, y, 6, bh); c.fillStyle = ink; c.font = '700 11.5px Inter, sans-serif'; c.textAlign = 'left'; c.fillText(n.t, x + 14, y + 22); c.fillStyle = mut; c.font = '500 10px IBM Plex Mono, monospace'; c.fillText(n.s.slice(0, 38), x + 14, y + 40); });
}
$('mx').onclick = () => { $('modal').classList.remove('open'); lab.type = null; };
$('modal').addEventListener('click', e => { if (e.target.id === 'modal') { $('modal').classList.remove('open'); lab.type = null; } });

/* ───────────────────────── frame loop ───────────────────────── */
let last = performance.now();
function frame(ts) {
  const dt = Math.min(.05, (ts - last) / 1000); last = ts;
  if (state.sim) state.t += dt;
  const k = 1 - Math.exp(-9 * dt);
  state.explode += (state.target - state.explode) * k;
  if (renderer && !state.ga) {
    const st = $('stage'), w = st.clientWidth, h = st.clientHeight;
    if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    stepCam(cam, k); placeCam(camera, cam);
    const e = state.explode;
    parts.forEach(p => { p.g.visible = !!state.vis[p.layer] && !p.hide; p.g.position.set(p.vec.x * e, p.vec.y * e, p.vec.z * e); });
    trackGroup.position.y = -2.75 * e; trackGroup.visible = state.vis[5] && cam.pitch > -.1;
    if (state.sim) { spinners.forEach(s => s.obj.rotation.z -= dt * 6); fans.forEach(f => f.rotation.y += dt * 14); }
    processHover(); renderer.render(scene, camera); drawCallouts(w, h);
  }
  if (state.ga) drawGA();
  if (lab.type && lab.r) {
    const a = document.querySelector('.mcv'), w = a.clientWidth, h = a.clientHeight;
    if (lab.type === 'ns') { const cv = $('m2d'), dpr = Math.min(devicePixelRatio || 1, 2); if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; } const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); drawNS(c, w, h); }
    else {
      lab.r.setSize(w, h, false); lab.camera.aspect = w / h; lab.camera.updateProjectionMatrix(); stepCam(lab.cam, k); placeCam(lab.camera, lab.cam);
      if (lab.type === 'bogie') {
        lab.list.forEach(c => c.g.position.set(c.vec[0] * lab.explode * 1.6, c.vec[1] * lab.explode * 1.6, c.vec[2] * lab.explode * 1.6));
        const om = (lab.speed / 3.6) / .476; lab.spin.forEach(s => s.obj.rotation.z -= om * dt * .25);
      } else {
        const om = (lab.speed / 3.6) / (lab.worn ? .4385 : .476);
        lab.ang += om * dt * .08; lab.pin.rotation.x = lab.ang * 98 / 19; lab.rotor.rotation.x = lab.ang * 98 / 19; lab.bull.rotation.x = -lab.ang; lab.axle.rotation.x = -lab.ang;
        lab.gearList.forEach(p => p.m.position.copy(p.base).addScaledVector(p.ev, lab.explode));
      }
      lab.r.render(lab.scene, lab.camera);
    }
  }
  requestAnimationFrame(frame);
}

/* ───────────────────────── init ───────────────────────── */
function init() {
  renderLayers(); renderParts(); renderStatic(); select(state.sel);
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => tab(b.dataset.tab));
  $('q').oninput = e => renderParts(e.target.value);
  $('explode').oninput = e => { state.target = e.target.value / 100; $('exv').textContent = e.target.value + '%'; };
  document.querySelectorAll('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  document.querySelectorAll('#variants button').forEach(b => b.onclick = () => {
    state.variant = b.dataset.var; document.querySelectorAll('#variants button').forEach(x => x.classList.toggle('on', x === b));
    const sp = parts.filter(p => p.id === 'seats'); sp[0].hide = state.variant !== 'cc'; sp[1].hide = state.variant !== 'ec';
  });
  document.querySelectorAll('#cams button').forEach(b => b.onclick = () => preset(b.dataset.cam));
  $('tLabels').onchange = e => state.labels = e.target.checked; $('tSim').onchange = e => state.sim = e.target.checked;
  $('tEdges').onchange = e => { state.edges = e.target.checked; applyMaterials(); };
  $('tTheme').onchange = e => { state.dark = e.target.checked; document.body.classList.toggle('dark', state.dark); derived.forEach((v, k) => { if (k.endsWith('bp')) v.color.copy(C(state.dark ? 0x17325E : 0xEAF0FA)); }); applyMaterials(); };
  $('btnGA').onclick = e => { state.ga = !state.ga; e.target.classList.toggle('on', state.ga); $('ga').classList.toggle('on', state.ga); $('callouts').style.display = state.ga ? 'none' : 'block'; };
  $('openBogie').onclick = () => openModal('bogie'); $('openGear').onclick = () => openModal('gear'); $('openNS').onclick = () => openModal('ns');

  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { $('nogl').style.display = 'flex'; requestAnimationFrame(frame); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(32, 1, .1, 250);
  scene.environment = makeEnv(renderer); key = addLights(scene, true);
  buildTrack(); buildCoach();
  attachOrbit($('gl'), cam, onHover, onClick);
  applyMaterials();
  window.__coach = { state, parts, cam, select, preset, setMode, scene, renderer };
  requestAnimationFrame(frame);
}
init();
})();
