/* Vande Bharat motor coach - 3D anatomy viewer.
   Geometry notes: x = along the coach, y = up (rail head = 0), z = across. Dimensions come from the ICF GA drawings
   in the IRIMEE/depot presentations: body 23,100 mm, 24,000 mm over gangway shrouds, width 3,240 mm, bogie centres 14,900 mm,
   wheelbase 2,700 mm (assumed from the bogie slide proportions), floor 1,320 mm, broad gauge 1,676 mm. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const V3 = THREE.Vector3;
const C = h => new THREE.Color(h).convertSRGBToLinear();
const TAU = Math.PI * 2;

/* ───────────────────────── state ───────────────────────── */
const state = {
  real: false,
  explode: 0, target: 0, mode: 'classic', variant: 'cc', labels: true, sim: true, edges: false, dark: false, type: 'DTC', pos: 1, zone: 'NR', base: 193472, trainNo: '22436', dest: 'NEW DELHI', panto: true, cut: false, preset: 'assembled',
  vis: { 1: true, 2: true, 3: true, 4: true, 5: true, 6: true }, iso: null, sel: 'nose', hov: null, t: 0, ga: false,
  guides: false, run: false, speed: 90, runX: 0, exBefore: .8, night: false, lights: true, lead: true, darkBefore: false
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
  led: new THREE.MeshBasicMaterial({ color: C(0xFFF6DC) }),
  door: new THREE.MeshPhysicalMaterial({ color: C(0x1C5C9E), metalness: 0.2, roughness: 0.3, clearcoat: 0.8 }),
  pin: new THREE.MeshPhysicalMaterial({ color: C(0x0B3A8F), metalness: 0.2, roughness: 0.3, clearcoat: 0.8 }),
  screen: new THREE.MeshPhysicalMaterial({ color: C(0x04070C), metalness: 0.2, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.9, envMapIntensity: 1.6, side: THREE.DoubleSide })
};
const NM = { white: M.white.clone(), blue: M.blue.clone(), dark: new THREE.MeshStandardMaterial({ color: C(0x0B0E13), metalness: 0.4, roughness: 0.4, side: THREE.DoubleSide }) };
NM.white.side = NM.blue.side = THREE.DoubleSide;
const PAINT_MODES = {                       // body, accent band, door leaf, thin lines, roof, metalness, roughness
  classic: { white: 0xF3F5F7, blue: 0x15276B, door: 0x1C5C9E, pin: 0x0B3A8F, roof: 0xC4CBD3, met: 0.12, rough: 0.34 },
  saffron: { white: 0xF26A1B, blue: 0x434950, door: 0xD85A10, pin: 0xFFF1DE, roof: 0xA9B0B8, met: 0.32, rough: 0.24 }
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
function roofShape(h = .46) {
  const top = (hw, base, h) => { const p = []; for (let i = 0; i <= 28; i++) { const z = -hw + (2 * hw * i) / 28; p.push(new THREE.Vector2(z, base + h * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z) / hw, 2.4)), 0.8))); } return p; };
  const o = top(1.4, 3.6, h);
  const sh = new THREE.Shape(); sh.moveTo(-1.4, 3.6); sh.lineTo(1.4, 3.6); for (let i = o.length - 1; i >= 0; i--) sh.lineTo(o[i].x, o[i].y);
  const hole = new THREE.Path(); const ip = top(1.34, 3.65, Math.max(.03, h - .08)); hole.moveTo(-1.34, 3.65); hole.lineTo(1.34, 3.65); for (let i = ip.length - 1; i >= 0; i--) hole.lineTo(ip[i].x, ip[i].y);
  sh.holes.push(hole); return sh;
}

/* ───────────────────────── scene registry ───────────────────────── */
let renderer, scene, camera, key, trackGroup;
const parts = [];            // {g, vec, layer, id, center}
const picks = [];            // meshes that carry userData.comp
const spinners = [];         // {obj, k}
const fans = [];
const lamps = [], lights = [], glows = [], scenGlows = [], flashRefs = [], markerRefs = { mats: [], glows: [] }, scen = [];
let hemiL, fillL, groundMesh, sleepers, gravelTex; let trackFit = [];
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
  (parent || coachGroup).add(g);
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
    const c = k.shadow.camera; c.left = -17; c.right = 17; c.top = 14; c.bottom = -10; c.near = 5; c.far = 80; k.shadow.radius = 3;
  }
  sc.add(k);
  const f = new THREE.DirectionalLight(0x9db8e6, 0.45); f.position.set(-18, 8, -14); sc.add(f);
  return k;
}

/* ───────────────────────── lamps, glows and beams (they switch with the Lights toggle and the Night scene) ───────────────────────── */
let bellyL; const BELLY_SKY = new THREE.Color(0xE8ECF2);
const LAMP_ON = C(0xFFF6DC), LAMP_OFF = C(0x6E747B);
const glowTex = tex(128, 128, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
const beamTex = tex(32, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,244,214,.9)'); g.addColorStop(.12, 'rgba(255,244,214,.42)'); g.addColorStop(1, 'rgba(255,244,214,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
function lampMat(on, off) { const m = new THREE.MeshBasicMaterial({ color: C(on) }); lamps.push({ m, on: C(on), off: C(off === undefined ? 0x3A3F46 : off) }); return m; }
function glowAt(g, x, y, z, size, color, d, n, head, reg) {
  const m = new THREE.SpriteMaterial({ map: glowTex, color: C(color), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const sp = new THREE.Sprite(m); sp.position.set(x, y, z); sp.scale.set(size, size, 1); g.add(sp);
  const o = { m, o: sp, d, n, head: !!head }; (reg || glows).push(o); return o;
}
function headBeam(g, p, sg) {                                   // three nested cones give a soft-edged beam
  const h = 42;
  [[1.3, .2], [2.3, .16], [3.5, .12]].forEach(([r, n]) => {
    const geo = new THREE.ConeGeometry(r, h, 24, 1, true); geo.translate(0, -h / 2, 0); geo.rotateZ(Math.PI / 2 - .045); geo.rotateY(-sg * .05);
    const m = new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const mesh = new THREE.Mesh(geo, m); mesh.position.copy(p); mesh.renderOrder = 5; g.add(mesh); glows.push({ m, o: mesh, d: n * .12, n, head: true });
  });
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
const discGeo = (() => { const g = new THREE.LatheGeometry([[.23, -.0175], [.375, -.0175], [.375, .0175], [.23, .0175], [.23, -.0175]].map(p => new THREE.Vector2(p[0], p[1])), 56); g.rotateX(Math.PI / 2); return g; })();
const airBellowsGeo = new THREE.LatheGeometry([[.001, 0], [.22, 0], [.30, .02], [.345, .06], [.335, .09], [.29, .108], [.335, .13], [.355, .17], [.34, .21], [.30, .235], [.22, .245], [.001, .245]].map(p => new THREE.Vector2(p[0], p[1])), 40);
const addSpringGeo = new THREE.LatheGeometry([[.001, 0], [.17, 0], [.19, .015], [.15, .04], [.125, .06], [.15, .08], [.19, .105], [.17, .12], [.001, .12]].map(p => new THREE.Vector2(p[0], p[1])), 32);   // "half hour-glass" additional rubber spring
const airCapGeo = new THREE.LatheGeometry([[.001, 0], [.31, 0], [.335, .012], [.335, .03], [.30, .042], [.1, .047], [.001, .047]].map(p => new THREE.Vector2(p[0], p[1])), 40);                  // red top cap of the air spring
const springOuterGeo = new THREE.TubeGeometry(new Helix(0.1, 0.285, 6), 260, 0.0175, 7, false), springInnerGeo = new THREE.TubeGeometry(new Helix(0.062, 0.285, 8), 300, 0.012, 6, false);   // primary spring stack: 285 mm of coil between the 5 mm lower pad at 645 mm and the upper spring pad (drawing 89001001, detail B)
const boltGeo = new THREE.CylinderGeometry(.013, .013, .014, 6);
const phonicGeo = (() => { const s = new THREE.Shape(), N = 48; for (let i = 0; i < N * 4; i++) { const a = i * TAU / (N * 4), r = (i % 4 === 1 || i % 4 === 2) ? .088 : .077; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const h = new THREE.Path(); h.absarc(0, 0, .052, 0, TAU, true); s.holes.push(h); const g = new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: false }); g.translate(0, 0, -.015); return g; })();   // toothed phonic wheel: 48 teeth read by the axle speed sensor
/* Side frame seen from the side (Train-18 photos): a deep dog-leg box beam. High and shallow over the axle boxes, dropping to a deep low middle
   section that carries the air spring. The ends curl inward and down into hooks that carry the brake units (frame length 4,308 mm). */
const BEAM_PTS = [[-1.84, .98], [-1.02, .98], [-.58, .675], [.58, .675], [1.02, .98], [1.84, .98], [1.84, .90], [1.32, .90], [.64, .385], [-.64, .385], [-1.32, .90], [-1.84, .90]];
function roundedBeamShape() {                              // side beam outline with 50 mm fillets at every corner, as the fabricated box has
  const s = new THREE.Shape(), P0 = BEAM_PTS, n0 = P0.length, rr = .05;
  P0.forEach((p, i) => { const a = P0[(i + n0 - 1) % n0], b = P0[(i + 1) % n0], la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), ka = Math.min(rr, la * .4) / la, kb = Math.min(rr, lb * .4) / lb;
    const p1 = [p[0] + (a[0] - p[0]) * ka, p[1] + (a[1] - p[1]) * ka], p2 = [p[0] + (b[0] - p[0]) * kb, p[1] + (b[1] - p[1]) * kb]; i ? s.lineTo(p1[0], p1[1]) : s.moveTo(p1[0], p1[1]); s.quadraticCurveTo(p[0], p[1], p2[0], p2[1]); });
  s.closePath(); return s;
}
function insetBeamPath(t) {                                // the same outline pulled in by the plate thickness t (mitred), used as the hollow of the box
  const P = BEAM_PTS, n = P.length, h = new THREE.Path(); let area = 0; P.forEach((p, i) => { const q = P[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; });
  const sg = area < 0 ? 1 : -1;                              // clockwise outline: inward normal is the right-hand one
  const pts = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n];
    const n1 = (() => { const dx = p[0] - a[0], dy = p[1] - a[1], l = Math.hypot(dx, dy); return [sg * dy / l, -sg * dx / l]; })(), n2 = (() => { const dx = b[0] - p[0], dy = b[1] - p[1], l = Math.hypot(dx, dy); return [sg * dy / l, -sg * dx / l]; })();
    const bx = n1[0] + n2[0], by = n1[1] + n2[1], k = 2 / (bx * bx + by * by) * t; return [p[0] + bx * k, p[1] + by * k]; });
  pts.forEach((p, i) => i ? h.lineTo(p[0], p[1]) : h.moveTo(p[0], p[1])); h.closePath(); return h;
}
function frameSideGeo() {                                  // hollow box: the 14 mm perimeter wall (top, bottom and end plates) extruded across the beam; the two web plates close it
  const s = roundedBeamShape(); s.holes.push(insetBeamPath(.014));
  const g = new THREE.ExtrudeGeometry(s, { depth: .22, bevelEnabled: false }); g.translate(0, 0, -.11); return g;
}
function frameWebGeo() {                                   // 12 mm web plate over each face of the box with two rounded lightening windows
  const sh = roundedBeamShape();
  [-1, 1].forEach(e => { const h = new THREE.Path(), x = e * .3, w = .17, hh = .075, y = .53, r = .04; h.moveTo(x - w + r, y - hh); h.lineTo(x + w - r, y - hh); h.quadraticCurveTo(x + w, y - hh, x + w, y - hh + r); h.lineTo(x + w, y + hh - r); h.quadraticCurveTo(x + w, y + hh, x + w - r, y + hh); h.lineTo(x - w + r, y + hh); h.quadraticCurveTo(x - w, y + hh, x - w, y + hh - r); h.lineTo(x - w, y - hh + r); h.quadraticCurveTo(x - w, y - hh, x - w + r, y - hh); sh.holes.push(h); });
  return new THREE.ExtrudeGeometry(sh, { depth: .012, bevelEnabled: false });
}
function frameTopGeo(s, e) {                                // top plate of one end of a side beam in plan, traced from the plan view of the measurement sheet (MT18Br2 070000-3-97): lens-shaped bulges over the spring pots, end leg towards the wheel, lightening slot. The middle of the beam dips below, so the plate stops where the beam slopes down.
  const L = [[-1.144, .115], [-1.2, .13], [-1.3, .175], [-1.37, .18], [-1.5, .16], [-1.62, .13], [-1.72, .115], [-1.95, .115], [-2.06, .09], [-2.115, 0], [-2.115, -.36], [-1.84, -.36], [-1.84, -.115], [-1.72, -.115], [-1.62, -.13], [-1.5, -.16], [-1.37, -.18], [-1.3, -.175], [-1.2, -.13], [-1.144, -.115]];
  const all = [[-1.02, .115]].concat(L, [[-1.02, -.115]]);
  const sh = new THREE.Shape(); all.forEach((p, i) => { const x = e * p[0], y = s * e * p[1] * e; i ? sh.lineTo(x, y) : sh.moveTo(x, y); });
  sh.closePath();
  const h = new THREE.Path(), x0 = e * 1.82, w = .09, d = .054; [[-w, -d], [w, -d], [w, d], [-w, d]].forEach((p, i) => { const x = x0 + p[0], y = s * (p[1] + .004); i ? h.lineTo(x, y) : h.moveTo(x, y); }); h.closePath(); sh.holes.push(h);
  return new THREE.ExtrudeGeometry(sh, { depth: .016, bevelEnabled: false });
}
function frameHookGeo() {                                   // the curled end of a side beam, local x runs outward from the joint
  const s = new THREE.Shape(); s.moveTo(0, .98); s.lineTo(.30, .98); s.quadraticCurveTo(.48, .98, .48, .82); s.quadraticCurveTo(.47, .66, .30, .68); s.lineTo(.14, .76); s.lineTo(0, .82); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .22, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -.11); return g;
}
function controlArmGeo() {                                  // side view of the cast control arm, local +x runs inward from the axle box to the bush eye, 425 mm from the axle centre at axle height (OGA side view; bush 146 mm long)
  const s = new THREE.Shape();
  [[-.16, .164], [.18, .164], [.22, .12], [.27, .092], [.33, .084], [.39, .09], [.45, .092], [.50, .07], [.545, .03], [.575, -.01], [.56, -.058], [.35, -.058], [.30, -.035], [.25, 0], [.15, -.03], [-.16, -.05]].forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]));
  const g = new THREE.ExtrudeGeometry(s, { depth: .15, bevelEnabled: true, bevelSize: .014, bevelThickness: .014, bevelSegments: 2 }); g.translate(0, 0, -.075); return g;
}

/* Layout, from the Train-18 bogie drawings (x along the bogie, y up, z across; wheel centre y = 0.476):
   - bolsterless H frame: two dog-leg side beams OUTSIDE the wheels (z = +-1.09) with curled hook ends, joined by two deep box transoms around the centre-pivot base;
   - axle boxes (cartridge bearing housings) with articulated control arms outside the wheels (2,260 mm span), nested primary springs above them;
   - air springs stand on the low middle of each side beam (2,100 mm span); body-mounted Y brackets carry the yaw dampers;
   - wheel-mounted discs sit on the OUTER face of each wheel, calipers hang from the beam ends at the outer side of the wheel;
   - motor bogie: one frame-suspended motor per axle (two per bogie) beside the axle, gear unit on the axle next to a wheel, diagonal layout.
   Every sub-part carries its own component id (userData.comp) so that it can be hovered, selected, labelled and studied on its own. */
function buildBogie(root, o) {
  o = o || {}; const cad = !!o.cad;
  const comps = [], spin = [];
  const P = cad
    ? { frame: 0x22D3EE, link: 0x6366F1, motor: 0x60A5FA, gear: 0x3B82F6, wheel: 0x4ADE80, axle: 0xC026D3, disc: 0xF59E0B, cal: 0xD9F99D, abox: 0x06B6D4, air: 0xF87171, spring: 0xFACC15, damp: 0xFB7185, arm: 0xF97316, tread: 0x16A34A, bush: 0xFDE047 }
    : { frame: 0x2E8F8A, link: 0xB8A24A, motor: 0x7D9CBD, gear: 0x6B8CB1, wheel: 0x7A838E, axle: 0xB48AC8, disc: 0x8A8F96, cal: 0xA86B35, abox: 0x8C96A0, air: 0xC4312E, spring: 0xCC8FC4, damp: 0x4F9A55, arm: 0xB65A50, tread: 0x2E9E7A, bush: 0xD6A21E };
  const mat = (c, m, r) => cad ? std(c, 0.1, 0.55) : std(c, m, r);
  const comp = (id, vec) => { const g = new THREE.Group(); g.userData.id = id; root.add(g); comps.push({ id, g, vec }); return g; };
  const put = (g, geo, m, x, y, z, rot, extra) => addMesh(g, geo, m, x, y, z, rot, Object.assign({ noPick: !!o.noPick }, extra));
  const pc = (id, g, geo, m, x, y, z, rot) => { const me = put(g, geo, m, x, y, z, rot); me.userData.comp = id; return me; };   // a mesh that belongs to another component id than its explode group
  const Cy = (r, h, n) => new THREE.CylinderGeometry(r, r, h, n || 16);
  const ZR = [Math.PI / 2, 0, 0];                                                   // cylinder axis along z
  const steel = () => mat(0x9AA3AD, .8, .4), gold = () => mat(P.bush, .6, .4), dkm = () => mat(0x20252B, .5, .5), fr = () => mat(P.frame, .5, .55);
  const rub = () => cad ? std(P.air, .05, .8) : M.rubber;
  const rod = (g, a, b, r, m, n, id) => {                                            // straight cylinder between two points
    const A = new V3(a[0], a[1], a[2]), B = new V3(b[0], b[1], b[2]), d = B.clone().sub(A), L = d.length();
    const me = put(g, Cy(r, L, n || 12), m, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); me.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); if (id) me.userData.comp = id; return me;
  };
  const hose = (g, pts, r, m, id) => { const me = put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(p[0], p[1], p[2]))), 18, r || .012, 6, false), m || M.rubber, 0, 0, 0); if (id) me.userData.comp = id; return me; };
  const bolts = (g, id, cx, cy, cz, r, n, axis, ph) => {                            // ring of hex bolt heads round an axis (y: ring lies in the xz plane, z: in the xy plane)
    for (let k = 0; k < n; k++) { const a = k * TAU / n + (ph || 0), c = Math.cos(a) * r, s2 = Math.sin(a) * r;
      if (axis === 'y') pc(id, g, boltGeo, steel(), cx + c, cy, cz + s2); else pc(id, g, boltGeo, steel(), cx + c, cy + s2, cz, ZR); }
  };
  const wheelMat = new THREE.MeshStandardMaterial({ color: C(P.wheel), metalness: cad ? 0.1 : 0.85, roughness: cad ? 0.5 : 0.38, side: THREE.DoubleSide });
  const treadMat = new THREE.MeshStandardMaterial({ color: C(P.tread), metalness: .3, roughness: .5, side: THREE.DoubleSide });
  const discMat = new THREE.MeshStandardMaterial({ color: C(P.disc), metalness: 0.75, roughness: 0.4, side: THREE.DoubleSide });
  const AX = [-1.35, 1.35], Y = 0.476, SZ = 1.13, SB = 1.09, SA = 1.05, ZD = .952, TX = .58, SG = [-1, 1];   // SZ axle boxes (2,260 mm span), SB side-beam centreline, SA air springs (2,100 mm), ZD discs, TX transoms
  let g;

  /* 5.1 frame: two dog-leg side beams with curled hook ends; welded brackets and spring pots */
  const sideGeo = frameSideGeo(), hookGeo = frameHookGeo(), webGeo = frameWebGeo();
  SG.forEach(s => {
    g = comp('bogie_frame', [0, .5, s * 1.0]);
    put(g, sideGeo, fr(), 0, 0, s * SB);
    [-1, 1].forEach(f => { put(g, webGeo, fr(), 0, 0, s * SB + (f > 0 ? .11 : -.122)); [-1, 1].forEach(e => put(g, rbox(.34, .15, .004, .04), dkm(), e * .3, .53, s * SB)); });   // outer and inner web plates; dark liner inside the box shows through each window
    AX.forEach(ax => { [1, -1].forEach(f => { const ar = new THREE.Shape(); ar.absarc(0, 0, .50, .35, Math.PI - .35, false); ar.absarc(0, 0, .46, Math.PI - .35, .35, true); put(g, new THREE.ExtrudeGeometry(ar, { depth: .01, bevelEnabled: false }), fr(), ax, Y, s * SB + (f > 0 ? .122 : -.132)); });   // arched stiffener band round each wheel on both faces of the box
    });
    [[-1.55, .93], [-1.0, .93], [1.0, .93], [1.55, .93], [-.30, .70], [.30, .70]].forEach(([x, y]) => { put(g, rbox(.07, .045, .02, .006), fr(), x, y, s * SB + .132); [-1, 1].forEach(k => put(g, Cy(.007, .008, 6), steel(), x + k * .024, y, s * SB + .144, ZR)); });   // small cable-clip and sensor brackets along the beam
    put(g, rbox(.05, .07, .02, .006), steel(), 0, .62, s * SB + .132); put(g, Cy(.011, .012, 8), dkm(), 0, .62, s * SB + .145, ZR);   // earthing lug
    [-1, 1].forEach(e => { const tp = put(g, frameTopGeo(s, e), fr(), 0, .996, s * SB); tp.rotation.x = Math.PI / 2; tp.userData.comp = 'frame_hook'; });   // beam top plate with the plan outline from the drawing
    [-1, 1].forEach(e => pc('frame_hook', g, rbox(.275, .16, .475, .012), fr(), e * 1.9775, .90, s * (SB - .1225)));
    [-1, 1].forEach(e => pc('frame_hook', g, rbox(.17, .004, .098, .03), dkm(), e * 1.82, .988, s * (SB + .004)));   // dark floor of the lightening slot
    [-1, 1].forEach(e => [2.057, 1.876].forEach(x => [-.197, -.32].forEach(zr => { pc('frame_hook', g, Cy(.032, .012, 20), steel(), e * x, 1.002, s * (SB + zr)); pc('frame_hook', g, Cy(.018, .018, 6), dkm(), e * x, 1.012, s * (SB + zr)); })));   // four bolted joints on each end leg (plan view, circles 80 mm across)   // end leg that carries the caliper and guide brackets
    pc('frame_pad', g, rbox(.62, .03, .5, .02), fr(), 0, .675, s * SA);                                                  // air-spring seating area
    bolts(g, 'frame_pad', 0, .695, s * SA, .26, 6, 'y', .3);
    AX.forEach(ax => { const d = Math.sign(ax);
      pc('frame_pot', g, Cy(.15, .06, 28), fr(), ax, .915, s * SZ); bolts(g, 'frame_pot', ax, .95, s * SZ, .11, 4, 'y');            // primary suspension pot (upper spring seat)
      pc('frame_bracket', g, rbox(.16, .26, .24, .01), fr(), ax - d * .425, .60, s * SB);                                      // control-arm bracket under the beam
      pc('frame_bracket', g, rbox(.10, .07, .12, .01), fr(), ax + d * .31, .835, s * (SB + .0));                              // top bracket of the primary damper
    });
  });
  SG.forEach(s => {                                                                                  // bogie identification plate on the outer face of each side beam (visible on the ICF disc-brake drawing)
    const gp = comp('bogie_plate', [0, -.4, s * 1.2]); put(gp, rbox(.26, .12, .008, .002), mat(0xD8DEE6, .8, .35), -.28, .80, s * (SB + .125)); [0, 1, 2, 3].forEach(k => put(gp, rbox(.2, .008, .004, .001), dkm(), -.28, .84 - k * .027, s * (SB + .131))); [-1, 1].forEach(k => put(gp, Cy(.007, .006, 8), steel(), -.28 + k * .115, .80 + .045, s * (SB + .13), ZR));
  });
  g = comp('transom', [0, .95, 0]);
  [-TX, TX].forEach(x => {
    put(g, rbox(.20, .30, 1.96, .02), fr(), x, .50, 0);                                                                       // box transom
    SG.forEach(s => { put(g, rbox(.30, .08, .2, .01), fr(), x, .67, s * .9); bolts(g, 'transom', x, .715, s * .9, .09, 4, 'y', .8); });
  });
  /* 5.2 centre pivot base between the transoms, centre pivot pin from the body, traction rods */
  g = comp('center_pivot_base', [0, .6, 0]);
  put(g, rbox(.4, .28, .5, .03), mat(0x4B5BA8, .5, .5), 0, .66, 0); put(g, Cy(.13, .03, 28), steel(), 0, .815, 0); bolts(g, 'center_pivot_base', 0, .835, 0, .17, 8, 'y');
  put(g, Cy(.1, .015, 24), steel(), 0, .513, 0); bolts(g, 'center_pivot_base', 0, .505, 0, .075, 4, 'y');                      // bottom closing cover and its bolts
  g = comp('center_pivot_pin', [0, 1.4, 0]);
  put(g, new THREE.CylinderGeometry(.13, .06, .2, 24), mat(P.link, .6, .4), 0, .93, 0); put(g, Cy(.17, .02, 28), mat(P.link, .6, .4), 0, 1.04, 0); bolts(g, 'center_pivot_pin', 0, 1.06, 0, .145, 8, 'y');
  g = comp('traction_link', [0.5, 1.0, 0]);
  const TY = .27;                                                                                  // low-level traction: the rods and the traction yoke hang below the transoms (section C-C and view E of the OGA drawing)
  pc('traction_link', g, Cy(.055, .22, 20), steel(), 0, TY + .11, 0); pc('traction_link', g, rbox(.70, .06, .40, .02), mat(P.link, .5, .5), 0, TY, 0);   // traction yoke plate, detail A of drawing D-A675UV2-132984: 604 mm bolt span, 288 mm and 96 mm hole pitch
  pc('traction_link', g, Cy(.06, .064, 28), dkm(), 0, TY, 0);                                                          // phi 120 H8 bore for the centre pin
  [-1, 1].forEach(a => { [-1, 1].forEach(b => pc('traction_link', g, Cy(.05, .064, 20), dkm(), a * .13, TY, b * .105));    // four lightening and access holes
    [-1, 1, -.33, .33].forEach(k => { pc('traction_link', g, Cy(.017, .075, 10), steel(), a * .302, TY, k * .144 * (Math.abs(k) === 1 ? 1 : 1)); }); });   // eight M24x100 bolts
  [-1, 1].forEach(sx => { const z = -sx * .143, xi = sx * .35, xo = sx * TX;                    // plan drawing D-A675UV2-132983: two straight longitudinal rods, one each side of the centre pin, 143 mm off the centreline, diagonally opposite
    pc('traction_link', g, rbox(.12, .16, .15, .012), mat(P.link, .5, .5), xo, TY + .02, z);    // bracket hanging from the transom
    rod(g, [xi, TY, z], [xo, TY, z], .03, mat(P.link, .5, .5), 12);
    [xi, xo].forEach(x => { pc('traction_link', g, Cy(.052, .11, 16), M.rubber, x, TY, z, ZR); pc('traction_link', g, Cy(.022, .15, 10), steel(), x, TY, z, ZR); }); });   // rubber-metal ball joints at both ends
  /* 5.10 air springs: hexagonal base plate, additional rubber spring (half hour-glass), black two-lobe bellows, red top cap */
  SG.forEach(s => {
    g = comp('airspring_plate', [0, .5, s * .85]);
    put(g, Cy(.3, .02, 6), mat(P.air, .05, .75), 0, .68, s * SA);
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6; put(g, boltGeo, steel(), Math.cos(a) * .24, .697, s * SA + Math.sin(a) * .24); }
    g = comp('emergency_spring', [0, .7, s * .85]);
    put(g, addSpringGeo, rub(), 0, .69, s * SA);
    g = comp('airspring', [0, .95, s * .85]);
    put(g, airBellowsGeo, rub(), 0, .705, s * SA);                                                    // GMT air spring, 710 mm across, 300 mm high with its top plate (seat 688 mm, top 988 mm above rail)
    put(g, airCapGeo, mat(P.air, .1, .6), 0, .94, s * SA); put(g, Cy(.04, .03, 14), steel(), 0, .995, s * SA);
    [0, 1, 2, 3, 4, 5].forEach(k => { const a = k * TAU / 6 + .2; put(g, Cy(.02, .03, 8), steel(), Math.cos(a) * .27, .96, s * SA + Math.sin(a) * .27); });   // air-spring fasteners
    put(g, Cy(.012, .12, 8), M.rubber, .0, .76, s * (SA + .29), ZR);                                          // air inlet hose
  });
  /* damper unit: eye at each end with rubber bush, pin and nut, fluid cylinder with clamp bands, dust tube over the piston rod */
  const dampUnit = (g, A, B, dm, eyeRot, r0) => {
    const u = t => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
    rod(g, A, u(.08), .03, steel(), 10); rod(g, u(.08), u(.6), r0, dm, 18); rod(g, u(.6), u(.94), r0 * .72, dkm(), 14); rod(g, u(.94), B, .02, steel(), 10);
    [.12, .55].forEach(t => { const p = u(t); put(g, Cy(r0 * 1.12, .012, 18), steel(), p[0], p[1], p[2], eyeRot === 'z' ? ZR : [0, 0, Math.PI / 2]); });
    [A, B].forEach(e => { const R = eyeRot === 'z' ? ZR : [0, 0, Math.PI / 2], o = eyeRot === 'z' ? [0, 0, .062] : [.062, 0, 0]; put(g, Cy(.042, .07, 14), M.rubber, e[0], e[1], e[2], R); put(g, Cy(.015, .12, 10), steel(), e[0], e[1], e[2], R); put(g, Cy(.026, .012, 6), steel(), e[0] + o[0], e[1], e[2] + o[2], R); });
  };
  /* 5.11 dampers: yaw damper inclined along the outside of each side beam up to a body-mounted Y bracket; vertical secondary damper beside the spring */
  SG.forEach(s => {
    const d = s, z = s * 1.33, dm = mat(P.damp, .4, .5);
    const F = [-d * .35, .50, z], B = [d * .55, .64, z], at = t => [F[0] + (B[0] - F[0]) * t, F[1] + (B[1] - F[1]) * t, z];
    g = comp('yaw_damper', [d * .6, .1, s * .9]);
    dampUnit(g, F, B, dm, 'z', .062);
    g = comp('yaw_bracket', [d * .6, .9, s * .9]);
    put(g, rbox(.12, .16, .08, .01), fr(), F[0], F[1], s * 1.27); bolts(g, 'yaw_bracket', F[0], F[1], s * 1.31, .04, 4, 'z', .8);   // bracket on the beam
    rod(g, [B[0] - .16, 1.0, z], B, .025, fr(), 8); rod(g, [B[0] + .16, 1.0, z], B, .025, fr(), 8);        // Y-shaped body bracket
    put(g, rbox(.4, .03, .1, .01), fr(), B[0], 1.0, z); bolts(g, 'yaw_bracket', B[0], 1.02, z, .15, 4, 'y');
    const xv = -d * .50, zv = s * 1.16;                                                                     // vertical damper
    g = comp('damper', [-d * .3, .6, s * .9]);
    put(g, rbox(.2, .025, .2, .01), fr(), xv, .673, zv); put(g, rbox(.1, .04, .1, .01), fr(), xv, 1.098, zv); bolts(g, 'damper', xv, .69, zv, .08, 4, 'y', .8);
    dampUnit(g, [xv, .69, zv], [xv, 1.085, zv], dm, 'z', .052);   // 490 mm damper from the frame bracket up to the body bracket
  });
  /* secondary lateral dampers: two, forming a V from the traction centre out to the transom brackets (as in the lateral-damper figure) */
  SG.forEach(s => {
    const dm = mat(P.damp, .4, .5);
    g = comp('lateral_damper', [.3, .8, s * .6]);
    const A = [.10, .80, s * .16], B = [.36, .74, s * .64], at = t => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
    put(g, rbox(.10, .12, .10, .015), fr(), A[0], A[1], A[2]); put(g, rbox(.10, .10, .08, .015), fr(), B[0], B[1] - .03, B[2]);
    dampUnit(g, A, B, dm, 'z', .06);
  });
  /* 5.5 wheelsets (spin): forged wheels with green rim bands, axle running on through the axle boxes */
  AX.forEach(ax => {
    const d = Math.sign(ax); g = comp('wheelset', [d * .5, -.55, 0]);
    const pv = new THREE.Object3D(); pv.userData.id = 'wheelset'; pv.position.set(ax, Y, 0); g.add(pv);
    pc('axle', pv, Cy(.1, 2.3, 28), mat(P.axle, .75, .4), 0, 0, 0, ZR);
    SG.forEach(s => {
      pc('wheel', pv, wheelGeo(s > 0 ? 1 : -1), wheelMat, 0, 0, s * .838);
      [-1, 1].forEach(f => pc('wheel', pv, new THREE.RingGeometry(.40, .475, 64), treadMat, 0, 0, s * .838 + f * .0695));   // painted rim bands on both faces
    });
    spin.push({ obj: pv });
  });
  /* 5.6 discs (spin): on the OUTER face of each wheel, between the wheel and the axle box, on stand-off bosses with a bolt circle */
  SG.forEach(s => {
    g = comp('disc', [0, -.3, s * .5]);
    AX.forEach(ax => {
      const pv = new THREE.Object3D(); pv.userData.id = 'disc'; pv.position.set(ax, Y, s * ZD); g.add(pv);
      put(pv, discGeo, discMat, 0, 0, 0);
      put(pv, new THREE.RingGeometry(.15, .23, 36), discMat, 0, 0, s * -.04);
      for (let k = 0; k < 12; k++) { const a = k * TAU / 12; put(pv, Cy(.014, .075, 8), steel(), Math.cos(a) * .3025, Math.sin(a) * .3025, -s * .037, ZR); put(pv, Cy(.02, .012, 8), steel(), Math.cos(a) * .3025, Math.sin(a) * .3025, s * .022, ZR); }
      spin.push({ obj: pv });
    });
  });
  /* 5.7 calipers (side view of drawing OGA 132984 and plan sheet 40): lever-type unit RZS beside each wheel at axle height. The pad holders straddle the disc 300 mm out from the axle; two lever arms run on to the actuator housing 600 mm out, whose round cylinder cover sits 640 mm from the axle, under the end leg of the side beam; the housing top is the bracket plane 701 mm above the rail */
  SG.forEach(s => {
    const gc = comp('caliper', [0, -.1, s * .6]), gp = comp('brake_pad', [0, -.2, s * .9]), gk = comp('parking_brake', [0, .1, s * 1.2]), gh = comp('brake_hanger', [0, .6, s * .3]);
    AX.forEach(ax => {
      const d = Math.sign(ax), cm = mat(P.cal, .5, .5), XA2 = .60;
      const cg = new THREE.Object3D(); cg.userData.id = 'caliper'; cg.position.set(ax, Y, s * ZD); cg.scale.x = d; gc.add(cg);
      const cp = new THREE.Object3D(); cp.userData.id = 'brake_pad'; cp.position.copy(cg.position); cp.scale.x = d; gp.add(cp);
      const ck = new THREE.Object3D(); ck.userData.id = 'parking_brake'; ck.position.copy(cg.position); ck.scale.x = d; gk.add(ck);
      put(cg, rbox(.40, .35, .17, .04), cm, XA2, .055, s * .115);                                   // actuator housing: 400 mm long, 350 mm high, from the disc plane outwards
      put(cg, Cy(.09, .03, 28), mat(0x5A7DB5, .5, .5), .64, 0, s * .215, ZR); put(cg, Cy(.108, .012, 28), steel(), .64, 0, s * .2, ZR);   // round cylinder cover, 83 mm radius in the drawing, with its flange ring
      for (let k = 0; k < 6; k++) { const a2 = k * TAU / 6; put(cg, Cy(.009, .012, 6), dkm(), .64 + Math.cos(a2) * .1, Math.sin(a2) * .1, s * .228, ZR); }
      put(cg, Cy(.042, .02, 16), steel(), .64, 0, s * .235, ZR); put(cg, Cy(.058, .05, 20), M.rubber, .64, 0, s * .255, ZR);   // breather and end boot
      put(cg, Cy(.02, .04, 10), gold(), .68, .175, s * .12);                                         // air port on top of the housing
      [-1, 1].forEach(f => { put(cg, rbox(.34, .06, .02, .006), cm, .45, 0, f * .068); put(cg, Cy(.018, .05, 8), steel(), .34, 0, f * .068, ZR); });   // the two lever arms from the pad holders to the housing
      put(cg, Cy(.02, .20, 8), steel(), .5, 0, 0, ZR);                                                 // lever pivot pin
      [-1, 1].forEach(f => put(cg, rbox(.13, .27, .008, .002), mat(0x2B2E31, .9, .3), .30, 0, f * .031));   // friction linings either side of the disc
      [-.05, .05].forEach(x => put(cg, Cy(.008, .22, 8), steel(), .30 + x, .1, 0, ZR));              // pad retaining pins
      put(cg, rbox(.22, .028, .03, .006), cm, .52, .20, s * .1); put(cg, Cy(.022, .035, 8), gold(), .62, .20, s * .1);   // slack adjuster with its return screw
      put(cg, rbox(.045, .02, .012, .003), dkm(), .30, -.15, s * .03);                                 // wear indicator tab
      { const hx = ax + d * XA2; put(gh, rbox(.24, .03, .20, .008), cm, hx, .72, s * (ZD + .115)); for (let k = 0; k < 4; k++) pc('brake_hanger', gh, boltGeo, steel(), hx + (k % 2 ? .08 : -.08), .74, s * (ZD + .115) + (k < 2 ? 1 : -1) * .065); }   // bracket plane at 701 mm above the rail
      [-1, 1].forEach(f => put(gh, rbox(.20, .12, .025, .005), cm, ax + d * XA2, .78, s * (ZD + .115 + f * .085)));   // the two brackets up to the end leg of the side beam
      [-1, 1].forEach(f => put(cp, rbox(.15, .30, .022, .005), mat(0x9AA3AD, .6, .5), .30, 0, f * .045));   // pad holders, taller than the body
      if ((d > 0) === (s > 0)) { put(ck, Cy(.05, .12, 16), mat(0x5A7DB5, .5, .5), XA2, -.24, s * .115); put(ck, Cy(.06, .05, 16), M.rubber, XA2, -.32, s * .115); }   // spring-applied parking unit below the housing, one per wheelset on diagonal corners
    });
  });
  /* 5.8 axle boxes: cartridge bearing housing, end cover, control arm with its pivot bush, lift stop */
  SG.forEach(s => {
    g = comp('axlebox', [0, -.75, s * .8]); const gph = s < 0 ? comp('phonic_wheel', [0, -.3, s * 1.9]) : null; const gcv = comp('axlebox_cover', [0, -.4, s * 1.3]), gbr = comp('ctrb_bearing', [0, -.2, -s * .3]), gcp = comp('control_plate', [0, -.3, s * .9]), ga = comp('control_arm', [0, .1, s * .5]), gb = comp('control_bush', [0, -.5, s * .9]), gl = comp('lift_stop', [0, -.3, s * 1.0]);
    AX.forEach(ax => { const d = Math.sign(ax), z = s * SZ;
      put(g, Cy(.158, .20, 32), mat(P.abox, .6, .5), ax, Y, z, ZR); put(g, rbox(.34, .07, .20, .02), mat(P.abox, .6, .5), ax, Y + .16, z);   // housing bore 262 mm with a 27 mm wall, wide spring seat on top (drawing 89002007)
      put(g, new THREE.CylinderGeometry(.166, .166, .19, 32, 1, false, -Math.PI / 2, Math.PI), mat(0x5E6A74, .6, .5), ax, Y, z, ZR);   // lower half of the split housing as its own casting, slightly proud of the upper half and a different tone
      [-1, 1].forEach(k => put(g, rbox(.07, .02, .19, .005), mat(0x5E6A74, .6, .5), ax + k * .16, Y - .005, z));   // its bolting flanges at the split line
      put(g, Cy(.172, .022, 32), mat(P.abox, .6, .5), ax, Y, z + s * .09, ZR); put(g, rbox(.37, .007, .215, .002), dkm(), ax, Y, z);       // front flange and the horizontal split line of the two-part housing (drawing 89002010)
      [-1, 1].forEach(k => { const lx = ax + k * .19;                                                       // clamp lugs with the vertical M16 fit bolts, washers and all-steel lock nuts
        put(g, rbox(.06, .09, .13, .012), mat(P.abox, .6, .5), lx, Y, z); put(g, Cy(.009, .15, 8), steel(), lx, Y, z);
        put(g, Cy(.019, .012, 6), steel(), lx, Y + .076, z); put(g, Cy(.022, .003, 14), steel(), lx, Y + .0675, z); put(g, Cy(.018, .018, 6), steel(), lx, Y - .078, z); put(g, Cy(.022, .003, 14), steel(), lx, Y - .0465, z); });
      [-1, 1].forEach(k => put(gcv, rbox(.012, .06, .006, .002), dkm(), ax + k * .075, Y + .02, s * (SZ + .152)));   // kidney-shaped slots of the front cover (detail C)
      put(gcv, Cy(.115, .05, 24), mat(0x5A6A9A, .6, .35), ax, Y, s * (SZ + .125), ZR); put(gcv, Cy(.07, .03, 20), mat(0x7A86B0, .6, .35), ax, Y, s * (SZ + .15), ZR); bolts(gcv, 'axlebox_cover', ax, Y, s * (SZ + .105), .095, 6, 'z');
      if (gph) { put(gph, phonicGeo, mat(0xB4BBC3, .6, .45), ax, Y, s * (SZ + .06)); put(gph, Cy(.06, .006, 18), steel(), ax, Y, s * (SZ + .087), ZR);   // phonic wheel on the axle end, with its security plate and three M20 screws
        for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + .5; put(gph, Cy(.017, .012, 6), steel(), ax + Math.cos(a) * .04, Y + Math.sin(a) * .04, s * (SZ + .096), ZR); } }
      if (s < 0) { put(gcv, rbox(.065, .075, .012, .003), steel(), ax + d * .07, Y + .07, s * (SZ + .157)); [-1, 1].forEach(k => put(gcv, Cy(.006, .004, 8), dkm(), ax + d * .07 + k * .02, Y + .07, s * (SZ + .165), ZR)); }   // sensor mounting plate (detail C)
      put(gbr, Cy(.115, .05, 24), mat(0xC8CED4, .85, .3), ax, Y, s * (SZ - .125), ZR);
      const arm = put(ga, controlArmGeo(), mat(P.arm, .5, .5), ax, Y, z); arm.scale.x = -d;               // articulated control arm, local +x inward
      [-1, 1].forEach(f => { put(ga, rbox(.26, .05, .006, .02), dkm(), ax - d * .30, Y + .03, z + f * .077); put(ga, rbox(.30, .01, .01, .004), mat(P.arm, .5, .5), ax - d * .30, Y + .064, z + f * .075); put(ga, rbox(.30, .01, .01, .004), mat(P.arm, .5, .5), ax - d * .30, Y - .004, z + f * .075); });   // lightening pocket in each face of the cast arm, with a raised rim
      put(ga, Cy(.14, .03, 28), mat(P.arm, .5, .5), ax, .632, z);                                            // spring seat ring cast on the arm
      put(ga, rbox(.20, .05, .10, .01), mat(P.arm, .5, .5), ax + d * .22, .55, z);                           // outer lug for the primary damper
      put(gb, Cy(.075, .146, 24), gold(), ax - d * .425, Y, z, ZR); put(gb, Cy(.035, .19, 14), steel(), ax - d * .425, Y, z, ZR); put(gb, rbox(.19, .035, .17, .008), mat(P.arm, .5, .5), ax - d * .425, Y - .092, z);   // silent-bloc bush (146 mm long), its shaft and the bottom cover that clamps it
      bolts(gb, 'control_bush', ax - d * .425, Y - .11, z, .07, 4, 'y', .8);
      put(gcp, rbox(.17, .15, .016, .004), steel(), ax - d * .425, Y, z + s * .105); bolts(gcp, 'control_plate', ax - d * .425, Y, z + s * .116, .052, 4, 'z', .8);   // closing plate over the bush housing
      hose(gl, [[ax + d * .20, .82, z], [ax + d * .21, .62, z], [ax + d * .19, .40, z], [ax + d * .03, .30, z]], .013, mat(0xE0C040, .4, .5));   // safety lift-stop hook
    });
  });
  /* 5.9 primary springs: nested outer + inner coil, spring pads, guides, shims and the bump stop on the lower guide */
  SG.forEach(s => {
    const go = comp('primary', [0, .2, s * .5]), gi = comp('primary_inner', [0, .45, s * .5]), gs = comp('spring_pad', [0, .7, s * .5]), gbs = comp('primary_bump', [0, .1, s * .5]);
    AX.forEach(ax => { const z = s * SZ;
      put(go, springOuterGeo, mat(P.spring, .6, .4), ax, .7925, z); put(gi, springInnerGeo, mat(0xE2D468, .6, .4), ax, .7925, z);
      put(gs, Cy(.13, .014, 24), M.rubber, ax, .657, z); put(gs, Cy(.13, .014, 24), M.rubber, ax, .940, z);                // lower spring pad complete and upper GMT spring pad
      put(gs, Cy(.125, .012, 24), mat(P.spring, .5, .5), ax, .645, z); put(gs, Cy(.12, .006, 24), mat(0xE9E4EC, .5, .5), ax, .950, z);   // lower guide and compensating rings
      put(gbs, Cy(.032, .182, 16), steel(), ax, .76, z); put(gbs, new THREE.CylinderGeometry(.034, .034, .034, 16), M.rubber, ax, .855, z);   // central bump stop pin, 182 mm long, with its rubber ring (34 mm gap)
    });
  });
  /* brake pipe network (piping diagram TA46991/11A: cylinder pipe from the car, isolating cock per bogie, T piece, rigid pipe along each side beam, flexible hoses C04 and C05 to the caliper units RZS) */
  const pm = mat(0xB9A27A, .7, .4), PZ = 1.245;
  SG.forEach(s => {
    g = comp('bogie_piping', [0, .9, s * .5]);
    const run = [[-1.62, .865], [-1.08, .865], [-.66, .60], [.66, .60], [1.08, .865], [1.62, .865]];
    for (let i = 0; i < run.length - 1; i++) rod(g, [run[i][0], run[i][1], s * PZ], [run[i + 1][0], run[i + 1][1], s * PZ], .0125, pm, 10);
    run.forEach(([x, y]) => put(g, Cy(.02, .02, 10), pm, x, y, s * PZ, ZR));   // elbows
    [-1.45, -.9, -.4, .4, .9, 1.45].forEach(x => { const yy = Math.abs(x) <= .66 ? .60 : (Math.abs(x) >= 1.08 ? .865 : .60 + (Math.abs(x) - .66) / .42 * .265);   // clips every 500 mm, on the beam face
      put(g, rbox(.03, .04, .018, .004), steel(), x, yy + .005, s * (PZ - .02)); put(g, Cy(.007, .02, 6), dkm(), x, yy + .005, s * (PZ - .032), ZR); });
    rod(g, [0, .60, s * PZ], [0, 1.05, s * PZ], .0125, pm, 10); put(g, Cy(.022, .05, 10), pm, 0, .60, s * PZ);   // riser to the car body connection
    put(g, Cy(.02, .05, 8), M.rubber, 0, 1.075, s * PZ);
    const gc = comp('bc_cock', [0, 1.2, s * .5]);   // bogie brake-cylinder isolating cock, the DIP-monitored cock of faults 2.230 and 2.231
    put(gc, Cy(.03, .09, 12), mat(0xC4312E, .4, .5), 0, .80, s * PZ); put(gc, rbox(.11, .018, .03, .006), mat(0xC4312E, .4, .5), 0, .86, s * PZ); put(gc, Cy(.012, .05, 8), steel(), 0, .86, s * PZ);
    rod(g, [0, .60, s * PZ], [0, .75, s * PZ], .0125, pm, 10);
    const gt = comp('brake_test_point', [1.0, .4, s * .8]);   // test fittings on the pipe near each end
    [-1.62, 1.62].forEach(x => { put(gt, Cy(.012, .05, 8), steel(), x, .90, s * (PZ + .03)); put(gt, Cy(.017, .015, 8), dkm(), x, .93, s * (PZ + .03)); put(gt, Cy(.008, .03, 8), pm, x, .88, s * (PZ + .015), ZR); });
    const gh = comp('brake_hose', [0, .5, s * .7]);
    AX.forEach(ax => { const d = Math.sign(ax); hose(gh, [[d * 1.62, .865, s * PZ], [d * 1.86, .83, s * 1.19], [d * 2.06, .75, s * 1.12], [ax + d * .68, .665, s * (ZD + .12)]], .013); });   // flexible hose from the pipe end to the caliper
  });
  g = comp('earthing', [0, -.5, 1.0]);                                                              // earth-return unit (ERCU) on the +z axle end: round housing, end cap, bolts and a braided cable to the frame
  AX.forEach(ax => { put(g, Cy(.085, .11, 22), mat(0x3A3F46, .5, .5), ax, Y, SZ + .225, ZR); put(g, Cy(.062, .03, 20), steel(), ax, Y, SZ + .295, ZR); bolts(g, 'earthing', ax, Y, SZ + .282, .075, 6, 'z');
    put(g, rbox(.05, .04, .04, .008), steel(), ax - .02, Y + .085, SZ + .225); hose(g, [[ax - .02, Y + .1, SZ + .225], [ax - .08, Y + .3, SZ + .17], [ax - .1, .74, SZ + .09]], .012); });
  g = comp('speed_sensor', [0, -.5, -1.0]);                                                         // WSP speed sensor on the -z axle end, on the plate on the cover, reading the phonic wheel through the cover
  AX.forEach(ax => { const d = Math.sign(ax), sx = ax + d * .07, sy = Y + .07;
    put(g, Cy(.028, .12, 14), mat(0x3A3F46, .5, .5), sx, sy, -(SZ + .225), ZR); put(g, Cy(.036, .012, 6), steel(), sx, sy, -(SZ + .17), ZR); put(g, Cy(.02, .04, 10), mat(0x2B6A68, .4, .5), sx, sy, -(SZ + .3), ZR);
    hose(g, [[sx, sy, -(SZ + .32)], [sx + d * .03, sy + .1, -(SZ + .3)], [sx + d * .08, sy + .26, -(SZ + .18)], [ax + d * .1, .74, -(SZ + .09)]], .01); });
  /* stabiliser (anti-roll) assembly: torsion bar low under the centre in the transom window, bearing housings, levers, links up to the body (1,166 mm span) */
  g = comp('anti_roll', [0, -.4, 0]);
  const ob = mat(0xB7793E, .5, .5);
  rod(g, [0, .40, -.78], [0, .40, .78], .04, mat(0x6F9A66, .5, .5), 14);
  SG.forEach(s => { put(g, rbox(.2, .14, .12, .02), ob, 0, .40, s * .72); put(g, rbox(.1, .04, .2, .01), fr(), 0, .33, s * .72); put(g, Cy(.05, .02, 16), steel(), 0, .40, s * .79, ZR); bolts(g, 'anti_roll', 0, .40, s * .795, .045, 4, 'z', .8); });   // bearing housing, cover plate and fasteners
  SG.forEach(s => {
    const gl = comp('stab_lever', [0, .3, s * .3]);
    rod(gl, [0, .40, s * .583], [0, .62, s * .583], .035, ob, 12); put(gl, Cy(.05, .1, 14), ob, 0, .64, s * .583, [0, 0, Math.PI / 2]);
    const gk = comp('stab_link', [0, .9, s * .3]), zl = s * .583, lm = mat(P.damp, .4, .5);   // 600 mm link, adjustable 590-640, left and right hand threads, from the lever up to a bracket under the car body
    rod(gk, [0, .66, zl], [.03, .80, zl], .016, lm, 10); rod(gk, [.03, .80, zl], [.03, 1.04, zl], .016, lm, 10); rod(gk, [.03, 1.04, zl], [.03, 1.26, zl], .016, lm, 10);
    put(gk, Cy(.026, .09, 6), steel(), .03, .92, zl); [.87, .97].forEach(y => put(gk, Cy(.023, .014, 6), dkm(), .03, y, zl));   // central adjuster and its two lock nuts
    [[0, .66], [.03, 1.26]].forEach(([x, y]) => { put(gk, Cy(.032, .06, 14), M.rubber, x, y, zl, [0, 0, Math.PI / 2]); put(gk, Cy(.012, .11, 8), steel(), x, y, zl, [0, 0, Math.PI / 2]); });
    put(gk, rbox(.09, .05, .12, .01), mat(0x4C5560, .6, .5), .03, 1.3, zl); bolts(gk, 'stab_link', .03, 1.33, zl, .03, 2, 'y');
  });
  SG.forEach(s => {
    g = comp('bump_stop', [0, .7, s * .4]);                                                         // lateral bump stops on top of the transoms
    put(g, rbox(.22, .12, .12, .03), M.rubber, TX, .74, s * .62); put(g, rbox(.26, .03, .16, .01), mat(0x7A838E, .7, .45), TX, .665, s * .62); bolts(g, 'bump_stop', TX, .685, s * .62, .1, 4, 'y', .8);
    const gbp = comp('bumper_plate', [0, .5, s * .6]); put(gbp, rbox(.05, .11, .17, .01), steel(), TX - .165, .74, s * .62); [0, 1, 2].forEach(k => put(gbp, rbox(.006, .09, .15, .002), mat(0xB9A27A, .7, .4), TX - .2 - k * .009, .74, s * .62)); [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => pc('bumper_plate', gbp, boltGeo, steel(), TX - .215, .74 + a * .035, s * .62 + b * .05, [0, 0, Math.PI / 2]));
  });
  SG.forEach(s => {
    g = comp('height_valve', [-.4, .8, s * .5]);                                                    // levelling valve on the beam, white lever and red installation rod to the body
    put(g, rbox(.12, .14, .12, .02), mat(0xC4312E, .4, .5), s * .443, .60, s * .94); put(g, rbox(.2, .02, .04, .005), mat(0xEEEEEE, .1, .6), s * .443, .66, s * .86);
    const gi = comp('install_lever', [-.4, 1.1, s * .5]);
    rod(gi, [s * .443, .64, s * .80], [s * .443, 1.0, s * .80], .012, mat(0xC4312E, .4, .5), 8); put(gi, Cy(.02, .04, 10), steel(), s * .443, .64, s * .80, ZR); put(gi, Cy(.02, .04, 10), steel(), s * .443, 1.0, s * .80, ZR);
  });
  /* frame lifting lugs on the outside of the beam ends */
  SG.forEach(s => {
    g = comp('lifting_lug', [0, 1.2, s * .6]);
    { const x = s > 0 ? .546 : -.47; put(g, rbox(.12, .08, .17, .015), fr(), x, .70, s * 1.29); rod(g, [x, .70, s * 1.22], [x, .70, s * 1.30], .03, fr(), 8); put(g, new THREE.TorusGeometry(.04, .014, 8, 16), steel(), x, 1.098, s * 1.32, [0, Math.PI / 2, 0]); put(g, Cy(.018, .30, 10), steel(), x, .92, s * 1.32); put(g, rbox(.1, .02, .1, .01), fr(), x, .78, s * 1.30); }   // outer lifting eye on a bracket from the side beam, 2,640 mm apart across the bogie, one each side on opposite corners (general arrangement plan, drawing sheet 40)
    put(g, rbox(.12, .30, .06, .01), fr(), -.04, .83, s * .60); put(g, new THREE.TorusGeometry(.035, .013, 8, 16), steel(), -.04, .978, s * .60, [0, Math.PI / 2, 0]);   // inner lifting eye on the transom side bracket, 978 mm above rail, 1,166 mm apart (plan: one each side near the middle)
  });
  /* safety wire ropes: 4 per bogie, the two on each side 740 mm apart (drawing), from a bracket on the beam up to an eye at 1,216 mm above rail */
  SG.forEach(s => {
    g = comp('wire_rope', [0, 1.5, s * .3]);
    [-1, 1].forEach(sx => { const x = sx * .37, z = s * .775;
      put(g, rbox(.1, .04, .1, .01), fr(), x, .67, z);
      hose(g, [[x, .68, z], [x + sx * .05, .86, z + s * .03], [x + sx * .03, 1.05, z], [x, 1.19, z]], .009);
      put(g, rbox(.08, .08, .06, .01), mat(0x4C5560, .6, .5), x, 1.0, z);
      put(g, new THREE.TorusGeometry(.03, .01, 8, 16), steel(), x, 1.216, z, [0, 0, 0]); put(g, Cy(.012, .05, 8), steel(), x, 1.19, z); });
  });
  /* primary vertical dampers beside each axle box, from the arm lug up to the frame */
  SG.forEach(s => {
    g = comp('primary_damper', [0, .35, s * .7]);
    AX.forEach(ax => { const d = Math.sign(ax), x = ax + d * .31, z = s * SZ;
      dampUnit(g, [x, .585, z], [x, .81, z], mat(P.damp, .4, .5), 'x', .042); put(g, rbox(.09, .06, .1, .01), fr(), x, .86, z);
    });
  });
  /* ride-quality accelerometers on the transoms */
  g = comp('bogie_accel', [0, 1.0, 0]);
  [[TX, .2], [-TX, -.35]].forEach(([x, z]) => { put(g, rbox(.1, .06, .1, .015), mat(0x2B4C7E, .4, .5), x, .68, z); [-1, 1].forEach(k => put(g, Cy(.01, .02, 6), steel(), x + k * .04, .72, z)); });
  hose(g, [[TX, .70, .2], [0, .85, -.1], [-TX, .70, -.35]], .008);
  /* hot-box probes on top of the axle boxes */
  SG.forEach(s => {
    g = comp('hot_box', [0, -.6, s * .6]);
    AX.forEach(ax => { put(g, Cy(.014, .09, 8), mat(0xD33F33, .4, .5), ax - .09, Y + .2, s * SZ); put(g, new THREE.BoxGeometry(.06, .02, .04), mat(0xE9ECEF, 0, .6), ax - .09, Y + .17, s * SZ); hose(g, [[ax - .09, Y + .25, s * SZ], [ax - .12, .74, s * (SZ - .04)], [ax - .12, .78, s * (SZ - .06)]], .007); });
  });
  /* cable tray on each side, junction box on one */
  SG.forEach(s => {
    g = comp('bogie_cable', [0, .8, s * .3]);
    hose(g, [[-.9, .88, s * .50], [0, .89, s * .50 + .01], [.9, .88, s * .50]], .014);
    if (s > 0) put(g, rbox(.2, .12, .14, .02), mat(0x4F5B6B, .5, .5), 0, .92, .50);
  });
  /* 5.3 motors + 5.4 gear drives: motor bogie only. One motor per axle (2 per bogie), frame-suspended on the transom, diagonal layout.
     Flexible coupling to a gear unit riding on the axle next to a wheel; reaction rod up to the transom; safety catches under both */
  AX.forEach(ax => {
    if (o.trailer) return;
    const d = Math.sign(ax), mx = ax - d * .372, mz = d * .36, gz = -d * .53, zc = -d * .21;   // plan drawing D-A675UV2-132983: pinion axis 372 mm from the axle (TSA centre distance); motor from the centreline out to 720 mm, coupling beside it, gearbox centred 530 mm to the other side
    const gm = comp('motor', [0, .3, d * .9]), gg = comp('gearbox', [0, .1, -d * .9]), gt = comp('motor_tbox', [0, 1.3, d * .4]), gc = comp('motor_coupling', [0, .2, -d * .5]), gf = comp('motor_fan', [0, .1, d * 1.3]), go = comp('gear_oil', [0, -.3, -d * 1.1]);
    const gtp = comp('tm_pin', [0, -.8, d * .3]); const gme = comp('motor_eye', [0, 1.4, d * .2]);
    const gmb = comp('motor_bush', [d * .4, .9, d * .4]), gmp = comp('motor_pad', [d * .5, -.5, d * .4]), gmc = comp('motor_catch', [0, -.5, d * .6]), grr = comp('reaction_rod', [d * .3, .8, -d * .5]), ggc = comp('gear_catch', [0, -.5, -d * .6]);
    put(gm, rbox(.54, .52, .72, .07), mat(P.motor, .45, .55), mx, Y, mz);                                  // boxy cast stator casing, as in the plan-view drawing
    for (let i = -2; i <= 2; i++) put(gm, rbox(.56, .54, .016, .01), mat(P.motor, .45, .55), mx, Y, mz + i * .125);   // casing ribs
    [-1, 1].forEach(k => { put(gme, new THREE.TorusGeometry(.035, .011, 8, 16), steel(), mx + k * .16, Y + .30, mz, [Math.PI / 2, 0, 0]); put(gme, Cy(.016, .03, 8), steel(), mx + k * .16, Y + .27, mz); });
    { const k = d; put(gm, rbox(.2, .16, .02, .005), mat(0x7B6A8A, .5, .5), mx, Y + .1, mz + k * .365); bolts(gm, 'motor', mx, Y + .1, mz + k * .378, .08, 4, 'z', .8); }   // bolted end covers
    put(gm, rbox(.2, .12, .5, .02), fr(), d * .62, .60, mz);                                             // motor suspension bracket to the transom
    put(gmb, Cy(.05, .22, 18), gold(), d * .62, .60, mz, ZR); put(gmb, Cy(.025, .26, 12), steel(), d * .62, .60, mz, ZR);   // traction-motor suspension bush
    put(gmp, rbox(.1, .08, .2, .01), fr(), d * .50, .32, mz); put(gmp, Cy(.05, .06, 16), gold(), d * .50 + d * .02, .38, mz, [0, 0, Math.PI / 2]); put(gmp, rbox(.1, .08, .12, .01), fr(), mx - d * .18, Y - .24, mz);   // motor suspension pad between motor lug and transom bracket
    put(gmp, rbox(.1, .08, .12, .01), fr(), mx - d * .18, Y - .24, mz + .24);                      // second motor suspension pad (drawing: 4 pads per bogie)
    put(gtp, Cy(.028, .2, 12), steel(), mx - d * .18, Y - .24, mz, ZR); [-1, 1].forEach(k => put(gtp, Cy(.046, .012, 14), steel(), mx - d * .18, Y - .24, mz + k * .106, ZR)); put(gtp, Cy(.006, .07, 6), dkm(), mx - d * .18, Y - .20, mz + .11, [0, 0, Math.PI / 2]);   // motor bracket pin with washers and split pin
    put(gmc, rbox(.34, .03, .34, .01), fr(), mx, Y - .30, mz); [-1, 1].forEach(k => put(gmc, rbox(.04, .06, .3, .01), fr(), mx + k * .15, Y - .26, mz));   // motor safety catch under the motor
    put(gt, rbox(.325, .17, .33, .03), mat(0x8F7A9E, .4, .6), mx, .82, mz - d * .06); [-1, 0, 1].forEach(k => put(gt, Cy(.017, .05, 10), M.rubber, mx + k * .07, .82, mz - d * .06 + d * .19, ZR)); bolts(gt, 'motor_tbox', mx, .91, mz - d * .06, .13, 4, 'y');   // terminal box on top of the stator: three cable glands, four cover screws (plan view of the measurement sheet)
    hose(gt, [[mx, .81, mz + d * .13], [mx + d * .1, .80, mz * .7], [mx + d * .14, .78, 0]], .028);
    put(gm, rbox(.53, .022, .25, .006), mat(P.motor, .45, .55), mx, Y + .27, mz + d * .235); put(gm, rbox(.41, .045, .14, .008), dkm(), mx, Y + .295, mz + d * .235);   // air inlet frame on top of the non-drive end
    for (let k = -3; k <= 3; k++) put(gm, rbox(.40, .01, .012, .003), mat(P.motor, .45, .55), mx, Y + .306, mz + d * .235 + k * .018);   // louvre slats
    put(gm, Cy(.255, .075, 40), mat(P.motor, .45, .55), mx, Y, mz - d * .395, ZR);   // round drive-end bell with its radial air-outlet grille
    for (let k = 0; k < 36; k++) { const a = k * TAU / 36; put(gm, rbox(.035, .012, .01, .002), dkm(), mx + Math.cos(a) * .22, Y + Math.sin(a) * .22, mz - d * .44); gm.children[gm.children.length - 1].rotation.z = a; }
    put(gm, Cy(.09, .02, 24), steel(), mx, Y, mz - d * .445, ZR);   // shaft end and coupling seat
    const cm = mat(0x7A838E, .8, .4), gmt = mat(P.gear, .6, .45);
    put(gc, Cy(.125, .13, 28), cm, mx, Y, zc, ZR);   // flexible gear coupling: sleeve between two bolted flanges and two hubs on the motor and pinion shafts
    [-.075, .075].forEach(dz => { put(gc, Cy(.16, .018, 28), steel(), mx, Y, zc + dz, ZR); put(gc, Cy(.1, .05, 24), cm, mx, Y, zc + dz * 1.9, ZR); });
    for (let k = 0; k < 10; k++) { const a = k * TAU / 10; [-.075, .075].forEach(dz => put(gc, Cy(.011, .028, 6), dkm(), mx + Math.cos(a) * .138, Y + Math.sin(a) * .138, zc + dz, ZR)); }
    put(gc, Cy(.032, .03, 10), gold(), mx, Y + .125, zc);   // grease nipple on the sleeve
    put(gg, Cy(.335, .34, 40), gmt, ax, Y, gz, ZR);                                      // gear case round the axle (TSA024288 cast housing)
    put(gg, Cy(.17, .34, 28), gmt, mx, Y, gz, ZR);                                      // pinion housing
    put(gg, rbox(.37, .32, .34, .06), gmt, (mx + ax) / 2, Y, gz);
    const fl = Math.abs(mx - ax) + .17 + .335, fc = ax - d * ((.372 + .17 - .335) / 2);   // split-line flange of the two housing halves along the shaft plane
    put(gg, rbox(fl, .018, .385, .01), gmt, fc, Y, gz);
    for (let k = 0; k < 9; k++) [-1, 1].forEach(s2 => put(gg, Cy(.011, .014, 6), steel(), fc - fl / 2 + .04 + k * (fl - .08) / 8, Y + .012, gz + s2 * .18));
    put(gg, Cy(.125, .035, 26), mat(0x5D6670, .8, .4), mx, Y, gz + (zc > gz ? .19 : -.19), ZR);   // pinion bearing cap on the coupling side
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8; put(gg, Cy(.009, .014, 6), steel(), mx + Math.cos(a) * .105, Y + Math.sin(a) * .105, gz + .205, ZR); }
    put(gg, Cy(.09, .22, 18), mat(0x5D6670, .8, .4), mx, Y, (gz + zc) / 2, ZR);
    const ry = Y + .27, rx0 = ax - d * .25, rx1 = d * .46;   // reaction rod: lug on the gear case, rod with a rubber eye bush at each end, clevis bracket on the transom
    put(grr, rbox(.08, .1, .12, .012), gmt, rx0, ry - .04, gz);
    rod(grr, [rx0, ry, gz], [rx1, .62, gz], .022, mat(0x4C5560, .6, .5), 10);
    [[rx0, ry], [rx1, .62]].forEach(([x, y]) => { put(grr, Cy(.045, .075, 16), M.rubber, x, y, gz, ZR); put(grr, Cy(.017, .13, 10), steel(), x, y, gz, ZR); put(grr, Cy(.028, .012, 10), steel(), x, y, gz + .07, ZR); });
    [-.045, .045].forEach(dz => put(grr, rbox(.12, .1, .016, .006), fr(), rx1, .66, gz + dz));
    put(grr, rbox(.12, .03, .13, .008), fr(), rx1, .73, gz);
    put(ggc, rbox(.3, .03, .30, .01), fr(), ax - d * .05, Y - .365, gz);                                  // gearbox safety catch
    const nz = mz + d * .375;                                                                         // motor cooling-air inlet at the non-drive end
    put(gf, rbox(.5, .5, .06, .05), mat(P.motor, .45, .55), mx, Y, nz); put(gf, Cy(.17, .02, 24), mat(0x1B2027, .3, .7), mx, Y, nz + d * .04, ZR);
    for (let k = 0; k < 10; k++) { const a = k * TAU / 10; put(gf, new THREE.BoxGeometry(.13, .02, .012), mat(0x3A3F46, .5, .5), mx + Math.cos(a) * .1, Y + Math.sin(a) * .1, nz + d * .055, [0, 0, a]); }
    put(gf, Cy(.03, .02, 8), steel(), mx, Y, nz + d * .06, ZR);
    const gb = comp('motor_bellows', [0, 1.1, d * 1.0]);                                              // cooling-air bellows from the carbody down to the motor inlet
    const bl = put(gb, airBellowsGeo, M.rubber, mx, .77, nz + d * .02); bl.scale.set(.5, .95, .5); put(gb, rbox(.3, .02, .3, .01), mat(0x59626C, .6, .5), mx, .965, nz + d * .02); put(gb, rbox(.26, .03, .26, .01), mat(0x3A3F46, .5, .6), mx, .76, nz + d * .02);
    const gzo = gz + d * .17;                                                                        // gear case: breather, sight glass, drain plug, cover bolts (inboard face)
    put(go, Cy(.015, .1, 8), steel(), ax - .1, Y + .335, gz); put(go, Cy(.03, .03, 10), gold(), ax - .1, Y + .39, gz);
    put(go, Cy(.04, .02, 18), mat(0x9FD3E8, .1, .2), ax + .12, Y - .12, gz - d * .17, ZR); put(go, Cy(.055, .012, 18), dkm(), ax + .12, Y - .12, gz - d * .175, ZR);
    put(go, Cy(.026, .03, 6), dkm(), ax, Y - .335, gz);
    for (let k = 0; k < 16; k++) { const a = k * TAU / 16; put(go, Cy(.012, .014, 6), mat(0x4C5560, .7, .4), ax + Math.cos(a) * .255, Y + Math.sin(a) * .255, gzo, ZR); }
    for (let k = 0; k < 12; k++) { const a = k * TAU / 12 + .13; put(gg, rbox(.13, .012, .05, .003), mat(P.gear, .6, .45), ax + Math.cos(a) * .165, Y + Math.sin(a) * .165, gzo + d * .02, [0, 0, a]); }   // radial stiffening ribs of the cast housing
    put(gg, Cy(.075, .03, 22), mat(0x5D6670, .8, .4), ax, Y, gzo + d * .02, ZR);                  // wheelset-shaft seal cover
    [-1, 1].forEach(k => { put(gg, Cy(.012, .02, 8), steel(), ax + .09, Y + .33, gz + k * .08); put(gg, new THREE.TorusGeometry(.026, .007, 8, 16), steel(), ax + .09, Y + .36, gz + k * .08, [0, Math.PI / 2, 0]); });   // M12 lifting rings
    put(gg, rbox(.1, .055, .005, .002), mat(0xD8DEE6, .8, .35), ax + d * .12, Y - .20, gzo + d * .003);           // gearbox type plate
  });
  /* DTC bogies only: track-to-train signalling beams (Kavach / TCAS RFID reader on both bogies, APC receiver on the front bogie) */
  if (o.dtc) {
    const dd = o.front ? 1 : -1;
    const beam = (id, x, y, len, col) => { const gr = comp(id, [dd * .8, -.6, 0]);
      put(gr, rbox(.16, .09, len, .015), mat(col, .5, .5), dd * x, y, 0); put(gr, rbox(.1, .02, len * .8, .01), mat(0x1B2027, .4, .6), dd * x, y - .055, 0);
      SG.forEach(s => rod(gr, [dd * x, y, s * (len / 2 - .05)], [dd * x, .82, s * .98], .018, mat(0x4C5560, .6, .5), 8));
      return gr; };
    if (o.front) beam('rfid_beam', 1.95, .45, .5, 0x3A6EA5);                                                                 // Kavach RFID reader: leading end only, on the centreline, about 450 mm above rail
    if (o.front) beam('apc_beam', 1.0, .26, 1.1, 0x8D5A2B);
    if (o.front) beam('btm_beam', 1.45, .27, .9, 0x5B7C99);                                                                   // BTM antenna beam (spare list items 1068 and 1088)
  }
  return { comps, spin };
}

/* ───────────────────────── nose geometry (DTC) ───────────────────────── */
const NOSE = { x0: 8.3, L: 3.56 };                        // straight tube ends at x0; front face at x0 + L = 11.86 (GA TS/DTC-9-0-001)
const noseT = x => (x - NOSE.x0) / NOSE.L;                // position along the nose for a point x metres from the coach centre
const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
function pchip(xs, ys, flat0) {                            // monotone cubic through key points
  const n = xs.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
  m[0] = flat0 ? 0 : d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return x => { let i = 0; while (i < n - 2 && x > xs[i + 1]) i++; const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1]; };
}
/* side view of the GA, as (x, height) points: flat recessed roof, raised cab dome, straight slope, vertical front face */
const fromX = (xs, ys) => pchip(xs.map(noseT), ys, true);
const fYT = fromX([8.3, 9.05, 9.2, 9.67, 9.89, 10.07, 10.61, 11.23, 11.86], [3.76, 3.80, 4.12, 4.18, 4.14, 4.02, 3.53, 2.94, 2.36]);
const fYB = fromX([8.3, 10.37, 10.66, 11.0, 11.86], [1.0, 1.0, .68, .61, .60]);                             // skirt below the floor at the front
const fHW = fromX([8.3, 9.2, 10.5, 11.4, 11.86], [1.62, 1.60, 1.52, 1.40, 1.26]);                            // plan view: blunt, wide front
const fBX = fromX([8.3, 9.5, 10.2, 11.0, 11.86], [1.5, 1.95, 2.1, 2.0, 1.7]);                               // upper edge of the blue cheek swoosh, below the side window
const fBL = t => (fBX(t) - (fYT(t) + fYB(t)) / 2) / ((fYT(t) - fYB(t)) / 2);
function nsec(t) {
  const yt = fYT(t), yb = fYB(t);
  return { x: NOSE.x0 + NOSE.L * t, hw: fHW(t), yc: (yt + yb) / 2, hh: (yt - yb) / 2, n: 6.5 - 2.0 * t, yb, yt };
}
const nP = (t, th) => { const s = nsec(t), e = 2 / s.n; return [s.x, s.yc + s.hh * sp(Math.sin(th), e), s.hw * sp(Math.cos(th), e)]; };
const nSide = (t, r, sg) => { const s = nsec(t); return [s.x, s.yc + s.hh * r, sg * s.hw * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(r), s.n)), 1 / s.n)]; };
const nTop = (t, zr) => { const s = nsec(t); return [s.x, s.yc + s.hh * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(zr), s.n)), 1 / s.n), s.hw * zr]; };
function loft(f, nt, np, t0, t1, p0, p1, scale) {
  const pos = [], idx = [];
  for (let i = 0; i <= nt; i++) for (let j = 0; j <= np; j++) {
    const t = t0 + (t1 - t0) * i / nt, p = p0 + (p1 - p0) * j / np, q = f(t, p);
    if (scale && scale !== 1) { const s = nsec(t); q[1] = s.yc + (q[1] - s.yc) * scale; q[2] *= scale; }
    pos.push(q[0], q[1], q[2]);
  }
  for (let i = 0; i < nt; i++) for (let j = 0; j < np; j++) { const a = i * (np + 1) + j, b = a + 1, c = a + np + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function noseCap(t, n) {
  const pos = [], idx = [], s = nsec(t); pos.push(s.x, s.yc, 0);
  for (let j = 0; j <= n; j++) { const q = nP(t, -Math.PI / 2 + TAU * j / n); pos.push(q[0], q[1], q[2]); }
  for (let j = 1; j <= n; j++) idx.push(0, j, j + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/* put a mesh on the nose surface, aligned to it: f(t,p) is the surface function, off pushes outwards, rz spins about the normal */
function orient(m, f, t, p, off, rz) {
  const e = 1e-3, A = new V3(...f(t, p)), dT = new V3(...f(Math.min(1, t + e), p)).sub(new V3(...f(Math.max(0, t - e), p))), dP = new V3(...f(t, p + e)).sub(new V3(...f(t, p - e)));
  const n = new V3().crossVectors(dT, dP).normalize(), s = nsec(t);
  if (n.dot(A.clone().sub(new V3(s.x, s.yc, 0))) < 0) n.negate();
  const x = dP.clone().sub(n.clone().multiplyScalar(dP.dot(n))).normalize(), y = new V3().crossVectors(n, x);
  m.position.copy(A).addScaledVector(n, off || 0); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n)); if (rz) m.rotateZ(rz);
  return m;
}

/* ───────────────────────── identification decals (they redraw when you edit the numbers) ───────────────────────── */
const decals = [];
const HI = "'Noto Sans Devanagari','Nirmala UI','Mangal','Kohinoor Devanagari',sans-serif";
const inkCol = () => state.mode === 'saffron' ? '#FFF6EA' : '#1B2A5C';
const ZONES = { NR: 'उरे', WR: 'परे', CR: 'मरे', SR: 'दरे', ER: 'पूरे' };
const coachNo = n => state.base + n - 1;
const coachCode = () => (state.variant === 'ec' && (state.type === 'MC' || state.type === 'NDTC')) ? (state.type === 'NDTC' ? 'E1' : 'E2') : 'C' + state.pos;
function mkDecal(w, h, draw) { const t = tex(w, h, () => {}); const d = { tex: t, cv: t.image, draw }; decals.push(d); return d; }
function redrawDecals() { decals.forEach(d => { const c = d.cv.getContext('2d'); c.clearRect(0, 0, d.cv.width, d.cv.height); d.draw(c, d.cv.width, d.cv.height); d.tex.needsUpdate = true; }); }
const decalMat = d => new THREE.MeshStandardMaterial({ map: d.tex, transparent: true, roughness: .5, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
const fitText = (c, s, px, maxW, font, x, y) => { c.font = font.replace('#', px); let w = c.measureText(s).width; if (w > maxW) { c.font = font.replace('#', Math.floor(px * maxW / w)); } c.fillText(s, x, y); };
function ledDraw(c, w, h) { c.fillStyle = '#05080C'; c.fillRect(0, 0, w, h); c.fillStyle = '#FFB000'; c.textBaseline = 'middle'; fitText(c, state.trainNo + '  ' + state.dest, 34, w - 36, '700 #px Arial', 18, h / 2 + 2); }
function ledSideDraw(c, w, h) { c.fillStyle = '#05080C'; c.fillRect(0, 0, w, h); c.fillStyle = '#FFB000'; c.textBaseline = 'middle'; fitText(c, coachCode() + '  Vande Bharat', 36, w - 36, '700 #px Arial', 22, h / 2 + 2); }   // as on the real boards: "C6  Vande Bharat"
function zoneDraw(c, w, h) { c.fillStyle = '#26303F'; c.textBaseline = 'middle'; c.font = `700 ${h * .62}px ${HI}`; c.fillText(ZONES[state.zone], 6, h * .52); const x = 12 + c.measureText(ZONES[state.zone]).width; c.font = `600 ${h * .56}px Inter, Arial, sans-serif`; c.fillText(state.zone, x + 8, h * .52); const x2 = x + 16 + c.measureText(state.zone).width; c.font = `600 ${h * .56}px Inter, Arial, sans-serif`; try { c.letterSpacing = '2px'; } catch (e) { } c.fillText(coachNo(state.pos), x2 + 8, h * .52); }
function logoDraw(c, w, h) {                           // "वंदे भारत EXPRESS" word-mark with a swoosh, after the real side logo
  c.textBaseline = 'middle'; c.fillStyle = inkCol(); c.font = `700 ${h * .5}px ${HI}`; c.fillText('वन्दे भारत', 8, h * .38); const tw = c.measureText('वन्दे भारत').width;
  c.lineWidth = h * .075; c.lineCap = 'round'; c.strokeStyle = '#D9382B'; c.beginPath(); c.moveTo(6, h * .74); c.quadraticCurveTo(tw * .6, h * .98, tw + 8, h * .5); c.stroke();
  c.strokeStyle = inkCol(); c.beginPath(); c.moveTo(6, h * .8); c.quadraticCurveTo(tw * .6, h * 1.04, tw + 12, h * .56); c.stroke();
  c.fillStyle = inkCol(); c.font = `700 ${h * .2}px Inter, Arial, sans-serif`; try { c.letterSpacing = (h * .05) + 'px'; } catch (e) { } c.fillText('EXPRESS', tw * .36, h * .84);
}
function irDraw(c, w, h) { c.fillStyle = inkCol(); c.textBaseline = 'middle'; try { c.letterSpacing = (h * .16) + 'px'; } catch (e) { } fitText(c, 'INDIAN RAILWAYS', h * .8, w - 10, '700 #px Inter, Arial, sans-serif', 4, h * .5); }

/* ───────────────────────── main coach ───────────────────────── */
let coachGroup, oheRoot, oheParts = [], ohePicks = [], pan = null, seatParts = {};
function clearCoach() {
  parts.length = 0; picks.length = 0; spinners.length = 0; fans.length = 0; decals.length = 0; lamps.length = 0; lights.length = 0; glows.length = 0; flashRefs.length = 0; markerRefs.mats.length = 0; markerRefs.glows.length = 0; pan = null; seatParts = {}; edgesBuilt = false;
  while (coachGroup.children.length) { const o = coachGroup.children[coachGroup.children.length - 1]; coachGroup.remove(o); o.traverse(m => { if (m.geometry) m.geometry.dispose(); }); }
}
/* DTC saloon, TS/DTC-9-0-001: [x of the seat pair or triple, z of each seat] */
// Chair-car seat plan from drawing TS/DTC-6-1-001 (ARRGT. OF SEATS): rows as [x, [z of each seat]].
// DTC 44 seats, MC and TC 78. Three-seat side at +z, two-seat side at -z, aisle between them.
const SEAT_3 = [1.265, .765, .265], SEAT_2 = [-.76, -1.26], SEAT_END = [1.265, .765];
const DTC_SEATS = [[2.745, SEAT_END], [1.775, SEAT_3], [.805, SEAT_3], [-.165, SEAT_3], [-1.135, SEAT_3], [-2.81, SEAT_3], [-3.775, SEAT_3], [-4.745, SEAT_3], [-5.715, [1.265]]]
  .concat([2.745, 1.775, .805, -.165, -1.135, -2.81, -3.775, -4.745, -5.715, -6.67].map(x => [x, SEAT_2]));
const MC_SEATS = [];
for (let i = 0; i < 8; i++) [-6.935 + i * .94, 7.635 - i * .94].forEach(x => MC_SEATS.push([x, i ? SEAT_3 : SEAT_END], [x, SEAT_2]));
const EC_X = Array.from({ length: 13 }, (_, i) => -6.443 + i * 1.141), EC_Z = [-1.18, -.575, .575, 1.18];   // TS/NDTC/EC-9-0-001: 52 seats, 2+2, 550 aisle
const tableX = isD => isD ? -1.97 : .35;                                         // snack tables: seats on both sides face them
function buildCoach(type) {
  const isD = type === 'DTC', isT = type === 'TC', isM = type === 'MC', isN = type === 'NDTC';
  const XF = isD ? NOSE.x0 : 11.55, ends = isD ? [-1] : [-1, 1];
  const dk = (c, m = .6, r = .5) => std(c, m, r), add = addMesh, SIDES = [1, -1];
  const ledD = mkDecal(512, 64, ledDraw), ledS = mkDecal(512, 64, ledSideDraw), zoneD = mkDecal(640, 64, zoneDraw), logoD = mkDecal(720, 150, logoDraw), irD = mkDecal(900, 60, irDraw);
  let g;

  /* ── L1 roof ── */
  g = newPart('roof_skin', [0, 5.0, 0]);
  const RX = isD ? [-9.94, 5.9] : isT ? [-5.75, 9.9] : [-9.9, 9.9], WELL = 1.4;                          // roof-mounted AC units sit in recessed wells (GA)
  const roofRun = (a, b) => { let x = a; RX.filter(c => c > a && c + WELL < b).forEach(c => { add(g, exX(roofShape(), x, c - WELL - x), M.roof); add(g, exX(roofShape(.15), c - WELL, 2 * WELL), M.roof);
    [c - WELL - .02, c + WELL].forEach(px => { const w = roofShape(); w.holes = []; add(g, exX(w, px, .02), M.roof); }); x = c + WELL; }); add(g, exX(roofShape(), x, b - x), M.roof); };
  if (isT) { roofRun(-7.2, 11.55); [[-4.3, 8.5]].forEach(([a, b]) => SIDES.forEach(s => add(g, new THREE.BoxGeometry(b - a, .03, .035), M.steel, (a + b) / 2, 3.625, s * 1.375))); }
  else if (isD) { roofRun(-11.55, 4.5); add(g, exX(roofShape(.15), 4.5, XF - 4.5), M.roof); const w = roofShape(); w.holes = []; add(g, exX(w, 4.48, .02), M.roof); SIDES.forEach(s => add(g, new THREE.BoxGeometry(XF + 11.2, .03, .035), M.steel, (XF - 11.4) / 2, 3.625, s * 1.375)); }
  else { roofRun(-11.55, XF); SIDES.forEach(s => add(g, new THREE.BoxGeometry(XF + 11.2, .03, .035), M.steel, (XF - 11.4) / 2, 3.625, s * 1.375)); }
  g = newPart('antenna', [0, 6.6, 0]);
  const ax = isT ? 8 : 0;                                    // aerials sit clear of the roof unit and pantograph
  add(g, new THREE.CylinderGeometry(.03, .13, .1, 4), dk(0xE5E8EB, .3, .4), ax - 6.2, 4.11, 0, [0, Math.PI / 4, 0]);     // GPS / Wi-Fi fin
  add(g, new THREE.SphereGeometry(.09, 12, 8, 0, TAU, 0, Math.PI / 2), dk(0xD6DADF, .3, .4), ax - 5.6, 4.06, .3);
  add(g, new THREE.CylinderGeometry(.03, .13, .1, 4), dk(0xE5E8EB, .3, .4), ax - 4.9, 4.11, -.35, [0, -Math.PI / 5, 0]);
  add(g, new THREE.CylinderGeometry(.008, .012, .38, 8), dk(0x20252B, .4, .5), ax - 5.2, 4.2, -.45);
  g = newPart('roof_frame', [0, 4.2, 0]);
  for (let x = -10.8; x <= Math.min(10.81, XF - .5); x += 1.8) if (!(isT && x < -7.2)) add(g, new THREE.BoxGeometry(.08, .10, 2.7), std(0x7C8793, .7, .5), x, 3.58, 0);
  g = newPart('rmpu', [0, 6.4, 0]);
  RX.forEach(rx => {
    add(g, rbox(2.55, .3, 1.9, .1, .03), std(0xC9CED4, .5, .45), rx, 3.845, 0);
    add(g, rbox(2.57, .03, 1.92, .08, .01), std(0x8D959E, .5, .5), rx, 3.995, 0);
    [-.45, .45].forEach(z => { const f = add(g, new THREE.CylinderGeometry(.3, .3, .02, 28), std(0x3B4047, .6, .5), rx + .35, 4.015, z); f.userData.fan = true; fans.push(f); for (let b = 0; b < 4; b++) add(g, new THREE.BoxGeometry(.54, .012, .07), std(0x2A2E33, .4, .6), rx + .35, 4.025, z, [0, b * Math.PI / 4, 0]); });
  });
  if (isD) { add(g, rbox(1.17, .34, 1.3, .04, .02), std(0xC9CED4, .5, .45), 8.23, 3.91, 0); for (let i = 0; i < 8; i++) add(g, new THREE.BoxGeometry(.03, .1, 1.32), std(0x4B535B, .5, .5), 7.72 + i * .06, 4.02, 0); }   // cab AC unit
  g = newPart('roof_inlet', [0, 5.9, 0]);
  RX.forEach(rx => { for (let i = 0; i < 9; i++) add(g, new THREE.BoxGeometry(.03, .02, 1.5), std(0x4B535B, .5, .5), rx - 1.05 + i * .09, 4.02, 0); });
  add(g, new THREE.SphereGeometry(.09, 12, 8), new THREE.MeshBasicMaterial({ color: C(0xFF3B30) }), isT ? -4.6 : -8.6, 4.12, .5);
  g = newPart('roof_cable', [0, 5.5, 0]);
  [-5.2, 5.2].forEach(x => { if ((isD && x > 0) || (isT && x < 0)) return; add(g, new THREE.CylinderGeometry(.04, .04, 5.5, 10), M.rubber, x, 4.12, .75, [0, 0, Math.PI / 2]); });

  if (isT) {
    g = newPart('low_roof', [0, 5.6, 0]);
    add(g, exX(roofShape(.08), -11.55, 4.35), M.roof);
    const lip = roofShape(); lip.holes = []; add(g, exX(lip, -7.22, .02), M.roof);
    add(g, rbox(4.2, .07, .55, .03), dk(0xB4BBC2, .7, .4), -9.3, 3.5, 0);
    g = newPart('pantograph', [0, 7.4, 0]); g.userData.id = 'pantograph';
    const y0 = 4.2, A = new V3(-.55, y0, 0), L = 1.35, mx = dk(0xB6BDC5, .85, .35), blk = dk(0x20252B, .5, .5), ins = new THREE.MeshStandardMaterial({ color: C(0x9A5B2E), metalness: .1, roughness: .35 });
    [-.2, .2].forEach(z => add(g, new THREE.BoxGeometry(1.8, .07, .09), blk, -.2, y0 - .05, z)); add(g, new THREE.BoxGeometry(.12, .07, .49), blk, -1.05, y0 - .05, 0); add(g, new THREE.BoxGeometry(.12, .07, .49), blk, .62, y0 - .05, 0); [-.42, .02].forEach(x => add(g, new THREE.BoxGeometry(.14, .07, 1.02), blk, x, y0 - .06, 0));
    [[-.42, -.44], [-.42, .44], [.02, -.44], [.02, .44]].forEach(([x, z]) => { add(g, new THREE.CylinderGeometry(.075, .09, .3, 10), ins, x, y0 - .22, z); for (let k = 0; k < 3; k++) add(g, new THREE.CylinderGeometry(.115, .115, .015, 14), ins, x, y0 - .30 + k * .08, z); });
    add(g, new THREE.CylinderGeometry(.11, .11, .26, 14), dk(0x3A6EA5, .5, .5), -.55, y0 + .08, .25, [Math.PI / 2, 0, 0]);      // raising air bag
    const lower = add(g, new THREE.BoxGeometry(1, .09, .16), mx, 0, 0, 0), upper = add(g, new THREE.BoxGeometry(1, .06, .09), mx, 0, 0, 0), knee = add(g, new THREE.CylinderGeometry(.07, .07, .22, 14), blk, 0, 0, 0, [Math.PI / 2, 0, 0]);
    const rod = add(g, new THREE.BoxGeometry(1, .025, .025), mx, 0, 0, 0);
    const headG = new THREE.Group(); headG.userData.id = 'pantograph'; g.add(headG);
    add(headG, new THREE.BoxGeometry(.1, .04, 1.95), mx, 0, 0, 0);
    [-.44, .44].forEach(z => add(headG, new THREE.BoxGeometry(.06, .028, .84), dk(0x15181C, .2, .8), 0, .034, z));
    [-1, 1].forEach(s => add(headG, new THREE.BoxGeometry(.06, .03, .22), mx, 0, .01, s * 1.04, [s * .5, 0, 0]));
    const limb = (m, p0, p1) => { m.position.set((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, 0); m.scale.x = p0.distanceTo(p1); m.rotation.z = Math.atan2(p1.y - p0.y, p1.x - p0.x); };
    /* pantograph details (manual of model WBL22.03): shunts, damper, guide bar, buffers, ADD, ORD, air tubes, HV hook-up */
    const cuM = new THREE.MeshStandardMaterial({ color: C(0xB4623A), metalness: .8, roughness: .4 }), grn = dk(0x22A04B, .1, .5), blu = dk(0x2F7BE0, .1, .5), wht = dk(0xF2F2F2, .1, .5), grey = dk(0x4A525B, .5, .45), hose = dk(0xD8D2BE, .1, .6);
    const dyn = [];                                                          // thin bars that follow the frame: [mesh, fn(A,K,H) -> [p0, p1]]
    const bar = (gg, geo, mat, z, fn) => { const m = add(gg, geo, mat, 0, 0, z); m.userData.z = z; dyn.push([m, fn]); return m; };
    const at = (a, b, t) => new V3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 0);
    g = newPart('panto_shunts', [0, 7.4, 0]);
    [-.3, .3].forEach(z => { const geo = new THREE.BoxGeometry(1, .03, .05); bar(g, geo, cuM, z, (A, K, H) => [new V3(A.x - .15, A.y + .03, 0), at(A, K, .14)]); bar(g, geo, cuM, z, (A, K, H) => [at(A, K, .8), at(K, H, .14)]); bar(g, geo, cuM, z, (A, K, H) => [at(K, H, .8), new V3(H.x, H.y - .01, 0)]); });
    g = newPart('panto_damper', [0, 7.4, 0]);
    bar(g, new THREE.BoxGeometry(1, .07, .07), grey, -.32, (A, K, H) => { const p1 = at(A, K, .5), p0 = new V3(A.x + .65, A.y + .03, 0); return [p0, at(p0, p1, .55)]; });
    bar(g, new THREE.BoxGeometry(1, .03, .03), mx, -.32, (A, K, H) => { const p1 = at(A, K, .5), p0 = new V3(A.x + .65, A.y + .03, 0); return [at(p0, p1, .55), p1]; });
    g = newPart('panto_guide', [0, 7.4, 0]);
    bar(g, new THREE.BoxGeometry(1, .04, .04), mx, .24, (A, K, H) => [new V3(A.x - .2, A.y + .04, 0), at(K, H, .3)]);
    add(g, new THREE.CylinderGeometry(.12, .12, .05, 18), grey, A.x, A.y + .02, 0, [Math.PI / 2, 0, 0]);
    [-.17, .17].forEach(z => add(g, new THREE.CylinderGeometry(.05, .05, .07, 12), blk, A.x, A.y + .02, z, [Math.PI / 2, 0, 0]));
    g = newPart('panto_buffer', [0, 7.4, 0]);
    [-.3, .3].forEach(z => { add(g, new THREE.CylinderGeometry(.05, .06, .09, 12), M.rubber, .62, y0 + .04, z); add(g, new THREE.CylinderGeometry(.03, .03, .06, 8), grey, .62, y0 + .1, z); });
    add(g, new THREE.CylinderGeometry(.04, .04, .12, 8), grey, -.2, y0 + .06, -.36);
    g = newPart('panto_add', [0, 7.4, 0]);
    add(g, new THREE.BoxGeometry(.2, .12, .16), grey, -.95, y0 + .06, .3); add(g, new THREE.CylinderGeometry(.03, .045, .09, 10), blk, -.95, y0 + .16, .3); add(g, new THREE.CylinderGeometry(.025, .025, .08, 8), mx, -.82, y0 + .08, .3, [0, 0, Math.PI / 2]);
    const gh = new THREE.BoxGeometry(1, .02, .02);
    bar(g, gh, grn, .1, (A, K, H) => [new V3(A.x - .1, A.y + .06, 0), K]); bar(g, gh, grn, .1, (A, K, H) => [K, new V3(H.x, H.y - .01, 0)]);
    g = newPart('panto_ord', [0, 7.4, 0]);
    add(g, new THREE.BoxGeometry(.16, .1, .12), grey, .22, y0 + .05, .36); add(g, new THREE.CylinderGeometry(.025, .025, .1, 8), mx, .22, y0 + .15, .36);
    bar(g, new THREE.BoxGeometry(1, .06, .07), blk, .3, (A, K, H) => { const c = at(A, K, .4); return [new V3(c.x - .05, c.y, 0), new V3(c.x + .05, c.y + .01, 0)]; });
    bar(g, new THREE.BoxGeometry(1, .03, .03), mx, .3, (A, K, H) => { const c = at(A, K, .4); return [new V3(c.x, c.y, 0), new V3(c.x + .02, c.y - .09, 0)]; });
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(.22, y0 + .1, .36), new V3(.1, y0 + .02, .5), new V3(-.5, 4.1, .5), new V3(-1.0, y0 - .02, .12)]), 20, .012, 6, false), blu, 0, 0, 0);
    g = newPart('panto_air', [0, 7.4, 0]);
    [[wht, -.04], [grn, .02], [blu, .08]].forEach(([m, z]) => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(-.95, y0 - .04, z), new V3(-1.2, y0 - .1, z), new V3(-2.2, 4.0, z), new V3(-2.35, 3.8, z)]), 24, .014, 6, false), m, 0, 0, 0));
    add(g, new THREE.CylinderGeometry(.045, .045, 1.0, 12), hose, -1.7, 4.05, .02, [0, 0, Math.PI / 2 - .06]); [-2.2, -1.2].forEach(x => add(g, new THREE.CylinderGeometry(.06, .06, .05, 12), grey, x, x < -2 ? 3.99 : 4.1, .02, [0, 0, Math.PI / 2]));
    add(g, new THREE.CylinderGeometry(.09, .09, .03, 14), grey, -2.35, 3.8, .02);
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(-.5, y0 + .1, .25), new V3(-.7, y0 + .02, .22), new V3(-.95, y0 - .04, .08)]), 12, .01, 6, false), wht, 0, 0, 0);
    g = newPart('panto_hv', [0, 7.4, 0]);
    add(g, new THREE.BoxGeometry(.18, .02, .16), cuM, -.72, y0 + .005, .25); add(g, new THREE.CylinderGeometry(.045, .045, .09, 12), cuM, -.72, y0 + .06, .25);
    [[-.78, .2], [-.66, .3]].forEach(([x, z]) => add(g, new THREE.CylinderGeometry(.014, .014, .05, 6), grey, x, y0 + .03, z));
    pan = { k: 1, set(k) { const a = .16 + .68 * k, b = .12 + .3 * k, K = new V3(A.x + L * Math.cos(a), A.y + L * Math.sin(a), 0), H = new V3(K.x - L * Math.cos(b), K.y + L * Math.sin(b), 0); limb(lower, A, K); limb(upper, K, H); knee.position.copy(K); headG.position.set(H.x, H.y + .03, 0); limb(rod, new V3(A.x + .2, A.y + .02, 0), new V3(H.x, H.y - .06, 0)); rod.position.z = -.22; dyn.forEach(([m, fn]) => { const q = fn(A, K, H); limb(m, q[0], q[1]); m.position.z = m.userData.z; }); this.k = k; } };
    pan.set(state.panto ? 1 : 0);
    /* the pantograph is built about its own origin, then set at its place on the roof with the knee towards the coach end */
    ['pantograph', 'panto_shunts', 'panto_damper', 'panto_guide', 'panto_buffer', 'panto_add', 'panto_ord', 'panto_air', 'panto_hv'].forEach(id => {
      const pg = parts.find(p => p.id === id).g, inner = new THREE.Group(); inner.userData.id = id;
      while (pg.children.length) inner.add(pg.children[0]);
      inner.position.set(-8.6, -.22, 0); inner.rotation.y = Math.PI; pg.add(inner);
    });
    /* HT equipment from TS/TC-7-2-001, placed against the pantograph feet; positions checked with the side view in TS/TC-9-0-001 */
    const RY = 3.72, sheds = (gg, x, z, y, h, r, n, m) => { add(gg, new THREE.CylinderGeometry(r * .55, r * .62, h, 14), m, x, y + h / 2, z); for (let k = 0; k < n; k++) add(gg, new THREE.CylinderGeometry(r, r, .016, 18), m, x, y + h * (k + .7) / (n + .4), z); };
    const plate = (gg, x, z, w, d) => add(gg, new THREE.BoxGeometry(w, .04, d), dk(0x8E96A0, .7, .45), x, RY - .02, z);
    const cap = (gg, x, z, y, r) => { add(gg, new THREE.CylinderGeometry(r, r, .06, 18), dk(0xB9BEC4, .75, .35), x, y + .03, z); add(gg, new THREE.SphereGeometry(.035, 10, 8), mx, x, y + .075, z); };
    g = newPart('vcb', [0, 6.2, 0]);
    [[-10.68, -.17, .39, .72, -.23], [-10.0, .37, .74, .56, .37]].forEach(([x, z, w, d, pz]) => { plate(g, x, pz, w, d); add(g, new THREE.CylinderGeometry(.17, .17, .06, 24), blk, x, RY + .03, z); sheds(g, x, z, RY + .06, .36, .15, 5, ins); cap(g, x, z, RY + .42, .12); });
    g = newPart('surge_arrester', [0, 6.0, 0]);
    [[-9.83, -.44, .34, 7], [-9.09, .39, .26, 5]].forEach(([x, z, h, n]) => { plate(g, x, z, .2, .2); sheds(g, x, z, RY, h, .075, n, dk(0x8F959C, .1, .5)); cap(g, x, z, RY + h, .05); });
    g = newPart('roof_pt', [0, 6.2, 0]);
    plate(g, -10.26, -.45, .22, .3); sheds(g, -10.26, -.45, RY, .32, .1, 5, ins); cap(g, -10.26, -.45, RY + .32, .08);              // potential transformer
    add(g, new THREE.BoxGeometry(.09, .26, .13), blk, -9.22, RY + .13, -.54); add(g, new THREE.BoxGeometry(.1, .09, .2), dk(0xB9BEC4, .6, .4), -9.22, RY + .3, -.54);      // current transformer
    g = newPart('roof_isolator', [0, 6.0, 0]);
    plate(g, -10.0, .66, .42, .14); [-10.15, -9.85].forEach(x => sheds(g, x, .66, RY, .15, .045, 3, ins));
    add(g, new THREE.BoxGeometry(.36, .06, .08), dk(0x9AA2AC, .75, .4), -10.0, RY + .19, .66); add(g, new THREE.CylinderGeometry(.01, .01, .34, 8), dk(0xC4302B, .3, .5), -9.8, RY + .15, .78, [Math.PI / 2 - .25, 0, 0]);
    g = parts.find(p => p.id === 'roof_cable').g;
    [[-10.26, .01], [-9.67, .57]].forEach(([x, z]) => { plate(g, x, z, .17, .22); sheds(g, x, z, RY, .22, .065, 4, ins); cap(g, x, z, RY + .22, .045); });   // foot insulators
    add(g, new THREE.CylinderGeometry(.13, .13, .04, 24), dk(0x7C8793, .8, .35), -8.96, RY, .77);                                     // cable entry to the transformer
    const cab = (pts, r) => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(...p))), 24, r || .018, 8, false), M.rubber, 0, 0, 0);
    cab([[-7.88, 4.02, -.25], [-8.3, 4.14, -.52], [-8.8, 4.12, -.54], [-9.22, 4.1, -.54], [-9.55, 4.18, -.5], [-9.83, RY + .42, -.44]]);
    cab([[-9.83, RY + .42, -.44], [-10.1, 4.14, -.2], [-10.26, RY + .3, .01]]); cab([[-10.26, RY + .3, .01], [-10.45, 4.16, -.1], [-10.68, RY + .49, -.17]]);
    cab([[-10.26, RY + .3, .01], [-10.15, 4.16, .2], [-10.0, RY + .49, .37]]); cab([[-10.0, RY + .49, .37], [-9.5, 4.14, .4], [-9.09, RY + .33, .39]]);
    cab([[-10.0, RY + .49, .37], [-9.85, 4.1, .52], [-9.67, RY + .3, .57]]); cab([[-9.67, RY + .3, .57], [-9.3, 3.96, .72], [-8.96, RY + .05, .77]], .03);
    cab([[-10.26, RY + .3, .01], [-10.3, 4.1, -.25], [-10.26, RY + .39, -.45]]); cab([[-10.68, RY + .49, -.17], [-10.95, 4.06, 0], [-11.1, 3.82, .09]], .03);
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 70 }, (_, i) => new V3(-11.1 - i * .0065, 3.82 + .05 * Math.sin(i * .63), .09 + .05 * Math.cos(i * .63)))), 140, .012, 6, false), M.rubber, 0, 0, 0);   // coiled HT jumper
    /* the OHE masts now belong to the scrolling scenery (see buildTrack) */
  }

  /* ── L2 shell ── */
  g = newPart('shell', [0, 3.4, 0]);
  /* window openings. DTC (GA TS/DTC-9-0-001): five wide ones, a narrow one at each end of the saloon and a small square one near the cab */
  const WIN = (isD ? [[-8.95, .6], [-6.86, 1.5], [-4.9, 1.5], [-2.94, 1.5], [-.98, 1.5], [.98, 1.5], [2.5, .6], [5.93, .65]] : [0, 1, 2, 3, 4, 5, 6, 7].map(i => [-6.86 + i * 1.96, 1.5]));
  const WX = WIN.filter(w => w[1] > 1).map(w => w[0]);
  let sx = -11.55;
  WIN.forEach(([x, w]) => { add(g, exX(tubeShape(1.0, 3.6), sx, x - w / 2 - sx), M.white); add(g, exX(tubeShape(1.0, 2.05), x - w / 2, w), M.white); add(g, exX(tubeShape(2.95, 3.6), x - w / 2, w), M.white); sx = x + w / 2; });
  add(g, exX(tubeShape(1.0, 3.6), sx, (isD ? NOSE.x0 : 11.55) - sx), M.white);
  const bl = XF + 11.55, bc = (XF - 11.55) / 2, dX = isD ? [-10.73, 4.04] : [-10.73, 10.73];
  SIDES.forEach(s => {
    add(g, new THREE.BoxGeometry(bl, .07, .008), M.pin, bc, 1.5, s * 1.6245);
    add(g, new THREE.BoxGeometry(bl, .26, .008), M.blue, bc, 1.2, s * 1.6);
    add(g, new THREE.BoxGeometry(bl, .09, .008), M.pin, bc, 3.02, s * 1.6245);
    add(g, new THREE.BoxGeometry(bl, .03, .01), M.pin, bc, 1.07, s * 1.6245);
    add(g, new THREE.BoxGeometry(bl, .13, .008), M.blue, bc, 3.52, s * 1.6215);
    dX.forEach(x => add(g, new THREE.BoxGeometry(1.5, 2.3, .008), M.door, x, 2.38, s * 1.6245));
  });
  g = newPart('windows', [0, 3.4, 0.9]); const gW = g; g = newPart('windows', [0, 3.4, -0.9]); const gW2 = g;
  [[gW, 1], [gW2, -1]].forEach(([gr, s]) => {
    WIN.forEach(([x, w]) => {
      [[w + .08, .04, 0, .47], [w + .08, .04, 0, -.47], [.04, .98, w / 2 + .02, 0], [.04, .98, -w / 2 - .02, 0]].forEach(([bw, bh, dx, dy]) => add(gr, new THREE.BoxGeometry(bw, bh, .03), M.rubber, x + dx, 2.5 + dy, s * 1.606, null, { noShadow: true }));   // gasket frame: the saloon shows through the glass
      add(gr, new THREE.BoxGeometry(w, .9, .03), M.glass, x, 2.5, s * 1.622, null, { noShadow: true });
      add(gr, new THREE.BoxGeometry(w + .02, .02, .04), std(0x9AA3AD, .8, .3), x, 1.99, s * 1.622);
      add(gr, new THREE.BoxGeometry(w + .02, .02, .04), std(0x9AA3AD, .8, .3), x, 2.97, s * 1.622);
    });
  });
  const dA = newPart('doors', [0, 3.4, 1.4]), dB = newPart('doors', [0, 3.4, -1.4]);
  [[dA, 1], [dB, -1]].forEach(([gr, s]) => dX.forEach(x => {
    add(gr, new THREE.BoxGeometry(1.06, 2.04, .04), std(0x1C2530, .6, .5), x, 2.34, s * 1.6);
    add(gr, new THREE.BoxGeometry(1.0, 1.98, .05), M.door, x, 2.34, s * 1.625);
    const pane = (w, h, d, r, mat, y, z) => { const geo = new THREE.ExtrudeGeometry(rrectShape(w, h, r), { depth: d, bevelEnabled: false, curveSegments: 8 }); geo.translate(0, 0, -d / 2); add(gr, geo, mat, x, y, z, null, { noShadow: true }); };
    pane(.47, .85, .052, .12, M.rubber, 2.66, s * 1.628); pane(.39, .77, .056, .09, M.glass, 2.66, s * 1.632);             // one leaf, one window (side views of the GA drawings)
    add(gr, new THREE.BoxGeometry(.04, .24, .06), M.steel, x + .36, 2.2, s * 1.64);
    add(gr, new THREE.BoxGeometry(.86, .05, .26), std(0x6C757F, .7, .45), x, 1.3, s * 1.72);
    add(gr, new THREE.BoxGeometry(.8, .012, .18), new THREE.MeshBasicMaterial({ color: C(0xFFF2C8) }), x, 1.34, s * 1.74, null, { noShadow: true });
    add(gr, new THREE.CylinderGeometry(.018, .018, 1.0, 8), M.steel, x + .62, 1.9, s * 1.68);
  }));
  if (isM) {
    const tA = newPart('tm_duct', [0, 3.4, .5]), tB = newPart('tm_duct', [0, 3.4, -.5]);
    [[tA, 1], [tB, -1]].forEach(([gr, s]) => [-7.45, 7.45].forEach(x => {
      add(gr, new THREE.BoxGeometry(.6, .26, .03), std(0x20373A, .5, .5), x, 3.2, s * 1.635);
      for (let i = 0; i < 5; i++) add(gr, new THREE.BoxGeometry(.58, .015, .045), std(0x6E7B80, .6, .45), x, 3.1 + i * .05, s * 1.64);
      add(gr, new THREE.BoxGeometry(.5, 1.9, .07), std(0x5E8F8B, .5, .5), x, 2.1, s * 1.5);
      const fx = x < 0 ? -7.6 : 8.1;                                                                     // duct / filter box, TS/MC-9-0-001
      add(gr, rbox(.86, .37, .2, .03), std(0x7C8E96, .55, .45), fx, 1.58, s * 1.43);
      [[1, 1], [1, -1]].forEach(([, d]) => add(gr, new THREE.BoxGeometry(.9, .022, .02), std(0x2F3A40, .5, .5), fx, 1.58, s * 1.54, [0, 0, d * .4]));
      const path = new THREE.CatmullRomCurve3([new V3(fx, 1.4, s * 1.4), new V3((fx + x) / 2, 1.05, s * 1.22), new V3(x, .74, s * .95)]);
      add(gr, new THREE.TubeGeometry(path, 20, .085, 14, false), M.rubber, 0, 0, 0);
      for (let i = 1; i < 10; i++) { const t = i / 10, r = add(gr, new THREE.TorusGeometry(.09, .018, 8, 18), M.rubber, 0, 0, 0); r.position.copy(path.getPointAt(t)); r.quaternion.setFromUnitVectors(new V3(0, 0, 1), path.getTangentAt(t)); }
    }));
  }
  ends.forEach(e => {
    g = newPart('end_wall', [e * 0.9, 3.0, 0]);
    add(g, new THREE.BoxGeometry(.22, .30, 3.0), std(0x59626C, .6, .5), e * 11.45, 1.15, 0);
    add(g, new THREE.BoxGeometry(.06, 1.954, 1.115), std(0x39414A, .6, .5), e * 11.5, 2.30, 0);
    g = newPart('gangway', [e * 1.6, 3.2, 0]);
    for (let i = 0; i < 7; i++) {
      const sc = 1 - i * .012, sh = rrectShape(2.233 * sc, 2.43 * sc, .3); sh.holes.push(new THREE.Path(rrectShape(1.2 * sc, 1.99 * sc, .12).getPoints(12)));
      add(g, exX(sh, e > 0 ? 11.55 + i * .06 : -11.55 - i * .06 - .05, .05), std(i % 2 ? 0x3A3F46 : 0x4A5058, .2, .8), 0, 2.33, 0);
    }
    SIDES.forEach(t => { add(g, new THREE.BoxGeometry(.1, 2.3, .07), std(0x2C3036, .25, .75), e * 11.6, 2.34, t * 1.52);              // side fairing
      add(g, new THREE.BoxGeometry(.12, 1.45, .3), std(0x8E96A0, .6, .45), e * 11.56, 2.36, t * 1.3);                                  // electrical coupler panel
      [2.72, 2.18].forEach(y => add(g, new THREE.BoxGeometry(.03, .3, .23), std(0x20252B, .5, .5), e * 11.635, y, t * 1.3)); });
    if (e === (isD ? -1 : 1)) for (let i = 0; i < 13; i++) { const rib = add(g, exX(tubeShape(1.02, 3.6, .09), e > 0 ? 11.55 + i * .07 : -11.585 - i * .07, .035), std(i % 2 ? 0x2C3036 : 0x41474F, .25, .75), 0, 0, 0); rib.scale.z = i % 2 ? .965 : .99;
      const top = roofShape(.36); const cap = add(g, exX(top, e > 0 ? 11.55 + i * .07 : -11.585 - i * .07, .035), std(i % 2 ? 0x2C3036 : 0x41474F, .25, .75), 0, 0, 0); cap.scale.z = rib.scale.z; }
    const COP = 0xC9801E, cop = () => std(COP, .55, .5);                                                                               // orange castings, as in the expanded-view figure
    g = newPart('coupler', [e * 1.7, 2.6, 0]);                                                                                          // guide casting and the mating flange
    add(g, rbox(.34, .3, .36, .04), std(0x3B4048, .7, .4), e * 11.48, .94, 0);
    add(g, new THREE.CylinderGeometry(.2, .2, .03, 28), std(0x7C8793, .85, .3), e * 12.035, .94, 0, [0, 0, Math.PI / 2]);
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8; add(g, new THREE.CylinderGeometry(.014, .014, .06, 6), std(0x20252B, .6, .5), e * 12.035, .94 + Math.cos(a) * .165, Math.sin(a) * .165, [0, 0, Math.PI / 2]); }
    g = newPart('coupler_tube', [e * 2.0, 2.2, 0]);                                                                                     // stiff tube, grade 20MnV6
    add(g, new THREE.CylinderGeometry(.115, .115, .46, 28), std(0x9AA2AC, .75, .4), e * 11.77, .94, 0, [0, 0, Math.PI / 2]);
    [11.56, 11.98].forEach(x => add(g, new THREE.TorusGeometry(.118, .012, 8, 28), std(0x7C8793, .8, .35), e * x, .94, 0, [0, Math.PI / 2, 0]));
    g = newPart('coupler_socket', [e * 2.4, 2.9, 0]);                                                                                   // socket joint: two clamp half-shells with ears and bolts
    [0, Math.PI].forEach(a0 => add(g, new THREE.CylinderGeometry(.165, .165, .17, 24, 1, false, a0, Math.PI), std(COP, .55, .5, { side: THREE.DoubleSide }), e * 11.93, .94, 0, [0, 0, Math.PI / 2]));
    [-1, 1].forEach(s => { add(g, rbox(.17, .05, .07, .01), cop(), e * 11.93, .94, s * .19); [-.05, .05].forEach(dx => add(g, new THREE.CylinderGeometry(.013, .013, .1, 6), std(0x20252B, .6, .5), e * (11.93 + dx), .94, s * .19)); });
    g = newPart('coupler_drawbar', [e * 1.2, 1.4, 0]);                                                                                  // drawbar runs back through the draft-gear channel
    add(g, new THREE.CylinderGeometry(.085, .085, 1.02, 22), cop(), e * 11.0, .94, 0, [0, 0, Math.PI / 2]);
    add(g, new THREE.CylinderGeometry(.115, .085, .12, 22), cop(), e * 11.52, .94, 0, [0, 0, Math.PI / 2]);
    g = newPart('coupler_spring', [e * .8, -.9, 0]);                                                                                    // blue elastomer spring package, one each side of the drawbar collar
    [10.78, 11.2].forEach(x => { add(g, new THREE.CylinderGeometry(.13, .13, .26, 24), std(0x2A5FD0, .1, .7), e * x, .94, 0, [0, 0, Math.PI / 2]); [-.14, .14].forEach(d => add(g, new THREE.CylinderGeometry(.15, .15, .02, 24), M.steel, e * (x + d), .94, 0, [0, 0, Math.PI / 2])); });
    g = newPart('coupler_draft', [e * 1.1, -1.2, 0]);                                                                                   // open channel housing (draft gear) bolted under the floor
    add(g, new THREE.BoxGeometry(.95, .04, .58), cop(), e * 10.95, .80, 0);
    [-1, 1].forEach(s => add(g, new THREE.BoxGeometry(.95, .34, .03), cop(), e * 10.95, .94, s * .29));
    add(g, new THREE.BoxGeometry(.05, .42, .66), std(0x39414A, .7, .45), e * 11.44, .94, 0);
    add(g, new THREE.BoxGeometry(.8, .06, .9), M.steel, e * 10.95, .74, 0); [[-.35, -.4], [-.35, .4], [.35, -.4], [.35, .4]].forEach(([dx, dz]) => add(g, new THREE.CylinderGeometry(.03, .03, .05, 8), std(0x20252B, .6, .5), e * (10.95 + dx), .78, dz));
    g = newPart('coupler_anchor', [e * 1.0, -1.5, 0]);                                                                                  // anchor block, key and securing plate at the rear of the channel
    add(g, rbox(.22, .3, .5, .04), cop(), e * 10.58, .94, 0);
    add(g, new THREE.BoxGeometry(.04, .38, .62), std(0x39414A, .7, .45), e * 10.45, .94, 0);
    add(g, new THREE.BoxGeometry(.05, .05, .4), std(0x20252B, .6, .5), e * 10.58, 1.12, 0);
    g = newPart('coupler_wedge', [e * 1.5, 1.8, 0]);                                                                                    // locking wedge: tapered block that locks the draft gear in its housing
    add(g, rbox(.2, .12, .3, .02), cop(), e * 11.30, 1.19, 0, [0, 0, e * .14]); [-1, 1].forEach(s => add(g, new THREE.CylinderGeometry(.018, .018, .05, 8), std(0x20252B, .6, .5), e * 11.30, 1.27, s * .1));
    g = newPart('coupler_clamp', [e * .6, 2.0, 0]);                                                                                     // clamping device at the rear of the channel: plate with four screws
    add(g, rbox(.30, .05, .52, .01), std(0x39414A, .7, .45), e * 10.75, 1.15, 0); [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => add(g, new THREE.CylinderGeometry(.02, .02, .05, 8), std(0x20252B, .6, .5), e * (10.75 + a * .11), 1.2, b * .2));
    g = newPart('coupler_cone', [e * 2.8, 1.2, 0]);                                                                                     // guide cone over the tube end, with guide pins
    add(g, new THREE.CylinderGeometry(.17, .125, .11, 28, 1, true), std(0x9AA2AC, .75, .4, { side: THREE.DoubleSide }), e * 11.64, .94, 0, [0, 0, Math.PI / 2]); [0, 1, 2].forEach(k => { const a = k * TAU / 3 + .5; add(g, new THREE.CylinderGeometry(.012, .012, .08, 6), std(0x20252B, .6, .5), e * 11.64, .94 + Math.cos(a) * .15, Math.sin(a) * .15, [0, 0, Math.PI / 2]); });
    g = newPart('coupler_hoses', [e * 1.3, -.4, 0]);
    [[-.55, 0xC4302B], [.55, 0xE9ECEF]].forEach(([z, col]) => { add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(e * 11.45, 1.22, z), new V3(e * 11.78, 1.06, z * 1.05), new V3(e * 11.96, .86, z)]), 14, .025, 8, false), M.rubber, 0, 0, 0); add(g, new THREE.CylinderGeometry(.04, .04, .1, 10), std(col, .4, .5), e * 12.0, .84, z, [0, 0, Math.PI / 2]); });
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(e * 11.45, 1.12, .2), new V3(e * 11.7, .78, .24), new V3(e * 11.94, .66, .1), new V3(e * 11.5, .6, -.1)]), 18, .03, 8, false), M.rubber, 0, 0, 0);
  });
  const lA = newPart('led_board', [0, 3.6, .6]), lB = newPart('led_board', [0, 3.6, -.6]);
  [[lA, 1], [lB, -1]].forEach(([gr, s]) => {
    const px = s > 0 ? -4.2 : isD ? 0 : 4.2;
    add(gr, new THREE.PlaneGeometry(1.4, .175), new THREE.MeshBasicMaterial({ map: ledS.tex }), px, 3.33, s * 1.632, [0, s > 0 ? 0 : Math.PI, 0], { noShadow: true });
    add(gr, new THREE.BoxGeometry(1.46, .22, .02), std(0x9AA3AD, .8, .3), px, 3.33, s * 1.625);
  });
  const lv1 = newPart('livery', [0, 3.4, 2.2]), lv2 = newPart('livery', [0, 3.4, -2.2]);
  [[lv1, 1], [lv2, -1]].forEach(([gr, s]) => [[zoneD, -8.0, 2.4, .24, 3.27], [logoD, isD ? 1.2 : 5.4, 2.0, .42, 1.82], [irD, -6.2, 1.9, .125, 1.67]].forEach(([d, x, w, h, y]) =>
    add(gr, new THREE.PlaneGeometry(w, h), decalMat(d), x, y, s * 1.629, [0, s > 0 ? 0 : Math.PI, 0], { noShadow: true })));

  /* ── L2 cab nose (DTC): short blunt FRP nose, wide wrap-around windscreen, blue cheek swoosh (after the photographs) ── */
  if (isD) {
    const front = nsec(1), fz = t => .72 + .05 * Math.min(1, Math.max(0, (t - noseT(10.9)) / .25));
    /* Outlines below were measured from front photographs: each is a width at a height, laid on to the nose surface from the front */
    const lin = pts => y => { if (y <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (y <= pts[i][0]) { const a = pts[i - 1], b = pts[i]; return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]); } return pts[pts.length - 1][1]; };
    const SNOUT = .52;                                                                                                 // how far the rounded end reaches ahead of the last body section
    const wAt = (x, y) => { const q = nsec(noseT(x)), r = Math.abs(y - q.yc) / q.hh; return r >= 1 ? 0 : q.hw * Math.pow(1 - Math.pow(r, q.n), 1 / q.n); };                 // half width of the nose at (x, height)
    const faceX = (y, z) => { const rr = Math.min(1, Math.pow(Math.pow(Math.abs(z) / front.hw, front.n) + Math.pow(Math.abs(y - front.yc) / front.hh, front.n), 1 / front.n)); return front.x + SNOUT * Math.pow(Math.max(0, 1 - Math.pow(rr, 2.5)), .6); };
    const xAt = (y, z) => { const az = Math.max(.003, Math.abs(z)); if (Math.abs(y - front.yc) < front.hh && wAt(front.x, y) >= az) return faceX(y, z); let lo = 9.67, hi = front.x; if (wAt(lo, y) < az) return lo; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (wAt(m, y) >= az) lo = m; else hi = m; } return lo; };
    const grid = (gr, ny, nz, at, mat) => { const pos = [], idx = []; for (let i = 0; i <= ny; i++) for (let j = 0; j <= nz; j++) { const p = at(i / ny, j / nz); pos.push(p[0], p[1], p[2]); }
      for (let i = 0; i < ny; i++) for (let j = 0; j < nz; j++) { const a = i * (nz + 1) + j, b = a + nz + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); return add(gr, geo, mat, 0, 0, 0, null, { noShadow: true }); };
    const patch = (gr, y0, y1, zl, zr, mat, lift) => grid(gr, 56, 48, (u, v) => { const y = y0 + (y1 - y0) * u, z = zl(y) + (zr(y) - zl(y)) * v; return [xAt(y, z) + lift, y + lift * .6, z]; }, mat);
    const rounded = (w, y0, y1, r) => y => { const d = Math.min(y - y0, y1 - y); return w(y) - (d < r ? r - Math.sqrt(Math.max(0, r * r - (r - d) * (r - d))) : 0); };
    /* white centre of the front; everything outboard of it and ahead of the sweep line is blue */
    const Zin = lin([[.6, .9], [1.3, .92], [1.8, .96], [2.15, 1.14], [2.7, 1.19], [3.4, 1.18], [3.9, .96], [4.2, .8]]);
    const Xs = lin([[.6, 10.35], [1.0, 10.2], [1.7, 10.6], [2.4, 10.7], [3.3, 9.95], [3.9, 9.5], [4.2, 9.2]]);
    g = newPart('nose', [0, 3.4, 0]);
    add(g, loft(nP, 72, 160, 0, 1, -Math.PI / 2, Math.PI * 1.5), NM.white);
    SIDES.forEach(sg => {
      const tin = y => { const z = Zin(y); if (wAt(front.x, y) >= z) return front.x; let lo = Xs(y), hi = front.x; if (wAt(lo, y) < z) return lo; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (wAt(m, y) >= z) lo = m; else hi = m; } return lo; };
      grid(g, 150, 40, (u, v) => { const y0 = .62 + 3.56 * u, a = Xs(y0), y = Math.max(y0, fYB(a) + .03), b = Math.max(a, tin(y)), x = a + (b - a) * (sg > 0 ? 1 - v : v); return [x + .006, y + .004, sg * (wAt(x, y) * 1.006 + .002)]; }, NM.blue);       // blue along the side of the nose
    });

    /* front glasses to drawings TRAIN18/DTC/AC-1-0-173 (look-out) and -174 (head code): edges curve, so each sheet is built from its own lower and upper edge lines */
    const sheet = (gr, yb, yt, hw, mat, lift) => grid(gr, 40, 60, (i, j) => { const u = j * 2 - 1, a = yb(u), y = a + (yt(u) - a) * i, z = u * hw(y); return [xAt(y, z) + lift, y + lift * .6, z]; }, mat);
    const sag = (ends, drop) => u => ends - drop * (1 - u * u);
    const onFace = (mesh, y, z, lift) => { const e = .012, n = new V3(1, -(xAt(y + e, z) - xAt(y - e, z)) / (2 * e), -(xAt(y, z + e) - xAt(y, z - e)) / (2 * e)).normalize();
      mesh.position.set(xAt(y, z), y, z).addScaledVector(n, lift); mesh.quaternion.setFromUnitVectors(new V3(0, 0, 1), n); return mesh; };
    g = newPart('windscreen', [0, 4.6, 0]);
    sheet(g, sag(2.45, .045), sag(3.36, .07), lin([[2.4, .875], [3.36, 1.176]]), NM.dark, .012);                                  // 2,351 wide at the top, 1,765 at the bottom, 909 high
    sheet(g, sag(2.53, .04), sag(3.27, .06), lin([[2.49, .825], [3.27, 1.05]]), M.screen, .021);                                  // clear area inside the black-coated border
    const gHc = newPart('windscreen', [0, 5.4, 0]), hcB = sag(3.375, .07), hcT = sag(3.55, .025);
    sheet(gHc, hcB, hcT, lin([[3.3, 1.19], [3.45, 1.204], [3.55, 1.17]]), NM.dark, .012);                                        // head-code glass, 2,408 wide, black coated
    patch(gHc, 3.515, 3.735, y => -lin([[3.515, .42], [3.57, .33], [3.66, .27], [3.735, .19]])(y), lin([[3.515, .42], [3.57, .33], [3.66, .27], [3.735, .19]]), NM.dark, .012);   // raised centre for the twin-beam head light
    /* cab side glass (-175/-176): 1,448 long and 810 high, front edge running parallel to the roof slope; points are (mm from the rear corner, mm below the top) */
    const SX = 9.82, SY = 3.27, sidePts = l => l.map(([a, b]) => [SX + a / 1000, SY - b / 1000]);
    const WPTS = sidePts([[0, 72], [533, 0], [1448, 810], [1000, 778], [700, 745], [420, 706], [290, 645], [200, 560], [130, 440], [60, 245]]);
    const CPTS = sidePts([[65, 111], [514, 56], [1165, 697], [950, 694], [650, 678], [500, 660], [338, 596], [188, 451], [120, 280]]);
    const span = (pts, x) => { const ys = []; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; if (a[0] !== b[0] && (x - a[0]) * (x - b[0]) <= 0) ys.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); }); return ys.length ? [Math.min(...ys), Math.max(...ys)] : [2.2, 2.2]; };
    const sideAt = (x, y, sg) => { const q = nsec(noseT(x)); return nSide(noseT(x), Math.max(-.98, Math.min(.98, (y - q.yc) / q.hh)), sg); };
    const pane = (pts, mat, lift, sg) => { const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])); add(g, loft((t, p) => { const x = NOSE.x0 + NOSE.L * t, r = span(pts, Math.max(x0 + 1e-4, Math.min(x1 - 1e-4, x))); return sideAt(x, r[0] + (r[1] - r[0]) * p, sg); }, 72, 16, noseT(x0), noseT(x1), 0, 1, lift), mat); };
    SIDES.forEach(sg => { pane(WPTS, NM.dark, 1.012, sg); pane(CPTS, M.screen, 1.02, sg); });
    const fw = (t, p) => nTop(t, (p * 2 - 1) * fz(t));
    const gFl = newPart('flasher', [0, 1.2, 0]), flY = hcB(.69) + .094;                                                               // amber flasher: the 250 mm window in the head-code glass
    onFace(add(gFl, new THREE.CircleGeometry(.11, 28), lampMat(0xFFB000, 0x4A3B16), 0, 0, 0, null, { noShadow: true }), flY, .825, .026);
    flashRefs.push(glowAt(gFl, xAt(flY, .825) + .1, flY + .03, .825, 1.0, 0xFFB000, 0, .9, false, []));
    g = newPart('wipers', [0, 5.0, 0]);
    [-1, 1].forEach(sg => { orient(add(g, new THREE.BoxGeometry(.9, .022, .016), dk(0x15181C, .5, .5)), fw, .86, .5 + sg * .2, .03, .62 * sg); orient(add(g, new THREE.CylinderGeometry(.022, .022, .05, 8), dk(0x15181C, .5, .5), 0, 0, 0, [Math.PI / 2, 0, 0]), fw, .965, .5 + sg * .28, .03, 0); });
    g = newPart('headlight', [1.6, 3.0, 0]);                                              // twin LED pod at the top centre of the dome (GA front view)
    [-1, 1].forEach(sg => {
      onFace(add(g, new THREE.CircleGeometry(.078, 24), dk(0x05070A, .5, .4), 0, 0, 0, null, { noShadow: true }), 3.615, sg * .095, .022);
      const lens = onFace(add(g, new THREE.CircleGeometry(.062, 24), M.led, 0, 0, 0, null, { noShadow: true }), 3.615, sg * .095, .03);
      const hp = lens.position.clone(), sl = new THREE.SpotLight(0xFFF1D6, 0, 85, .36, .6, 1.2), tg = new THREE.Object3D();
      sl.position.set(hp.x + .1, hp.y, hp.z); tg.position.set(hp.x + 30, -.1, hp.z * 3); g.add(sl); g.add(tg); sl.target = tg; lights.push({ l: sl, base: 6, day: .15, head: true });
      headBeam(g, hp, sg); glowAt(g, hp.x + .14, hp.y, hp.z, .9, 0xFFF3D0, .1, .95, true);
    });
    g = newPart('marker_lamps', [1.0, 3.2, 0]);                                         // side pods: white marker above (red when trailing), red tail lamp below
    SIDES.forEach(sg => {
      const mk = new THREE.MeshBasicMaterial({ color: C(0xFFFFFF) }); markerRefs.mats.push(mk); const f = (t, r) => nSide(t, r, sg);
      const Y0 = 1.91, inner = y => .95 + (y - Y0) * .2, wide = lin([[1.91, .119], [2.1, .162], [2.32, .185], [2.4, .17], [2.47, .11], [2.6, .004]]), outer = y => inner(y) + wide(y);
      const blk = new THREE.MeshStandardMaterial({ color: C(0x0B0D11), metalness: .5, roughness: .25, side: THREE.DoubleSide });
      { const tmp = new THREE.Object3D(); grid(g, 40, 14, (i, j) => { const y = Y0 + (2.6 - Y0) * i, z = sg * (inner(y) + (outer(y) - inner(y)) * (sg > 0 ? j : 1 - j)); return onFace(tmp, y, z, .026).position.toArray(); }, blk); }   // lifted along the surface normal: the cheek turns away sharply here
      const lamp = (h, mat) => { const y = Y0 + h, z = sg * (inner(y) + .09), m = onFace(add(g, new THREE.CircleGeometry(.07, 28), mat, 0, 0, 0, null, { noShadow: true }), y, z, .04); m.scale.y = 1.12; return m; };
      const lm = lamp(.35, mk); lamp(.14, new THREE.MeshBasicMaterial({ color: C(0x8E1B14) }));
      markerRefs.glows.push(glowAt(g, lm.position.x + .07, lm.position.y, lm.position.z, .5, 0xFFFFFF, 0, .8));
    });
    const camG = parts.find(q => q.id === 'nose').g, camY = hcB(-.68) + .085;                  // forward CCTV camera: the 110 mm window in the head-code glass
    onFace(add(camG, new THREE.CircleGeometry(.055, 24), dk(0x0E1114, .4, .5), 0, 0, 0, null, { noShadow: true }), camY, -.815, .026);
    onFace(add(camG, new THREE.CircleGeometry(.032, 16), dk(0x2B4A6B, .7, .2), 0, 0, 0, null, { noShadow: true }), camY, -.815, .032);
    const sideFit = (x, y, sg) => { const q = nsec(noseT(x)); return [(t, r) => nSide(t, r, sg), noseT(x), (y - q.yc) / q.hh]; };
    SIDES.forEach(sg => {
      const nose = parts.find(q => q.id === 'nose').g, place = (mesh, x, y, off) => { const [f, t, r] = sideFit(x, y, sg); return orient(mesh, f, t, r, off, 0); };
      place(add(nose, rbox(.3, .24, .14, .05), dk(0x14181D, .4, .45)), 9.44, 3.53, .05);                                  // rear side camera (GA)
      place(add(nose, new THREE.CircleGeometry(.06, 18), dk(0x2B4A6B, .7, .2), 0, 0, 0, null, { noShadow: true }), 9.44, 3.53, .125);
      place(add(nose, rbox(.22, .12, .1, .05), dk(0x2A3038, .5, .5)), 8.77, 3.35, .04);                                   // signal exchange light (GA)
      place(add(nose, new THREE.CircleGeometry(.04, 14), lampMat(0x34D27A, 0x1B3A2A), 0, 0, 0, null, { noShadow: true }), 8.77, 3.35, .095);
    });
    const nlg = mkDecal(560, 120, (c, w, h) => { c.textBaseline = 'middle'; c.fillStyle = '#14285F'; c.font = `700 ${h * .55}px ${HI}`; c.fillText('वन्दे भारत', 10, h * .4); const tw = c.measureText('वन्दे भारत').width; c.lineWidth = h * .06; c.lineCap = 'round'; c.strokeStyle = '#14285F'; c.beginPath(); c.moveTo(8, h * .8); c.quadraticCurveTo(tw * .6, h * 1.02, tw + 10, h * .5); c.stroke(); c.font = `700 ${h * .2}px Inter, Arial, sans-serif`; try { c.letterSpacing = (h * .05) + 'px'; } catch (e) { } c.fillText('EXPRESS', tw * .38, h * .86); });
    SIDES.forEach(sg => orient(add(parts.find(q => q.id === 'nose').g, new THREE.PlaneGeometry(1.3, .28), decalMat(nlg), 0, 0, 0, null, { noShadow: true }), (t, r) => nSide(t, r, sg), .36, -.42, .016, -Math.PI / 2));
    g = newPart('cab_door', [0, 3.4, 1.4]); const cdB = newPart('cab_door', [0, 3.4, -1.4]);
    [[g, 1], [cdB, -1]].forEach(([gr, s]) => {
      add(gr, new THREE.BoxGeometry(.66, 1.96, .04), std(0x1C2530, .6, .5), 8.25, 2.29, s * 1.6);
      add(gr, new THREE.BoxGeometry(.6, 1.9, .05), M.door, 8.25, 2.29, s * 1.625);
      add(gr, new THREE.BoxGeometry(.45, .94, .055), M.glass, 8.25, 2.53, s * 1.63, null, { noShadow: true });
      add(gr, new THREE.BoxGeometry(.04, .2, .06), M.steel, 8.45, 2.0, s * 1.64);
      [7.86, 8.64].forEach(x => add(gr, new THREE.CylinderGeometry(.016, .016, 1.1, 8), M.steel, x, 1.95, s * 1.66));
      add(gr, new THREE.BoxGeometry(.55, .05, .22), std(0x6C757F, .7, .45), 8.25, 1.3, s * 1.7);
      [.98, 1.14].forEach(y => add(gr, new THREE.BoxGeometry(.42, .025, .18), M.steel, 8.25, y, s * 1.73));
    });
    /* front end after photographs of the 2.0 set: a gently rounded end face with blue cheeks, and on it the big white two-piece cone that hides the coupler */
    const noseG = newPart('nose_cone', [3.0, 3.4, 0]), shellG = parts.find(p => p.id === 'nose').g;
    const mesh = (gr, pos, idx, mat) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); add(gr, geo, mat, 0, 0, 0); };
    const half = y => wAt(front.x, y);
    const CTOP = z => 2.04 - .1 * Math.pow(Math.min(1, Math.abs(z)), 2);                                                      // upper edge of the cone: a little higher in the middle
    const coneW = y => Math.min(Zin(y), half(y));
    const surf = (y, z, lift = 0) => new V3(faceX(y, z) + lift, y, z);
    /* one surface, cut by colour: white cone in the middle (removable), white panel above it, navy cheeks either side, so nothing stands proud and there is no rim */
    const skin = (gr, ya, yb, zl, zr, mat) => { const nr = 90, na = 40, pos = [], idx = [];
      for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const k = (1 - Math.cos(i / nr * Math.PI)) / 2, v = (1 - Math.cos(j / na * Math.PI)) / 2;
        const top = yb(zl(2.0) + (zr(2.0) - zl(2.0)) * v), y = ya + (top - ya) * k, z = zl(y) + (zr(y) - zl(y)) * v, p = surf(y, z); pos.push(p.x, p.y, p.z); }
      for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      mesh(gr, pos, idx, mat); };
    const yLo = front.yb + .002, yHi = front.yt - .002;
    skin(noseG, yLo, CTOP, y => -coneW(y), coneW, NM.white);                                                                  // the cone
    { const nr = 40, na = 40, pos = [], idx = [];                                                                             // white above the cone
      for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const v = j / na * 2 - 1, y0 = CTOP(v * .95), y = y0 + (yHi - y0) * Math.sin(i / nr * Math.PI / 2), p = surf(y, v * coneW(y)); pos.push(p.x, p.y, p.z); }
      for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      mesh(shellG, pos, idx, NM.white); }
    skin(shellG, yLo, () => yHi, coneW, half, NM.blue); skin(shellG, yLo, () => yHi, y => -half(y), y => -coneW(y), NM.blue);   // navy cheeks
    const seam = (gr, pts, r = .006) => add(gr, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), pts.length * 2, r, 8, false), dk(0x3A424C, .4, .5), 0, 0, 0);
    const yseq = (a, b, n = 60) => Array.from({ length: n + 1 }, (_, k) => a + (b - a) * (1 - Math.cos(k / n * Math.PI)) / 2);
    seam(noseG, yseq(yLo, CTOP(0)).map(y => surf(y, 0, .003)));                                                               // the split between the two halves
    seam(noseG, Array.from({ length: 41 }, (_, k) => { const v = k / 20 - 1, y = CTOP(v * .95); return surf(y, v * coneW(y), .003); }), .008);
    [-1, 1].forEach(sg => seam(noseG, yseq(yLo, CTOP(.95)).map(y => surf(y, sg * coneW(y), .002))));
    add(shellG, new THREE.BoxGeometry(.012, .9, 1.1), dk(0x14171C, .3, .8), front.x - .3, 1.29, 0);                  // back of the coupler compartment, seen when the cone is off
    { const nu = 10, nv = 24, pos = [], uv = [], idx = [];                                                                     // name panel, bent to follow the snout
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const y = 2.1 + .21 * i / nu, z = .4 - .8 * j / nv; pos.push(faceX(y, z) + .014, y, z); uv.push(j / nv, i / nu); }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      add(shellG, geo, decalMat(mkDecal(512, 132, (c, w, h) => { c.fillStyle = '#F4F6F8'; c.fillRect(0, 0, w, h); c.strokeStyle = '#9AA4AF'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); c.fillStyle = '#14285F'; c.font = '600 66px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('वन्दे भारत', w / 2, h / 2 + 4); })), 0, 0, 0, null, { noShadow: true }); }

    /* Tight-lock centre buffer coupler, AAR type H. Head and knuckle are traced from the top-view outline in the VB maintenance manual; centre line 1,105 mm above rail (GA) */
    const HC = 1.105, K = .0008, tip = 12.12;
    const wx = px => tip - (620 - px) * K, wz = py => (py - 450) * K;                                                        // drawing pixels to metres: x along the coach, z across
    const plan = pts => { const sh = new THREE.Shape(); pts.forEach(([px, py], i) => { i ? sh.lineTo(wx(px), -wz(py)) : sh.moveTo(wx(px), -wz(py)); }); sh.closePath(); return sh; };
    const cast = (gr, shape, h, mat, y, bev = .016) => { const geo = new THREE.ExtrudeGeometry(shape, { depth: h - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * .7, bevelSegments: 3, curveSegments: 8 }); geo.rotateX(-Math.PI / 2); return add(gr, geo, mat, 0, y - h / 2 + bev, 0); };
    const CB = { body: std(0x585E66, .72, .46), knuckle: std(0x737A83, .75, .4), dark: std(0x1E2228, .6, .55), bright: std(0xB7BEC6, .85, .3), rubber: std(0x17191D, .05, .85), pad: std(0x3A3F47, .1, .8), follower: std(0x2A5FD0, .35, .55), red: std(0xC4302B, .35, .5), yellow: std(0xE9C84A, .35, .5) };
    const fg = (m, hex) => { m.userData.fig = hex; return m; };                                                                  // colour of this item in the manual's figures (5.2.1), shown in the coupler study view
    const FIG = { head: 0xA3A3C8, knuckle: 0x5F8FA8, pin: 0xD4708A, lock: 0xE6D619, block: 0x1E7FD6, mark: 0xD81BC4, bush: 0x6E8B16, ring: 0x35353B, yoke: 0xB9B7D9, eye: 0xE81FD8, bronze: 0xC08A50, tan: 0xA98B5E, pad: 0x8A22E0, spacer: 0xE5D84A, follow: 0x1E7FE8, cover: 0xE8E8E4, beam: 0x22C322, spring: 0x2FD6E0, frame: 0xC4C4C8, bolt: 0x5C7394, rod: 0x6A1FB0, plate: 0x1565D8, lockpl: 0x18D8D8 };
    const slab = (pts, holes = []) => { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => i ? sh.lineTo(x, y) : sh.moveTo(x, y)); sh.closePath(); holes.forEach(([x, y, w, h]) => { const p = new THREE.Path(), r = Math.min(w, h) / 2; p.absarc(x - w / 2 + r, y, r, Math.PI / 2, Math.PI * 1.5, false); p.absarc(x + w / 2 - r, y, r, -Math.PI / 2, Math.PI / 2, false); p.closePath(); sh.holes.push(p); }); return sh; };
    const flat = (gr, sh, h, mat, y, hex) => fg(cast(gr, sh, h, mat, y, .006), hex);                                              // plate lying level, shape given as (x, -z)
    const upright = (gr, sh, t, mat, z, hex) => { const geo = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: true, bevelThickness: .005, bevelSize: .004, bevelSegments: 2 }); return fg(add(gr, geo, mat, 0, 0, z - t / 2), hex); };   // plate standing along the coach, shape given as (x, y)
    const bolt = (gr, x, y, z, axis, r = .018) => { add(gr, new THREE.CylinderGeometry(r, r, .022, 6), CB.bright, x, y, z, axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0]); };
    g = newPart('cbc_body', [2.0, -1.3, 0]);
    // outline traced from the plan view of the open coupler (manual 5.2.4): curved gathering wing and guard-arm point on one side, U-slot horn beside the knuckle on the other
    const HEAD = [[118, 285], [135, 252], [165, 213], [200, 175], [250, 130], [300, 100], [350, 80], [390, 72], [430, 69], [455, 70], [520, 92], [590, 113], [615, 126], [618, 145], [600, 159], [570, 171], [535, 195], [470, 240], [420, 271], [370, 305], [352, 330], [352, 480], [365, 510], [395, 535], [424, 546], [434, 575], [420, 610], [428, 660], [400, 705], [398, 768], [430, 780], [465, 790], [490, 818], [492, 884], [300, 886], [255, 880], [210, 790], [185, 742], [170, 702], [140, 660], [95, 612], [50, 585], [30, 570], [38, 362], [75, 342], [100, 300]];
    cast(g, plan(HEAD), .2, CB.body, HC, .018);
    cast(g, plan([[55, 395], [70, 365], [110, 342], [310, 340], [345, 325], [352, 330], [352, 500], [390, 540], [340, 562], [110, 565], [70, 545], [55, 510]]), .28, CB.body, HC, .024);   // the hollow box that carries the lock
    cast(g, plan([[455, 76], [520, 94], [525, 185], [465, 182], [455, 170]]), .23, CB.body, HC, .012);                        // block behind the guard-arm point
    cast(g, plan([[466, 92], [512, 104], [516, 148], [468, 144]]), .012, CB.dark, HC + .12, .004);                            // its pocket
    cast(g, plan([[250, 800], [462, 800], [492, 826], [492, 884], [255, 880]]), .25, CB.body, HC, .016);                       // U-slot horn
    cast(g, plan([[305, 820], [455, 822], [468, 838], [455, 854], [308, 852]]), .012, CB.dark, HC + .128, .004);
    cast(g, plan([[352, 332], [430, 332], [470, 480], [505, 535], [430, 548], [368, 508], [352, 478]]), .05, CB.dark, HC - .09, .008);   // sloped floor of the throat, where the other knuckle sits
    const rib = (pts, y = HC + .102, r = .011) => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([px, py]) => new V3(wx(px), y, wz(py))), false, 'catmullrom', .15), pts.length * 10, r, 8, false), CB.body, 0, 0, 0);
    rib([[125, 290], [170, 228], [240, 156], [330, 105], [420, 86]]); rib([[142, 298], [195, 222], [265, 162], [350, 122], [425, 108]], HC + .1, .008);
    rib([[428, 80], [428, 215], [408, 250], [365, 282], [335, 310], [318, 345]]); rib([[458, 85], [455, 190], [440, 228], [375, 290], [354, 326]], HC + .1, .008);
    rib([[340, 342], [120, 342], [80, 362], [68, 400], [68, 505], [85, 545], [125, 562], [345, 562]], HC + .14, .01);
    rib([[318, 570], [320, 625], [348, 655], [395, 680], [405, 705]]); rib([[395, 690], [285, 718], [250, 745], [245, 775]]); rib([[215, 778], [392, 750], [398, 768]], HC + .1, .008);
    [.141, -.141].forEach(dy => { cast(g, plan([[398, 558], [450, 540], [505, 548], [535, 578], [542, 615], [528, 652], [495, 676], [440, 690], [405, 672], [392, 615]]), .03, CB.body, HC + dy, .006); });   // the two ears that carry the knuckle pin
    // shank: tapered bar swelling into the eye that turns on the draft-gear pin
    flat(g, slab([[11.7, .12], [11.45, .085], [11.0, .095], [10.9, .14], [10.82, .165], [10.68, .165], [10.62, .12], [10.62, -.12], [10.68, -.165], [10.82, -.165], [10.9, -.14], [11.0, -.095], [11.45, -.085], [11.7, -.12]]), .15, CB.body, HC, FIG.head);
    flat(g, slab([[11.66, .05], [11.0, .045], [11.0, -.045], [11.66, -.05]]), .018, CB.body, HC + .082, FIG.head);
    fg(add(g, new THREE.TorusGeometry(.082, .024, 14, 36), CB.dark, 10.75, HC + .078, 0, [Math.PI / 2, 0, 0]), FIG.ring);
    fg(add(g, new THREE.CylinderGeometry(.052, .052, .02, 28), CB.bright, 10.75, HC + .08, 0), FIG.bush);
    fg(add(g, new THREE.CylinderGeometry(.022, .022, .012, 20), CB.dark, 11.12, HC, .095, [Math.PI / 2, 0, 0]), FIG.ring);      // hole in the side of the shank
    fg(add(g, rbox(.11, .008, .06, .003), CB.bright, wx(255), HC + .144, wz(385)), FIG.mark);                                     // maker's plate on top of the head box
    [[wz(392), .1, .09], [wz(440), .1, -.085], [wz(490), .08, -.085]].forEach(([z, h, dy]) => fg(add(g, rbox(.008, h, .075, .003), CB.dark, wx(352) + .006, HC + dy, z), FIG.ring));   // openings in the face of the throat
    g.children.forEach(m => { if (m.userData.fig === undefined) m.userData.fig = m.material === CB.dark ? FIG.ring : FIG.head; });
    g = newPart('cbc_knuckle', [2.7, -.6, .5]);
    // the knuckle, traced from the closed view: a hooked nose with its eye, turning on the pin; drawn closed, coupler.js swings it open
    const KN = [[472, 455], [487, 438], [512, 429], [542, 435], [565, 453], [587, 487], [590, 520], [589, 595], [572, 626], [537, 653], [497, 664], [457, 655], [434, 633], [429, 605], [437, 576], [459, 556], [473, 540], [487, 520], [485, 500], [468, 480]];
    const kx = wx(478), kz = wz(605), kg = new THREE.Group(); kg.name = 'knuckle'; kg.userData.id = 'cbc_knuckle'; kg.position.set(kx, 0, kz); g.add(kg);
    const eye = (sh, px, py, r) => { const h = new THREE.Path(); h.absarc(wx(px), -wz(py), r, 0, TAU, true); sh.holes.push(h); return sh; };
    const onPin = m => { m.position.x = -kx; m.position.z = -kz; };
    onPin(cast(kg, eye(plan(KN), 522, 476, .017), .25, CB.knuckle, HC, .016));
    onPin(cast(kg, eye(plan([[478, 452], [500, 437], [535, 437], [560, 455], [570, 485], [545, 505], [500, 500], [480, 480]]), 522, 476, .02), .018, CB.bright, HC + .132, .004));   // machined boss round the eye
    onPin(cast(kg, plan([[505, 540], [545, 520], [572, 530], [578, 600], [565, 618], [556, 560], [512, 556]]), .018, CB.knuckle, HC + .132, .005));       // stiffening web
    [.119, -.119].forEach(dy => add(kg, new THREE.CylinderGeometry(.046, .046, .018, 28), CB.knuckle, 0, HC + dy, 0));
    [-1, 1].forEach(d => onPin(fg(cast(kg, eye(plan(KN), 522, 476, .017), .022, CB.knuckle, HC + d * .133, .004), FIG.knuckle)));
    fg(add(kg, rbox(.016, .12, .06, .006), CB.knuckle, wx(590) - kx + .006, HC, wz(560) - kz), FIG.knuckle);                       // raised pad on the pulling face
    kg.children.forEach(m => { m.userData.fig = FIG.knuckle; });
    g = newPart('cbc_lock', [2.2, -.1, -.5]);
    fg(add(g, rbox(.07, .11, .085, .012), CB.follower, wx(392), HC - .055, wz(515)), FIG.block); fg(add(g, new THREE.CylinderGeometry(.022, .022, .11, 16), CB.yellow, wx(400), HC + .035, wz(505), [0, 0, Math.PI / 2]), FIG.lock);
    g = newPart('cbc_thrower', [2.4, -.8, .6]); add(g, new THREE.TorusGeometry(.062, .013, 8, 18, Math.PI * .9), CB.bright, kx - .02, HC - .172, kz - .01, [Math.PI / 2, 0, .4]);
    g = newPart('cbc_lift', [2.0, 1.0, -.2]);                                        // manual uncoupling device (5.2.1-IV): operating rod in two hanging brackets, sliding rod hooked to the rotary lock lifter, guiding piece and handle
    const rod = (pts, r) => fg(add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(p[0], p[1], p[2])), false, 'catmullrom', .08), pts.length * 16, r, 12, false), CB.yellow, 0, 0, 0), FIG.rod);
    const oy = HC - .24, ox = 11.74;
    rod([[ox, oy, .06], [ox, oy, -.82], [ox, oy - .05, -.87], [ox, oy - .3, -.9]], .019).userData.handle = [ox, oy];   // coupler.js turns it about the rod's own axis
    rod([[ox + .045, oy - .04, -.02], [ox + .045, oy - .04, -.62]], .012).userData.slide = .05;      // pushed up by the handle's crank
    rod([[11.93, HC - .15, .05], [11.93, HC - .175, .02], [11.9, HC - .19, 0], [11.83, HC - .2, -.2], [ox + .045, oy - .04, -.55]], .012).userData.slide = .045;
    [-.04, -.7].forEach(z => { fg(add(g, rbox(.11, .014, .11, .004), CB.body, ox - .02, HC - .12, z), FIG.rod); fg(add(g, rbox(.035, .12, .03, .006), CB.body, ox - .03, HC - .18, z), FIG.rod); fg(add(g, new THREE.CylinderGeometry(.034, .034, .05, 18), CB.body, ox, oy, z, [Math.PI / 2, 0, 0]), FIG.rod); });
    fg(add(g, rbox(.04, .09, .03, .006), CB.body, ox + .02, oy, -.66), FIG.pin); fg(add(g, new THREE.CylinderGeometry(.018, .018, .1, 12), CB.body, ox + .01, oy - .07, -.66), FIG.rod);
    fg(add(g, rbox(.05, .05, .07, .01), CB.dark, 11.94, HC - .15, .05), FIG.ring);
    g = newPart('cbc_wear', [2.3, -1.2, 0]); [-1, 1].forEach(d => fg(add(g, rbox(.15, .012, .235, .003), CB.bright, 11.5, HC - .082, d * .123), FIG.beam));
    g = newPart('cbc_silent', [-1.0, .7, 0]); fg(add(g, new THREE.CylinderGeometry(.078, .078, .16, 28), CB.rubber, 10.75, HC, 0), FIG.ring); fg(add(g, new THREE.CylinderGeometry(.046, .046, .166, 24), CB.bright, 10.75, HC, 0), FIG.bronze);
    g = newPart('cbc_pins', [2.3, -.9, .7]);
    fg(add(g, new THREE.CylinderGeometry(.022, .022, .37, 16), CB.bright, kx, HC, kz), FIG.pin); fg(add(g, new THREE.CylinderGeometry(.033, .033, .03, 24), CB.red, kx, HC + .19, kz), FIG.pin);
    fg(add(g, new THREE.CylinderGeometry(.033, .033, .31, 16), CB.bright, 10.75, HC, 0), FIG.bush); bolt(g, kx, HC - .19, kz, 'y', .025);
    g = newPart('cbc_support', [1.6, -1.6, 0]);                                      // supporting device (5.2.1-III): beam with wear plate on four compression springs, in a bolted frame
    const sx = 11.5, by = HC - .125;
    fg(add(g, rbox(.14, .07, .6, .008), CB.body, sx, by, 0), FIG.beam);
    [-.235, .235].forEach(z => { fg(add(g, new THREE.TorusGeometry(.033, .007, 8, 24), CB.body, sx, by + .048, z, [Math.PI / 2, 0, 0]), FIG.beam); fg(add(g, new THREE.CylinderGeometry(.028, .028, .006, 20), CB.dark, sx, by + .037, z), FIG.ring); });
    [-1, 1].forEach(d => { fg(add(g, rbox(.14, .05, .025, .004), CB.body, sx, by - .055, d * .285), FIG.beam);
      upright(g, slab([[sx + .085, HC - .08], [sx + .098, HC - .08], [sx + .098, HC - .42], [sx + .085, HC - .42]]), .085, CB.body, d * .345, FIG.frame);      // front flange of the end bracket
      fg(add(g, rbox(.2, .34, .012, .004), CB.body, sx - .01, HC - .25, d * .31), FIG.frame);
      [HC - .15, HC - .31].forEach(y => { fg(add(g, new THREE.CylinderGeometry(.026, .026, .02, 6), CB.bright, sx + .112, y, d * .35, [0, 0, Math.PI / 2]), FIG.bolt); fg(add(g, new THREE.CylinderGeometry(.031, .031, .007, 18), CB.bright, sx + .1, y, d * .35, [0, 0, Math.PI / 2]), FIG.bolt); }); });
    fg(add(g, rbox(.17, .018, .63, .005), CB.body, sx, HC - .385, 0), FIG.frame); fg(add(g, rbox(.014, .2, .63, .004), CB.body, sx - .09, HC - .29, 0), FIG.frame);
    const coil = new THREE.CatmullRomCurve3(Array.from({ length: 145 }, (_, k) => new V3(.056 * Math.cos(k / 24 * TAU), k / 144 * .205, .056 * Math.sin(k / 24 * TAU))));
    [-.215, -.072, .072, .215].forEach(z => fg(add(g, new THREE.TubeGeometry(coil, 260, .0095, 10, false), CB.bright, sx, HC - .372, z), FIG.spring));
    g = newPart('cbc_draft', [-1.4, -.9, 0]);                                        // balanced draft gear (5.2.1-II): forked yoke round the shank eye, slotted housing, ringed elastomer pads both sides of the stopper, follower plate
    [-1, 1].forEach(d => {
      flat(g, slab([[10.9, .08], [10.86, .14], [10.7, .16], [10.62, .2], [10.3, .2], [10.22, .13], [10.22, -.13], [10.3, -.2], [10.62, -.2], [10.7, -.16], [10.86, -.14], [10.9, -.08]], [[10.5, .065, .15, .08], [10.5, -.065, .15, .08]]), .045, CB.body, HC + d * .122, FIG.yoke);
      upright(g, slab([[10.56, HC - .165], [10.56, HC + .165], [10.12, HC + .165], [10.1, HC + .2], [9.98, HC + .2], [9.98, HC - .2], [10.1, HC - .2], [10.12, HC - .165]], [[10.34, HC, .3, .12]]), .03, CB.knuckle, d * .215, FIG.tan);
      flat(g, slab([[10.12, .23], [9.98, .23], [9.98, -.23], [10.12, -.23], [10.12, -.14], [10.075, -.1], [10.075, .1], [10.12, .14]]), .03, CB.knuckle, HC + d * .183, FIG.tan); });
    flat(g, slab([[10.88, .12], [10.66, .125], [10.66, -.125], [10.88, -.12]]), .016, CB.bright, HC + .156, FIG.cover);
    [[10.845, .085], [10.845, -.085], [10.7, .085], [10.7, -.085]].forEach(([x, z]) => fg(add(g, new THREE.CylinderGeometry(.016, .016, .008, 16), CB.dark, x, HC + .166, z), FIG.bolt));
    fg(add(g, rbox(.07, .008, .1, .003), CB.bright, 10.05, HC + .204, .02), FIG.cover);
    fg(add(g, rbox(.17, .03, .17, .012), CB.body, 10.75, HC - .094, 0), FIG.eye); fg(add(g, new THREE.TorusGeometry(.05, .012, 10, 28), CB.bright, 10.75, HC - .077, 0, [Math.PI / 2, 0, 0]), FIG.bronze);
    const ring = (x) => { fg(add(g, new THREE.TorusGeometry(.102, .036, 14, 36), CB.rubber, x, HC, 0, [0, Math.PI / 2, 0]), FIG.pad); fg(add(g, new THREE.CylinderGeometry(.128, .128, .012, 36), CB.bright, x + .036, HC, 0, [0, 0, Math.PI / 2]), FIG.spacer); };
    [10.16, 10.235, 10.31, 10.385, 10.46].forEach(ring); [9.87, 9.945].forEach(ring);
    fg(add(g, new THREE.CylinderGeometry(.05, .05, .84, 20), CB.bright, 10.12, HC, 0, [0, 0, Math.PI / 2]), FIG.frame);          // central bolt
    fg(add(g, rbox(.07, .38, .42, .012), CB.follower, 9.795, HC, 0), FIG.follow);
    fg(add(g, new THREE.CylinderGeometry(.07, .07, .11, 24), CB.bright, 9.69, HC, 0, [0, 0, Math.PI / 2]), FIG.frame); [-1, 1].forEach(d => fg(add(g, rbox(.07, .06, .012, .003), CB.bright, 9.68, HC, d * .069), FIG.bolt));
    // mounting plates below the gear: support plate with guide rails, base plate and locking plate
    const mp = HC - .232;
    flat(g, slab([[10.5, .34], [10.05, .34], [10.05, -.34], [10.5, -.34]]), .022, CB.dark, mp, FIG.plate);
    flat(g, slab([[10.46, .1], [10.1, .1], [10.1, -.1], [10.46, -.1]]), .014, CB.body, mp - .02, FIG.lockpl);
    [-.17, .17].forEach(z => fg(add(g, rbox(.45, .022, .045, .004), CB.body, 10.275, mp + .022, z), FIG.yoke));
    [-.3, .3].forEach(z => [10.12, 10.275, 10.43].forEach(x => fg(add(g, new THREE.CylinderGeometry(.018, .018, .018, 6), CB.bright, x, mp - .018, z), FIG.bolt)));
    g = newPart('front_coupler', [2.6, -0.9, 0]);                                    // the pocket in the front face, with the air hoses and the electrical head
    [[.52, CB.red], [.66, CB.yellow], [-.52, CB.red], [-.66, CB.yellow]].forEach(([z, col]) => { const dz = z > 0 ? 1 : -1;
      add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3((front.x - .22), .86, z), new V3((front.x - .22) + .16, .74, z + dz * .02), new V3((front.x - .22) + .2, .58, z + dz * .05), new V3((front.x - .22) + .12, .5, z + dz * .06)]), 24, .026, 10, false), CB.rubber, 0, 0, 0);
      add(g, new THREE.CylinderGeometry(.042, .042, .08, 14), col, (front.x - .22) + .11, .49, z + dz * .062, [0, 0, 1.1]); add(g, rbox(.06, .09, .09, .012), CB.body, (front.x - .22) + .02, .87, z); });
    add(g, rbox(.14, .1, .2, .015), CB.dark, (front.x - .22) + .09, HC - .24, 0); for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(.006, .022, .022), CB.yellow, (front.x - .22) + .163, HC - .24, -.06 + i * .04);
    g = newPart('deflector', [1.4, -1.4, 0]);                                         // cattle guard across the whole front: white centre, blue ends (photographs)
    const fx = z => 12.1 - .42 * Math.pow(Math.abs(z) / 1.42, 2.4);
    [[-1.42, -.92, NM.blue], [-.92, .92, NM.white], [.92, 1.42, NM.blue]].forEach(([a, b, mat]) => { const bar = new THREE.Shape();
      for (let i = 0; i <= 16; i++) { const z = a + (b - a) * i / 16; i ? bar.lineTo(fx(z), -z) : bar.moveTo(fx(z), -z); }
      for (let i = 16; i >= 0; i--) { const z = a + (b - a) * i / 16; bar.lineTo(fx(z) - .26, -z); }
      const geo = new THREE.ExtrudeGeometry(bar, { depth: .3, bevelEnabled: true, bevelThickness: .025, bevelSize: .02, bevelSegments: 2 }); geo.rotateX(-Math.PI / 2); add(g, geo, mat, 0, .34, 0); });
    const plough = new THREE.Shape(); plough.moveTo(11.56, .34); plough.lineTo(11.32, .2); plough.lineTo(10.9, .2); plough.lineTo(11.08, .34); plough.closePath();
    add(g, new THREE.ExtrudeGeometry(plough, { depth: 2.3, bevelEnabled: false }), NM.white, 0, 0, -1.15);
    SIDES.forEach(s => add(g, new THREE.ExtrudeGeometry(plough, { depth: .09, bevelEnabled: false }), NM.blue, .004, 0, s * 1.15 - .045));
    g = newPart('horn', [0, 6.0, 0]);
    [-.14, .14].forEach(z => add(g, new THREE.CylinderGeometry(.08, .03, .4, 14), std(0xB9BEC4, .8, .35), 8.9, 3.86, z * 5.4, [0, 0, Math.PI / 2 - .2]));
    const lF = newPart('led_board', [1.0, 4.0, 0]);
    { const nu = 6, nv = 40, pos = [], uv = [], idx = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const z = .5 - 1.0 * j / nv, y = hcB(z / 1.2) + .028 + .13 * i / nu; pos.push(xAt(y, z) + .026, y + .015, z); uv.push(j / nv, i / nu); }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      add(lF, geo, new THREE.MeshBasicMaterial({ map: ledD.tex, side: THREE.DoubleSide }), 0, 0, 0, null, { noShadow: true }); }
    
  }

  /* ── L3 interior ── */
  const fx1 = isD ? 6.8 : 11.4;
  g = newPart('floor', [0, -0.45, 0]);
  add(g, new THREE.BoxGeometry(fx1 + 11.4, .06, 3.1), std(0x9AA1A9, .2, .8), (fx1 - 11.4) / 2, 1.30, 0);
  add(g, new THREE.BoxGeometry(isD ? 14.6 : 17.0, .008, .5), std(0x2B2F36, 0, 1), isD ? -1.4 : 0, 1.337, -.245, null, { noShadow: true });
  if (isD) add(g, new THREE.BoxGeometry(4.8, .06, 1.9), std(0x59626C, .3, .7), 9.2, 1.30, 0);
  const seatCC = newPart('seats', [0, 0, 0]); seatParts.cc = parts[parts.length - 1];
  const mkSeats = (gr, list, geoC, geoB, geoH, cc, cb, ch, aw = .225) => {
    const n = list.length, ic = add(gr, geoC, std(cc, .05, .85), 0, 0, 0, null, { instances: n }), ib = add(gr, geoB, std(cb, .05, .85), 0, 0, 0, null, { instances: n }), ih = add(gr, geoH, std(ch, .05, .8), 0, 0, 0, null, { instances: n }), ip = add(gr, new THREE.BoxGeometry(.1, .34, .1), std(0x5B636C, .7, .5), 0, 0, 0, null, { instances: n });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V3(1, 1, 1), tq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, .12));
    const tqR = tq.clone().invert(), dir = p => p[2] || 1;                          // p[2] = -1: seat faces -x
    list.forEach((p, i) => { const d = dir(p), t = d > 0 ? tq : tqR; ic.setMatrixAt(i, m.compose(new V3(p[0], 1.80, p[1]), q.identity(), sc)); ib.setMatrixAt(i, m.compose(new V3(p[0] - .22 * d, 2.14, p[1]), t, sc)); ih.setMatrixAt(i, m.compose(new V3(p[0] - .27 * d, 2.52, p[1]), t, sc)); ip.setMatrixAt(i, m.compose(new V3(p[0] - .05 * d, 1.57, p[1]), q.identity(), sc)); });
    [ic, ib, ih, ip].forEach(x => { x.instanceMatrix.needsUpdate = true; });
    const ia = add(gr, new THREE.BoxGeometry(.36, .045, .05), std(0x3A4048, .6, .5), 0, 0, 0, null, { instances: n });          // one armrest per seat, shared with its neighbour
    list.forEach((p, i) => ia.setMatrixAt(i, m.compose(new V3(p[0] - .02 * dir(p), 1.97, p[1] + aw), q.identity(), sc))); ia.instanceMatrix.needsUpdate = true;
  };
  const ccList = []; (isD ? DTC_SEATS : MC_SEATS).forEach(([x, zs]) => zs.forEach(z => ccList.push([x, z, x > tableX(isD) ? -1 : 1])));
  mkSeats(seatCC, ccList, rbox(.5, .12, .44, .05), rbox(.1, .62, .44, .05), rbox(.13, .2, .36, .06), 0xB69A6C, 0xB69A6C, 0xA23A6B);
  { const x = tableX(isD), w = isD ? .5 : .3, top = std(0xD7DBE0, .3, .55);        // table with a rounded aisle end, one each side
    [[-1.5, -.5 - w / 2, 1], [1.5, .05 + w / 2, -1]].forEach(([wall, end, to]) => {
      add(seatParts.cc.g, new THREE.BoxGeometry(w, .035, Math.abs(end - wall)), top, x, 2.02, (wall + end) / 2);
      add(seatParts.cc.g, new THREE.CylinderGeometry(w / 2, w / 2, .035, 20), top, x, 2.02, end);
      add(seatParts.cc.g, new THREE.CylinderGeometry(.035, .035, .68, 10), std(0x5B636C, .7, .5), x, 1.67, (wall + end) / 2);
    }); }
  if (isM || isN) {
    const seatEC = newPart('seats', [0, 0, 0]); seatParts.ec = parts[parts.length - 1];
    const ecList = []; EC_X.forEach(x => EC_Z.forEach(z => ecList.push([x, z])));
    mkSeats(seatEC, ecList, rbox(.54, .13, .54, .06), rbox(.11, .66, .54, .06), rbox(.14, .22, .42, .07), 0x6E2A3A, 0x6E2A3A, 0xB9A27A, .295);
    seatParts.ec.hide = true;
  }
  // Luggage racks from TS/DTC-6-2-001: wedge section 567 deep, underside 1,795 above the floor, in fixed module lengths.
  // Reading lights from TS/DTC-6-2-004: one group per seat row, one lamp per seat, 100 apart.
  const RW = 1.52, FL = 1.33, rackLen = isD ? [1.205, 1.955, 1.955, 1.955, 1.955, 1.685] : [1.455, 1.955, 1.955, 1.955, 1.955, 1.955, 1.955, 2.155];
  g = newPart('racks', [0, 0.25, 0]);
  SIDES.forEach(s => {
    const sh = new THREE.Shape(); [[0, 1.745], [.54, 1.795], [.567, 1.83], [.555, 1.865], [0, 1.995]].forEach(([d, h], i) => sh[i ? 'lineTo' : 'moveTo'](-s * (RW - d), FL + h));
    let x = isD ? 3.36 - .165 / 2 - .0925 : -7.435 + .0975;                        // DTC modules are dimensioned from the cab end
    rackLen.forEach(L => {
      const x0 = isD ? x - L : x;
      add(g, new THREE.ExtrudeGeometry(sh, { depth: L, bevelEnabled: false }), std(0xD7DBE0, .3, .55), x0, 0, 0, [0, Math.PI / 2, 0]);
      add(g, new THREE.BoxGeometry(L, .028, .02), M.steel, x0 + L / 2, FL + 1.83, s * (RW - .572));
      x += (isD ? -1 : 1) * (L + .005);
    });
  });
  (isD ? DTC_SEATS : MC_SEATS).forEach(([x, zs]) => { const s = Math.sign(zs[0]); zs.forEach((z, i) => add(g, new THREE.CylinderGeometry(.022, .022, .012, 10), M.led, x + (i - (zs.length - 1) / 2) * .1, FL + 1.762, s * (RW - .36), null, { noShadow: true })); });
  const cl = isD ? 15.2 : 17.8, cx = isD ? -1.3 : 0;
  g = newPart('ceiling', [0, 0.7, 0]);
  add(g, new THREE.BoxGeometry(cl, .03, 3.0), std(0xECEEF0, .1, .7), cx, 3.40, 0);
  add(g, new THREE.BoxGeometry(cl, .02, .24), std(0xB8BEC5, .6, .4), cx, 3.385, 0);
  [-.5, .5].forEach(z => add(g, new THREE.BoxGeometry(cl, .012, .05), M.led, cx, 3.382, z, null, { noShadow: true }));
  add(g, new THREE.BoxGeometry(isT ? 16.1 : cl, .15, .6), std(0xB4BBC2, .7, .4), isT ? .85 : cx, 3.47, 0);      // on the TC the normal duct stops at the low roof
  g = newPart('safety_roof', [0, 0.7, 0]);
  [-5, 0, 5].forEach(x => [-.85, .85].forEach(z => {
    if (isD && x + 2.1 > 5.5) return;
    add(g, new THREE.SphereGeometry(.07, 14, 8, 0, TAU, 0, Math.PI / 2), std(0x15181C, .3, .4), x, 3.37, z, [Math.PI, 0, 0]);
    add(g, new THREE.CylinderGeometry(.05, .05, .02, 14), std(0xFFFFFF, 0, .5), x + 1.3, 3.38, z);
    add(g, new THREE.BoxGeometry(.18, .015, .1), std(0x2B2F36, .3, .6), x + 2.1, 3.38, z);
  }));
  g = newPart('cctv', [0, 0.9, 0]);
  (isD ? [-7.6, 1.8] : [-7.6, 7.6]).forEach(x => { add(g, new THREE.SphereGeometry(.09, 14, 10, 0, TAU, 0, Math.PI / 2), dk(0x15181C, .3, .3), x, 3.385, .0, [Math.PI, 0, 0]); add(g, new THREE.CylinderGeometry(.11, .11, .02, 16), dk(0xB8BEC5, .6, .4), x, 3.395, 0); });
  g = newPart('fire_detect', [0, 0.9, 0]);
  (isD ? [-4, 3.2, 5.4] : [-4, 4]).forEach(x => { add(g, new THREE.CylinderGeometry(.075, .075, .035, 18), std(0xF2F4F6, .1, .5), x, 3.385, -.55); add(g, new THREE.CylinderGeometry(.03, .03, .012, 12), M.led, x, 3.37, -.55, null, { noShadow: true }); });
  g = newPart('extinguisher', [0, 0.9, 0]);
  (isD ? [-8.0] : [-7.36, 8.0]).forEach(x => { add(g, new THREE.CylinderGeometry(.09, .09, .5, 14), dk(0xC4302B, .3, .5), x, 1.7, -1.42); add(g, new THREE.CylinderGeometry(.045, .045, .08, 10), dk(0x15181C, .3, .5), x, 1.98, -1.42); [1.52, 1.86].forEach(y => add(g, new THREE.BoxGeometry(.2, .03, .08), M.steel, x, y, -1.5)); add(g, new THREE.CylinderGeometry(.03, .03, .012, 12), dk(0xE9ECEF, .2, .5), x, 1.78, -1.33, [Math.PI / 2, 0, 0]); });
  const hexTex = tex(256, 256, (c, w, h) => {
    c.fillStyle = '#E7E9EC'; c.fillRect(0, 0, w, h); c.strokeStyle = '#A9AEB6'; c.fillStyle = '#C7CBD1'; c.lineWidth = 2;
    for (let r = -1; r < 8; r++) for (let q = -1; q < 8; q++) { const cx0 = q * 44 + (r % 2) * 22, cy = r * 38; c.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; c.lineTo(cx0 + 21 * Math.cos(a), cy + 21 * Math.sin(a)); } c.closePath(); if ((q + r) % 3 === 0) c.fill(); c.stroke(); }
  }, [1, 1.5]);
  const pX = isD ? [-7.74, 3.4] : [-7.52, 8.22];
  g = newPart('partition', [0, 0.2, 0]);
  pX.forEach(x => {
    SIDES.forEach(s => add(g, new THREE.BoxGeometry(.06, 2.0, 1.0), new THREE.MeshStandardMaterial({ map: hexTex, roughness: .6 }), x, 2.34, s * 1.05));
    add(g, new THREE.BoxGeometry(.04, 1.9, 1.04), M.glassClear, x, 2.3, 0, null, { noShadow: true });
    add(g, new THREE.BoxGeometry(.06, .08, 1.12), M.steel, x, 1.37, 0); add(g, new THREE.BoxGeometry(.06, .08, 1.12), M.steel, x, 3.32, 0);
    add(g, new THREE.BoxGeometry(.05, .05, .05), std(0xFF4B3A, 0, .5), x - Math.sign(x) * .05, 2.6, .58);
  });
  g = newPart('pis', [0, 0.2, 0]);
  pX.forEach(x => {
    add(g, new THREE.BoxGeometry(.03, .22, .7), new THREE.MeshBasicMaterial({ color: C(0x0F1C2C) }), x - Math.sign(x) * .05, 3.2, 0);
    add(g, new THREE.PlaneGeometry(.62, .12), new THREE.MeshBasicMaterial({ map: ledD.tex }), x - Math.sign(x) * .07, 3.2, 0, [0, -Math.sign(x) * Math.PI / 2, 0]);
    SIDES.forEach(s => add(g, new THREE.BoxGeometry(.03, .34, .6), new THREE.MeshBasicMaterial({ color: C(0x16263B) }), x - Math.sign(x) * .05, 2.55, s * 1.05));
  });
  const svc = isD ? 5.3 : -8.87, svcL = isD ? 2.0 : 2.52, svcZ = isD ? 1.1 : -1.05;                             // pantry and electrical cabinet: cab end on the DTC, PP end elsewhere
  g = newPart('pantry', [0, 0.2, 0]);
  add(g, new THREE.BoxGeometry(svcL, 1.9, .95), std(0xC4CAD1, .6, .4), svc, 2.3, svcZ);
  add(g, new THREE.BoxGeometry(svcL - .1, .04, .85), std(0x8E96A0, .8, .3), svc, 2.25, svcZ);
  add(g, new THREE.BoxGeometry(svcL - .2, .6, .04), std(0x30363D, .5, .5), svc, 2.8, svcZ - Math.sign(svcZ) * .49);
  g = newPart('ecc', [0, 0.2, 0]);
  if (isD) {                                                                           // behind the cab: TCAS / TPWS rack on one side, CRW electrical panel on the other (TS/DTC-7-2-001)
    const blk = dk(0x15181C, .4, .5), unit = (w, h, z, y, col) => add(g, new THREE.BoxGeometry(.07, h, w), std(col || 0xC9CED4, .55, .4), 7.29, y, z);
    add(g, new THREE.BoxGeometry(.92, 1.9, 1.2), std(0x59626C, .5, .55), 6.76, 2.3, .92);
    add(g, new THREE.BoxGeometry(.02, 1.8, 1.12), std(0x2B2F36, .4, .6), 7.23, 2.3, .92);
    [.66, 1.16].forEach(z => { unit(.3, .34, z, 2.98); add(g, new THREE.BoxGeometry(.012, .06, .14), blk, 7.33, 3.04, z); });          // two radio units
    unit(.4, .55, 1.17, 2.4); add(g, new THREE.BoxGeometry(.012, .24, .32), dk(0x0C1D30, .3, .3), 7.33, 2.5, 1.17);                    // control unit
    unit(.42, .18, .66, 2.12);                                                                                                       // isolation box
    [.45, 1.39].forEach(z => unit(.08, .14, z, 1.85, 0x9AA2AC)); [.66, 1.16].forEach(z => unit(.4, .07, z, 1.62, 0x1F252C));           // power supplies, terminal boards
    add(g, new THREE.BoxGeometry(1.0, 1.9, 1.2), std(0x59626C, .5, .55), 6.8, 2.3, -.92);
    add(g, new THREE.BoxGeometry(.025, 1.45, 1.02), std(0xD5D9DE, .5, .45), 7.31, 2.52, -.92);
    add(g, new THREE.PlaneGeometry(.6, .11), new THREE.MeshBasicMaterial({ map: tex(384, 72, (c, w, h) => { c.fillStyle = '#D5D9DE'; c.fillRect(0, 0, w, h); c.fillStyle = '#1D232B'; c.font = '700 44px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('CRW PANEL', w / 2, h / 2); }) }), 7.325, 3.02, -.92, [0, Math.PI / 2, 0], { noShadow: true });
    for (let i = 0; i < 7; i++) { add(g, new THREE.BoxGeometry(.05, .15, .08), blk, 7.33, 1.6, -1.34 + i * .14); add(g, new THREE.BoxGeometry(.02, .03, .03), dk(i % 3 ? 0xD5D9DE : 0xC4302B, .3, .5), 7.36, 1.63, -1.34 + i * .14); }
  } else {
    add(g, new THREE.BoxGeometry(1.835, 1.9, .95), std(0x59626C, .5, .55), -9.22, 2.3, 1.1);
    for (let i = 0; i < 6; i++) add(g, new THREE.BoxGeometry(1.635, .02, .02), std(0x2B2F36, .4, .6), -9.22, 1.6 + i * .06, .61);
  }
  if (isD) { const seat = (x, z, s) => { add(g = parts.find(p => p.id === 'seats').g, rbox(.38, .07, .4, .02), std(0x39414A, .3, .7), x, 1.78, z); add(g, rbox(.38, .45, .07, .02), std(0x39414A, .3, .7), x, 2.05, z + s * .2); };
    [5.9, 5.5, 5.1].forEach(x => seat(x, -1.28, -1)); seat(4.45, 1.28, 1); [-8.85, -9.3].forEach(x => seat(x, 1.28, 1)); }          // crew tip-up seats and the pair by the far door
  if (!isD) [-.75, -1.22].forEach(z => { const sg = seatParts.cc.g; add(sg, rbox(.38, .07, .4, .02), std(0x39414A, .3, .7), -10.5, 1.78, z); add(sg, rbox(.07, .45, .38, .02), std(0x39414A, .3, .7), -10.7, 2.05, z); });
  g = newPart('lavatory', [0, 0.2, 0]);
  if (isD) {                                                                           // one accessible lavatory beyond the far partition, curved wall to the vestibule
    add(g, new THREE.BoxGeometry(1.5, 2.0, 1.45), std(0xE6E9EC, .1, .65), -8.6, 2.32, -.84);
    add(g, new THREE.CylinderGeometry(.72, .72, 2.0, 24, 1, false, Math.PI, Math.PI), std(0xE6E9EC, .1, .65), -9.35, 2.32, -.84);
    add(g, new THREE.BoxGeometry(1.0, 1.75, .04), std(0xB9C4CF, .2, .6), -8.6, 2.3, -.1);
    add(g, new THREE.BoxGeometry(.14, .06, .03), new THREE.MeshBasicMaterial({ color: C(0x2ECC71) }), -8.6, 3.16, -.09);
    add(g, rbox(.5, .4, .38, .12), std(0xF4F5F6, .1, .3), -9.3, 1.6, -1.1);
  } else SIDES.forEach(s => {                                                          // two cubicles, 1,890 mm long, at the NPP end
    add(g, new THREE.BoxGeometry(1.9, 2.0, 1.0), std(0xE6E9EC, .1, .65), 9.25, 2.32, s * 1.05);
    add(g, new THREE.BoxGeometry(.8, 1.75, .04), std(0xB9C4CF, .2, .6), 9.6, 2.3, s * .54);
    add(g, new THREE.BoxGeometry(.14, .06, .03), new THREE.MeshBasicMaterial({ color: C(0x2ECC71) }), 9.6, 3.16, s * .54);
    add(g, rbox(.5, .4, .38, .12), std(0xF4F5F6, .1, .3), 9.8, 1.6, s * 1.05);
  });
  g = newPart('blinds', [0, 0.35, 0]); const gB2 = newPart('blinds', [0, 0.35, 0]);
  [[g, 1], [gB2, -1]].forEach(([gr, s]) => { const bm = std(0xE9DFC9, .0, .9); WX.forEach((wx, i) => { const h = .22 + ((i * 7 + (s > 0 ? 0 : 3)) % 5) * .1; add(gr, new THREE.BoxGeometry(1.42, h, .014), bm, wx, 2.93 - h / 2, s * 1.57, null, { noShadow: true }); add(gr, new THREE.BoxGeometry(1.42, .018, .03), M.steel, wx, 2.93 - h, s * 1.565); }); });
  if (isD) {
    g = newPart('cab_desk', [1.4, 0.3, 0]);
    const bk = dk(0x39414A, .3, .6);
    add(g, new THREE.BoxGeometry(.04, 1.9, .6), M.glassClear, 7.32, 2.3, 0, null, { noShadow: true });
    SIDES.forEach(z => add(g, new THREE.BoxGeometry(.08, 2.1, .06), std(0xD9DDE2, .1, .7), 7.32, 2.37, z * .33));
    const face = dk(0x565F6A, .35, .55), trim = dk(0xC9CED4, .5, .45), black = dk(0x15181C, .4, .5);
    const cyl = (gr, r, l, m, x, y, z, rot) => add(gr, new THREE.CylinderGeometry(r, r, l, 20), m, x, y, z, rot);
    const lcd = draw => new THREE.MeshBasicMaterial({ map: tex(256, 180, (c, w, h) => { c.fillStyle = '#06101C'; c.fillRect(0, 0, w, h); draw(c, w, h); }) });
    const label = (c, t, col) => { c.fillStyle = col || '#7FD0FF'; c.font = '700 24px Arial'; c.fillText(t, 14, 32); };
    add(g, rbox(.55, .84, 2.3, .05), bk, 9.8, 1.74, 0);                                                           // cabinet under the desk
    add(g, rbox(.66, .05, 2.36, .03), face, 9.72, 2.18, 0);                                                        // work surface
    [-.92, .92].forEach(z => { add(g, new THREE.BoxGeometry(.02, .74, .26), face, 9.502, 1.74, z); add(g, new THREE.BoxGeometry(.012, .09, .09), black, 9.488, 1.82, z); });   // end lockers with keypads
    [-.52, .52].forEach(z => { add(g, new THREE.BoxGeometry(.02, .36, .42), black, 9.502, 1.86, z); add(g, new THREE.BoxGeometry(.02, .13, .42), face, 9.497, 1.5, z); });     // footwells and drawers
    add(g, new THREE.BoxGeometry(.02, .76, .36), face, 9.502, 1.74, 0); [[-.07, 1.86], [.07, 1.86], [-.07, 1.68], [.07, 1.68]].forEach(([z, y]) => add(g, new THREE.BoxGeometry(.015, .11, .09), black, 9.488, y, z));   // middle cabinet
    add(g, rbox(.2, .34, 2.26, .05), bk, 9.98, 2.37, 0);                                                          // instrument cowl
    const panel = (w, h, z, mat) => add(g, new THREE.PlaneGeometry(w, h), mat, 9.848, 2.37, z, [0, -Math.PI / 2, 0], { noShadow: true });
    const screenAt = (z, draw) => { add(g, new THREE.BoxGeometry(.015, .25, .33), black, 9.862, 2.37, z); panel(.28, .2, z, lcd(draw)); };
    screenAt(-.68, (c, w) => { label(c, 'TCAS'); c.strokeStyle = '#2ECC71'; c.lineWidth = 8; c.beginPath(); c.arc(w / 2, 120, 44, Math.PI * .8, Math.PI * 2.2); c.stroke(); });
    screenAt(-.32, (c, w) => { label(c, 'TCMS'); for (let i = 0; i < 9; i++) { c.fillStyle = i === 4 ? '#FFB000' : '#2ECC71'; c.fillRect(18 + (i % 3) * 78, 52 + Math.floor(i / 3) * 40, 62, 28); } });
    screenAt(.76, (c, w) => { label(c, 'CCTV', '#E8EDF2'); for (let i = 0; i < 4; i++) { c.fillStyle = ['#33424F', '#3D4C58', '#47525C', '#2B3844'][i]; c.fillRect(14 + (i % 2) * 118, 46 + Math.floor(i / 2) * 66, 110, 60); } });
    cyl(g, .1, .02, black, 9.855, 2.37, 0, [0, 0, Math.PI / 2]); add(g, new THREE.SphereGeometry(.055, 16, 10), trim, 9.835, 2.4, 0);
    add(g, new THREE.BoxGeometry(.012, .25, .42), trim, 9.858, 2.37, .34);                                         // switches, indicators and a small display
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) cyl(g, .016, .02, [black, black, dk(0x2ECC71, .2, .5), dk(0xC4302B, .2, .5)][r === 0 ? (k + 2) % 4 : 0], 9.846, 2.45 - r * .052, .18 + k * .045, [0, 0, Math.PI / 2]);
    panel(.14, .09, .44, lcd((c, w, h) => { c.fillStyle = '#7FD0FF'; c.fillRect(20, 40, w - 40, 100); }));
    [[-1.06, 2.42], [-.99, 2.32], [1.03, 2.37]].forEach(([z, y]) => { cyl(g, .058, .03, black, 9.868, y, z, [0, 0, Math.PI / 2]); cyl(g, .044, .034, std(0xEDEFF2, .1, .4), 9.866, y, z, [0, 0, Math.PI / 2]); add(g, new THREE.BoxGeometry(.004, .035, .006), dk(0xC4302B, .3, .5), 9.846, y + .012, z, [-.5, 0, 0]); });
    cyl(g, .045, .06, black, 9.55, 2.23, -.55); add(g, new THREE.BoxGeometry(.05, .2, .05), black, 9.55, 2.34, -.55, [0, 0, .3]); add(g, rbox(.07, .05, .16, .02), dk(0xC4302B, .3, .5), 9.52, 2.45, -.55);   // master controller
    [-.55, .55].forEach(z => { add(g, rbox(.5, .1, .5, .06), dk(0x1F252C, .1, .9), 8.75, 1.82, z); add(g, rbox(.1, .72, .48, .05), dk(0x1F252C, .1, .9), 8.5, 2.2, z); add(g, rbox(.08, .2, .28, .04), dk(0x1F252C, .1, .9), 8.47, 2.66, z); cyl(g, .045, .45, M.steel, 8.75, 1.55, z); });   // the two cab seats
    [-1.0, 1.0].forEach(z => { cyl(g, .07, .05, trim, 9.25, 3.34, z); add(g, new THREE.SphereGeometry(.052, 14, 10), black, 9.25, 3.3, z); });   // cab cameras
    g = newPart('cab_light', [0.8, 1.3, 0]);
    add(g, new THREE.CylinderGeometry(.13, .13, .03, 20), lampMat(0xFFF1D8, 0x8A8F94), 8.75, 3.72, 0, null, { noShadow: true });
    add(g, new THREE.BoxGeometry(.02, .025, 2.2), lampMat(0xBFDFFF, 0x4C5560), 9.5, 2.13, 0, null, { noShadow: true });
    glowAt(g, 8.75, 3.62, 0, .9, 0xFFE6BF, .05, .45);
    [[0xFFE6BF, 6, 1.5, 8.6, 3.2, .5], [0x9CC8FF, 3.4, .9, 9.0, 2.4, .3]].forEach(([col, dist, base, x, y, day]) => { const pl = new THREE.PointLight(col, 0, dist, 1.5); pl.position.set(x, y, 0); g.add(pl); lights.push({ l: pl, base, day }); });
  }

  /* ── lights, door gear and small fittings (all coaches) ── */
  const lampWhite = lampMat(0xFFFBEF, 0x8A8F94), lampGreen = lampMat(0x2ECC71, 0x1B3A2A), lampRed = lampMat(0xFF3B30, 0x3A1B18), lampCool = lampMat(0xDDEEFF, 0x6E747B);
  g = newPart('saloon_lights', [0, 0.9, 0]);
  WX.forEach(wx => SIDES.forEach(s => add(g, new THREE.BoxGeometry(.9, .012, .2), lampWhite, wx, 3.372, s * .78, null, { noShadow: true })));
  dX.forEach(x => add(g, new THREE.BoxGeometry(.6, .012, .5), lampWhite, x, 3.372, 0, null, { noShadow: true }));
  (isD ? [-8, -4, 0, 3.2] : [-8, -4, 0, 4, 8]).forEach(x => { const pl = new THREE.PointLight(0xFFEBD0, 0, 6.5, 1.4); pl.position.set(x, 3.1, 0); g.add(pl); lights.push({ l: pl, base: 1.1, day: .45 }); });
  const dlA = newPart('door_lamps', [0, 0.2, 1.4]), dlB = newPart('door_lamps', [0, 0.2, -1.4]), opA = newPart('door_operator', [0, 0.9, 0]), opB = newPart('door_operator', [0, 0.9, 0]);
  [[dlA, opA, 1], [dlB, opB, -1]].forEach(([gr, op, s]) => dX.forEach(x => {
    add(gr, new THREE.BoxGeometry(.22, .09, .03), dk(0x15181C, .3, .5), x, 3.2, s * 1.632);
    add(gr, new THREE.BoxGeometry(.07, .05, .012), lampGreen, x - .05, 3.2, s * 1.65, null, { noShadow: true }); add(gr, new THREE.BoxGeometry(.07, .05, .012), lampRed, x + .05, 3.2, s * 1.65, null, { noShadow: true });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.5), new THREE.MeshBasicMaterial({ map: glowTex, color: C(0xFFE9B8), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(x, -.28, s * 1.95); pool.renderOrder = 4; gr.add(pool); glows.push({ m: pool.material, o: pool, d: 0, n: .7 });
    add(op, new THREE.BoxGeometry(1.5, .16, .1), dk(0x59626C, .5, .5), x, 3.25, s * 1.52);                                    // operator box above the door, inside
    add(op, new THREE.CylinderGeometry(.05, .05, .16, 14), dk(0x20252B, .5, .5), x + .62, 3.25, s * 1.45, [Math.PI / 2, 0, 0]);
    add(op, new THREE.BoxGeometry(1.3, .025, .03), M.steel, x, 3.16, s * 1.48); add(op, new THREE.BoxGeometry(.12, .07, .05), dk(0x3A4048, .6, .5), x - .2, 3.16, s * 1.46);
  }));
  if (isD) SIDES.forEach(s => add(dlA, new THREE.SphereGeometry(.06, 12, 8), lampRed, 5.93, 3.2, s * 1.625));
  g = newPart('handrails', [0, 0.2, 0]);
  dX.forEach(x => SIDES.forEach(s => [-.55, .55].forEach(d => add(g, new THREE.CylinderGeometry(.022, .022, 1.95, 10), M.steel, x + d, 2.3, s * 1.3))));
  g = newPart('pea_unit', [0, 0.2, 0]);
  dX.forEach(x => SIDES.forEach(s => { add(g, new THREE.BoxGeometry(.12, .2, .04), std(0xC4302B, .3, .5), x + .8, 2.15, s * 1.53); add(g, new THREE.BoxGeometry(.03, .03, .01), lampGreen, x + .8, 2.23, s * 1.553, null, { noShadow: true }); add(g, new THREE.CylinderGeometry(.03, .03, .01, 12), dk(0x15181C, .4, .5), x + .8, 2.1, s * 1.553, [Math.PI / 2, 0, 0]); }));
  g = newPart('charging_points', [0, 0.2, 0]);
  WX.forEach(wx => SIDES.forEach(s => { add(g, new THREE.BoxGeometry(.13, .09, .03), dk(0x20252B, .4, .5), wx + .35, 1.66, s * 1.545); add(g, new THREE.BoxGeometry(.02, .02, .01), lampGreen, wx + .35, 1.7, s * 1.562, null, { noShadow: true }); }));
  g = newPart('emerg_light', [0, 0.3, 0]);
  dX.forEach(x => SIDES.forEach(s => { [-.65, .65].forEach(d => add(g, new THREE.BoxGeometry(.16, .07, .03), lampCool, x + d, 1.55, s * 1.55, null, { noShadow: true })); }));
  dX.forEach(x => add(g, new THREE.BoxGeometry(.3, .02, .1), lampCool, x, 3.37, .45, null, { noShadow: true }));

  /* ── L4 underframe + equipment ── */
  const uf1 = isD ? 7.5 : 11.4, ul = uf1 + 11.4, uc = (uf1 - 11.4) / 2;
  g = newPart('underframe', [0, -0.9, 0]);
  SIDES.forEach(s => add(g, new THREE.BoxGeometry(ul, .3, .12), std(0x6A737E, .6, .5), uc, 1.15, s * 1.38));
  add(g, new THREE.BoxGeometry(ul, .3, .3), std(0x59626C, .6, .5), uc, 1.15, 0);
  for (let x = -10.5; x <= uf1 - .9; x += 1.5) add(g, new THREE.BoxGeometry(.12, .2, 2.7), std(0x6A737E, .6, .5), x, 1.15, 0);
  [-7.45, 7.45].forEach(x => add(g, new THREE.BoxGeometry(.8, .3, 2.8), std(0x474F59, .6, .5), x, 1.12, 0));
  if (isD) { add(g, new THREE.BoxGeometry(3.4, .26, 1.7), std(0x59626C, .6, .5), 9.7, 1.14, 0); SIDES.forEach(s => add(g, new THREE.BoxGeometry(3.4, .26, .1), std(0x6A737E, .6, .5), 9.7, 1.14, s * .85)); }
  g = newPart('cover_sheet', [0, -1.3, 0]);
  add(g, new THREE.BoxGeometry(ul, .014, 3.0), std(0x8B939C, .85, .4), uc, .96, 0); if (isD) add(g, new THREE.BoxGeometry(3.4, .014, 1.7), std(0x8B939C, .85, .4), 9.7, .96, 0);
  g = newPart('cable_duct', [0, -1.0, 0]); SIDES.forEach(s => { add(g, new THREE.BoxGeometry(10.8, .05, .2), std(0x3E4650, .6, .5), 0, .9, s * 1.22); add(g, new THREE.BoxGeometry(10.8, .12, .015), std(0x3E4650, .6, .5), 0, .94, s * 1.31); });
  const eq = (id, vy) => newPart(id, [0, vy, 0]), V = -1.7, cyl = (gr, r, l, m, x, y, z, rot) => add(gr, new THREE.CylinderGeometry(r, r, l, 22), m, x, y, z, rot);
  /* 1,100 L fresh-water tank: a 750 mm cylinder lying across the coach, held by two straps */
  const tank = x => { g = eq('water_tank', V); const rot = [Math.PI / 2, 0, 0]; cyl(g, .375, 2.45, std(0xAEB6BF, .85, .35), x, .71, 0, rot); [-.8, .8].forEach(z => cyl(g, .388, .06, std(0x4B535B, .6, .5), x, .71, z, rot)); cyl(g, .05, .1, dk(0x20252B), x, 1.1, .2); };
  if (isM) {
    g = eq('ltc', V);                                                                      // two converters, one each side of the coach centre
    [[-3.31, 1.86], [3.36, 1.8]].forEach(([x, w]) => {
      add(g, rbox(w, .62, 1.9, .05), std(0x3E4C5E, .55, .45), x, .73, 0); add(g, rbox(w - .2, .05, 1.7, .03), std(0x5E6F85, .55, .45), x, 1.06, 0);
      for (let i = 0; i < 6; i++) add(g, new THREE.BoxGeometry(.05, .5, .04), std(0x2A3440, .6, .5), x - w / 2 + .2 + i * (w - .4) / 5, .72, .96);
      add(g, new THREE.BoxGeometry(.4, .18, .02), std(0xE9ECEF, 0, .6), x, .78, -.96);
    });
    g = eq('bcr', V);
    add(g, rbox(.55, .36, .95, .04), std(0x8A5A2B, .6, .5), 1.42, .86, 0); add(g, rbox(.36, .2, .8, .03), std(0x6E4522, .6, .5), 1.42, .59, 0); for (let i = 0; i < 6; i++) add(g, new THREE.BoxGeometry(.48, .015, .97), std(0x20150C, .4, .6), 1.42, .73 + i * .048, 0);
    g = eq('cc415', V); add(g, rbox(.5, .4, .6, .04), std(0x4F5B6B, .5, .5), 2.16, .78, .95); add(g, new THREE.BoxGeometry(.3, .16, .02), std(0xE9ECEF, 0, .6), 2.16, .81, 1.26);
    tank(.01);
    g = eq('ep_panel', V); [[-4.72, .6, .8], [4.72, .6, .8]].forEach(([x, w, d]) => { add(g, rbox(w, .45, d, .04), std(0x4B5766, .55, .5), x, .73, 0); cyl(g, .05, .1, std(0xD33F33, .4, .5), x, .98, .15); cyl(g, .018, d + .5, std(0xAEB6BF, .8, .35), x + .1, .6, 0, [Math.PI / 2, 0, 0]); });
    g = eq('reservoir', V); [-1.91, -1.22].forEach(x => cyl(g, .235, 1.0, std(0x6F7A86, .75, .4), x, .83, 0, [Math.PI / 2, 0, 0]));
    g = eq('converter_cooler', V);
    add(g, rbox(1.7, .42, .26, .04), std(0x5B6676, .55, .45), -3.31, .74, -1.12); for (let i = 0; i < 11; i++) add(g, new THREE.BoxGeometry(.02, .36, .24), std(0x3B4452, .6, .5), -4.06 + i * .15, .74, -1.12);
    cyl(g, .1, .3, std(0x2B6A68, .5, .5), -2.28, .74, -1.12, [0, 0, Math.PI / 2]); add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(-2.5, .78, -1.12), new V3(-2.35, .9, -1.0), new V3(-2.45, .8, -.94)]), 12, .025, 8, false), M.rubber, 0, 0, 0);
    g = eq('line_reactor', V);
    add(g, rbox(.8, .4, .8, .05), std(0x4A4F57, .5, .5), -6.4, .74, 0); for (let i = 0; i < 6; i++) cyl(g, .33, .035, std(0xB87333, .85, .4), -6.4, .6 + i * .05, 0, [Math.PI / 2, 0, 0]);
    [-.2, .2].forEach(z => add(g, new THREE.BoxGeometry(.5, .06, .06), std(0x9AA3AD, .8, .4), -6.4, .96, z)); cyl(g, .045, .1, std(0xC7B79A, .1, .4), -6.4, 1.0, 0);
    g = eq('bcr_fan', V);
    cyl(g, .26, .26, std(0x4A4F57, .5, .5), 1.42, .74, -.98, [0, 0, 0]); cyl(g, .2, .02, dk(0x1B2027, .4, .6), 1.42, .88, -.98); for (let i = 0; i < 6; i++) add(g, new THREE.BoxGeometry(.18, .012, .05), std(0x9AA3AD, .6, .5), 1.42 + Math.cos(i * TAU / 6) * .09, .895, -.98 + Math.sin(i * TAU / 6) * .09, [0, -i * TAU / 6, 0]);
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(1.42, .58, -.9), new V3(1.42, .56, -.6), new V3(1.42, .6, -.45)]), 10, .08, 8, false), std(0x4A4F57, .5, .5), 0, 0, 0);
  }
  if (isT) {
    g = eq('transformer', V);
    add(g, rbox(3.4, .62, 1.5, .05), std(0x4A5A4E, .5, .5), -2.4, .66, 0); add(g, rbox(3.1, .05, 1.3, .03), std(0x657A6B, .5, .5), -2.4, .985, 0);
    for (let i = 0; i < 14; i++) add(g, new THREE.BoxGeometry(.035, .5, .26), std(0x3B483F, .6, .5), -3.85 + i * .22, .66, .88);
    [-3.0, -1.8].forEach(x => { cyl(g, .05, .22, std(0xC7B79A, .1, .4), x, 1.06, 0); cyl(g, .075, .03, std(0xC7B79A, .1, .4), x, 1.0, 0); });
    g = eq('tx_conservator', V);
    cyl(g, .16, 2.3, std(0x4A5A4E, .5, .5), -2.4, .76, .98, [0, 0, Math.PI / 2]); add(g, rbox(.16, .16, .18, .03), std(0xC4B27A, .3, .5), -1.5, .82, .84); cyl(g, .035, .22, std(0x20252B, .5, .5), -1.5, .9, .92, [Math.PI / 2, 0, 0]);
    add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(-1.5, .8, .78), new V3(-1.5, .9, .84)]), 6, .03, 8, false), M.rubber, 0, 0, 0); cyl(g, .035, .06, std(0xE9ECEF, .1, .5), -3.2, .93, 1.08);
    g = eq('tx_cooler', V);
    for (let i = 0; i < 12; i++) add(g, new THREE.BoxGeometry(.03, .5, .32), std(0x4A5A4E, .5, .5), -3.6 + i * .17, .72, -.98); cyl(g, .09, .26, std(0x2B6A68, .5, .5), -1.4, .72, -.98, [0, 0, Math.PI / 2]);
    g = eq('acu', V);
    add(g, rbox(1.27, .44, 1.3, .05), std(0x5B6676, .55, .45), 3.5, .84, 0); for (let i = 0; i < 2; i++) add(g, new THREE.CircleGeometry(.16, 24), dk(0x1B2027, .4, .6), 3.2 + i * .6, .84, .66);
    add(g, new THREE.BoxGeometry(1.1, .04, 1.1), std(0x7B8797, .55, .45), 3.5, 1.075, 0);
    tank(2.23);
    g = eq('reservoir', V); [1.12, 1.54].forEach(x => cyl(g, .18, 1.0, std(0x6F7A86, .75, .4), x, .72, 0, [Math.PI / 2, 0, 0]));
    g = eq('ep_panel', V); [[-4.62, .58, .8], [4.69, .58, .8], [.06, 1.62, .8]].forEach(([x, w, d]) => { add(g, rbox(w, .45, d, .04), std(0x4B5766, .55, .5), x, .73, 0); cyl(g, .05, .1, std(0xD33F33, .4, .5), x, .98, .15); cyl(g, .018, d + .5, std(0xAEB6BF, .8, .35), x + .1, .6, 0, [Math.PI / 2, 0, 0]); });
  }
  if (isD) {
    /* positions from the DTC general arrangement, gangway end (-x) to cab end */
    g = eq('compressor', V);
    add(g, rbox(.54, .5, 1.2, .05), std(0x4A5B72, .55, .45), -2.83, .68, 0); [-.3, .3].forEach(z => cyl(g, .11, .3, std(0x8D959E, .8, .35), -2.83, 1.0, z)); cyl(g, .18, .5, std(0x2B6A68, .45, .55), -2.83, .66, .82, [Math.PI / 2, 0, 0]);
    g = eq('battery', V); add(g, rbox(1.7, .57, 1.2, .05), std(0x6B5E3A, .45, .55), .79, .675, 0); for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(.04, .02, 1.1), std(0x3C3523, .4, .6), .19 + i * .4, .965, 0);
    g = eq('charger', V); add(g, rbox(1.2, .5, 1.0, .04), std(0x3E4C5E, .55, .45), 3.65, .72, 0); for (let i = 0; i < 7; i++) add(g, new THREE.BoxGeometry(.03, .38, .04), std(0x2A3440, .6, .5), 3.2 + i * .15, .7, .52);
    tank(2.45);
    g = eq('reservoir', V); cyl(g, .29, 2.0, std(0x6F7A86, .75, .4), -3.55, .71, 0, [Math.PI / 2, 0, 0]);
    g = eq('ep_panel', V); [[4.79, .52, .8], [-1.52, 2.18, .8], [-4.53, .63, .8]].forEach(([x, w, d]) => { add(g, rbox(w, .48, d, .04), std(0x4B5766, .55, .5), x, .75, 0); cyl(g, .05, .1, std(0xD33F33, .4, .5), x, 1.01, .15); cyl(g, .018, d + .5, std(0xAEB6BF, .8, .35), x + .1, .6, 0, [Math.PI / 2, 0, 0]); });
  }
  if (isN) {
    g = eq('cc415', V); add(g, rbox(1.4, .45, .9, .04), std(0x4F5B6B, .5, .5), -3.4, .72, 0); for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(.02, .3, .6), dk(0x2A3440), -3.9 + i * .3, .72, .46);
    tank(-.9);
    g = eq('reservoir', V); [1.3, 1.8].forEach(x => cyl(g, .18, 1.0, std(0x6F7A86, .75, .4), x, .72, 0, [Math.PI / 2, 0, 0]));
    g = eq('ep_panel', V); [[-4.7, .6, .8], [4.7, .6, .8], [3.3, .5, .7]].forEach(([x, w, d]) => { add(g, rbox(w, .45, d, .04), std(0x4B5766, .55, .5), x, .73, 0); cyl(g, .05, .1, std(0xD33F33, .4, .5), x, .98, .15); cyl(g, .018, d + .5, std(0xAEB6BF, .8, .35), x + .1, .6, 0, [Math.PI / 2, 0, 0]); });
  }
  if (!isD) { g = eq('bio_tank', V); [-10.75, 10.75].forEach(x => { add(g, rbox(1.4, .42, 1.6, .08), std(0x8D8A6E, .6, .5), x, .56, 0); cyl(g, .04, .1, dk(0x20252B), x - .2, .82, 0); }); }   // one under each vestibule (side views, TS/MC and TC-9-0-001)
  g = eq('iv_coupler', V);
  ends.forEach(e => [-.5, .5].forEach(z => add(g, rbox(.45, .32, .42, .05), std(0x39414A, .5, .55), e * 10.6, .84, z)));
  const perf = tex(64, 64, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#000'; for (let y = 4; y < h; y += 8) for (let x = 4 + ((y / 8) % 2) * 4; x < w; x += 8) { c.beginPath(); c.arc(x, y, 2.2, 0, TAU); c.fill(); } }, [14, 4]);
  g = newPart('shroud', [0, -1.9, 0]);
  [-5.95, 5.95].forEach(x => add(g, new THREE.BoxGeometry(.02, .55, 2.4), new THREE.MeshStandardMaterial({ color: C(0x3B4048), metalness: .7, roughness: .5, alphaMap: perf, alphaTest: .5, transparent: false, side: THREE.DoubleSide }), x, .68, 0));

  /* ── L5 bogies ── */
  [-7.45, 7.45].forEach(bx => {
    const root = new THREE.Group(); root.position.x = bx; coachGroup.add(root);
    const res = buildBogie(root, { trailer: !isM, dtc: isD, front: bx > 0 });
    res.comps.forEach(c => parts.push({ g: c.g, vec: new V3(c.vec[0], c.vec[1] - 2.55, c.vec[2]), layer: 5, id: c.id, bogieRoot: root }));
    res.spin.forEach(s => { s.obj.userData.spin = true; spinners.push(s); });
  });
  redrawDecals();
  oheParts.forEach(r => parts.push(r)); ohePicks.forEach(m => picks.push(m));
  scene.updateMatrixWorld(true);
  parts.forEach(p => { p.center = new THREE.Box3().setFromObject(p.g).getCenter(new V3()); });
}

function buildTrack() {
  trackGroup = new THREE.Group(); scene.add(trackGroup);
  const gravel = tex(256, 256, (c, w, h) => { c.fillStyle = '#8B8C8C'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 90 + Math.random() * 110 | 0; c.fillStyle = `rgb(${v},${v},${v - 4})`; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.4, 0, TAU); c.fill(); } }, [200, 3]);
  gravelTex = gravel;
  const balMat = new THREE.MeshStandardMaterial({ map: gravel, roughness: 1 });
  const bal = new THREE.Mesh(new THREE.BoxGeometry(400, .5, 4.4), balMat);
  bal.position.y = -.55; bal.receiveShadow = true; trackGroup.add(bal);
  [-1, 1].forEach(sg => { const sh = new THREE.Mesh(new THREE.BoxGeometry(400, .3, 1.1), balMat); sh.position.set(0, -.52, sg * 2.65); sh.rotation.x = -sg * .42; sh.receiveShadow = true; trackGroup.add(sh); });      // sloping ballast shoulders
  const trough = new THREE.Mesh(new THREE.BoxGeometry(400, .2, .34), std(0x8D9096, 0, .9)); trough.position.set(0, -.4, 3.0); trough.receiveShadow = true; trackGroup.add(trough);                         // signal-cable trough
  const lid = new THREE.Mesh(new THREE.BoxGeometry(400, .03, .36), std(0x6E7176, 0, .9)); lid.position.set(0, -.285, 3.0); lid.receiveShadow = true; trackGroup.add(lid);
  const rm = std(0x8A9099, .9, .4);
  [-.838, .838].forEach(z => {
    [[.04, .07, -.02], [.1, .02, -.09], [.025, .15, -.1595]].forEach(([h, w, y]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(400, h, w), rm); m.position.set(0, y, z); m.castShadow = true; m.receiveShadow = true; trackGroup.add(m); });
  });
  const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(.26, .2, 2.6), std(0x7C7F83, .1, .9), 667);
  const mm = new THREE.Matrix4(); for (let i = 0; i < 667; i++) { mm.makeTranslation(-200 + i * .6, -.27, 0); sl.setMatrixAt(i, mm); } sl.receiveShadow = true; sl.castShadow = true; trackGroup.add(sl); sleepers = sl;
  trackFit = [];                                                                                        // rail pads and spring clips, one set per sleeper
  const fit = (geo, mat, offs) => { const im = new THREE.InstancedMesh(geo, mat, 667 * offs.length); im.castShadow = false; im.receiveShadow = true; trackGroup.add(im); trackFit.push({ im, offs }); };
  fit(new THREE.BoxGeometry(.2, .014, .22), std(0x1F2327, 0, .9), [[0, -.165, -.838], [0, -.165, .838]]);
  fit(new THREE.BoxGeometry(.05, .03, .045), std(0x9AA3AD, .8, .4), [[0, -.135, -.925], [0, -.135, -.751], [0, -.135, .751], [0, -.135, .925]]);
  [30, 90, 150, 210, 270, 330, 390, 450].forEach(b => { const o = new THREE.Group(); const tag = new THREE.Mesh(new THREE.BoxGeometry(.55, .035, .3), std(0xE5B800, .2, .6)); tag.position.set(0, -.15, 0); const cap = new THREE.Mesh(new THREE.BoxGeometry(.4, .012, .2), std(0x1B1F24, .3, .5)); cap.position.set(0, -.13, 0); o.add(tag, cap); trackGroup.add(o); scen.push({ o, base: b % 400 }); });   // Kavach RFID tags between the rails
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(160, 40), new THREE.ShadowMaterial({ opacity: .22 })); sh.rotation.x = -Math.PI / 2; sh.position.y = -.81; sh.receiveShadow = true; trackGroup.add(sh);
  groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ color: C(0x0A0A0A), roughness: 1, metalness: 0 }));
  groundMesh.rotation.x = -Math.PI / 2; groundMesh.position.y = -.84; groundMesh.receiveShadow = true; groundMesh.visible = false; trackGroup.add(groundMesh);
  const mastM = std(0x6E7680, .6, .5);                                   // trackside scenery that scrolls past when the train runs
  buildOHE();
  [30, 130, 230, 330].forEach((b, k) => { const o = new THREE.Group(), col = k % 2 ? 0xFF3B30 : 0x2ECC71; const pole = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 3.4, 8), mastM); pole.position.set(0, 1.0, 3.5); const head = new THREE.Mesh(new THREE.BoxGeometry(.3, .8, .2), std(0x15181C, .3, .6)); head.position.set(0, 2.9, 3.5);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(.1, 16), new THREE.MeshBasicMaterial({ color: C(col) })); lens.position.set(0, 3.0, 3.4); lens.rotation.y = Math.PI; o.add(pole, head, lens);
    const gl = glowAt(o, 0, 3.0, 3.3, 1.2, col, .3, 1, false, scenGlows); gl.m.opacity = .3; trackGroup.add(o); scen.push({ o, base: b }); });
  [0, 100, 200, 300].forEach(b => { const o = new THREE.Group(), km = new THREE.Mesh(new THREE.BoxGeometry(.14, .6, .34), std(0xE9ECEF, .1, .7)); km.position.set(0, 0, 3.2); km.castShadow = true; o.add(km); trackGroup.add(o); scen.push({ o, base: b }); });
  stepScenery();
}
function buildOHE() {                                                      // overhead line: ten 40 m spans, each a mast, cantilever, contact and messenger wires, droppers and return wire
  oheRoot = new THREE.Group(); scene.add(oheRoot);
  const p0 = parts.length, k0 = picks.length, NS = { noShadow: true };
  const steel = std(0x6E7680, .6, .5), cop = new THREE.MeshStandardMaterial({ color: C(0xB87333), metalness: .9, roughness: .4 }), ins = new THREE.MeshStandardMaterial({ color: C(0x9A5B2E), metalness: .1, roughness: .35 }), conc = std(0x8D9096, 0, .9), wire = std(0x8D959E, .8, .5);
  const rod = (g, a, b, r, m, o) => { const d = b.clone().sub(a), mesh = addMesh(g, new THREE.CylinderGeometry(r, r, d.length(), 8), m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, null, o); mesh.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); return mesh; };
  for (let k = 0; k < 10; k++) {
    const u = new THREE.Group(); oheRoot.add(u); scen.push({ o: u, base: k * 40 });
    const st0 = k % 2 ? -.2 : .2, st1 = -st0, zc = x => st0 + (st1 - st0) * x / 40, my = x => 6.95 - 2 * (x / 40) * (1 - x / 40);
    let g = newPart('ohe_mast', [0, 0, 0], u);
    [-1, 1].forEach(sg => addMesh(g, new THREE.BoxGeometry(.26, 8.4, .025), steel, 0, 3.6, -3.1 + sg * .135));             // I-section mast: two flanges and a web
    addMesh(g, new THREE.BoxGeometry(.025, 8.4, .27), steel, 0, 3.6, -3.1); addMesh(g, new THREE.BoxGeometry(.7, .6, .7), conc, 0, -.55, -3.1); addMesh(g, new THREE.BoxGeometry(.46, .035, .46), steel, 0, -.2, -3.1);
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => { addMesh(g, new THREE.CylinderGeometry(.02, .02, .1, 6), steel, a * .19, -.12, -3.1 + b * .19); addMesh(g, new THREE.CylinderGeometry(.034, .034, .02, 6), steel, a * .19, -.07, -3.1 + b * .19); });
    addMesh(g, new THREE.BoxGeometry(.25, .06, .4), steel, 0, -.12, -3.1, null, { noShadow: true}); [-1, 1].forEach(sg => addMesh(g, new THREE.BoxGeometry(.012, .3, .08), steel, sg * .05, .06, -3.1));        // base gussets
    for (let y = .6; y < 3.2; y += .38) addMesh(g, new THREE.BoxGeometry(.2, .018, .05), steel, 0, y, -2.955, null, { noShadow: true });   // step bolts
    addMesh(g, new THREE.BoxGeometry(.3, .035, .32), steel, 0, 7.82, -3.1);                                                                // cap plate
    [[-.1, 7.3], [.1, 7.3], [-.1, 5.6], [.1, 5.6]].forEach(([x, y]) => addMesh(g, new THREE.BoxGeometry(.018, .22, .2), steel, x, y, -2.99));  // cantilever hinge plates
    g = newPart('ohe_cantilever', [0, 0, 0], u);
    /* stay tube on top and bracket tube below, hinged on the mast and meeting under the messenger wire; insulators at the mast end */
    const top = new V3(0, 7.3, -2.93), foot = new V3(0, 5.6, -2.93), apex = new V3(0, my(0) - .035, zc(0)), on = (a, b, t) => a.clone().lerp(b, t);
    [[top, apex], [foot, apex]].forEach(([a, b]) => {
      const L = a.distanceTo(b), at = d => on(a, b, d / L);
      rod(g, a, at(.16), .028, steel); rod(g, at(.16), at(.66), .045, ins); for (let i = 0; i < 6; i++) rod(g, at(.2 + i * .08), at(.215 + i * .08), .085, ins);   // insulator with sheds
      rod(g, at(.66), b, .028, steel);
    });
    const reg = on(foot, apex, (5.92 - foot.y) / (apex.y - foot.y)), regEnd = new V3(0, 5.92, zc(0) - .75);
    rod(g, reg, regEnd, .022, steel); rod(g, on(top, apex, .8), regEnd, .009, wire);                                        // register tube and its hanger
    addMesh(g, new THREE.BoxGeometry(.09, .07, .12), steel, 0, apex.y, apex.z, null, NS);                                    // messenger saddle
    g = newPart('ohe_catenary', [0, 0, 0], u);
    const pts = []; for (let i = 0; i <= 8; i++) { const x = i * 5; pts.push(new V3(x, my(x), zc(x))); }
    addMesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .012, 6, false), wire, 0, 0, 0, null, NS);
    g = newPart('ohe_contact', [0, 0, 0], u); rod(g, new V3(0, 5.58, zc(0)), new V3(40, 5.58, zc(40)), .013, cop, NS);
    g = newPart('ohe_dropper', [0, 0, 0], u); for (let x = 5; x <= 35; x += 5) rod(g, new V3(x, 5.58, zc(x)), new V3(x, my(x), zc(x)), .005, wire, NS);
    g = newPart('ohe_steady_arm', [0, 0, 0], u);
    rod(g, new V3(0, 5.63, zc(0)), new V3(0, 5.9, zc(0) - .72), .018, steel, NS); addMesh(g, new THREE.BoxGeometry(.12, .07, .06), steel, 0, 5.6, zc(0), null, NS); addMesh(g, new THREE.CylinderGeometry(.03, .03, .06, 10), steel, 0, 5.9, zc(0) - .72, [0, 0, Math.PI / 2], NS);
    g = newPart('ohe_signage', [0, 0, 0], u);
    const plate = new THREE.MeshStandardMaterial({ map: tex(128, 256, (c, w, h) => { c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, w, h); c.fillStyle = '#C8201A'; c.fillRect(0, 0, w, h * .56); c.fillStyle = '#fff'; c.font = '700 20px sans-serif'; c.textAlign = 'center'; c.fillText('DANGER', w / 2, 34); c.font = '700 26px sans-serif'; c.fillText('25 kV', w / 2, 74); c.beginPath(); c.moveTo(w * .56, 88); c.lineTo(w * .38, 124); c.lineTo(w * .5, 124); c.lineTo(w * .42, 140); c.lineTo(w * .62, 106); c.lineTo(w * .5, 106); c.closePath(); c.fill(); c.fillStyle = '#0B1A2E'; c.font = '700 17px sans-serif'; c.fillText('OHE', w / 2, 182); c.fillText(String(120 + k * 2) + '/' + String(10 + k), w / 2, 210); c.strokeStyle = '#0B1A2E'; c.lineWidth = 3; c.strokeRect(2, 2, w - 4, h - 4); }), roughness: .5, metalness: .2 });
    addMesh(g, new THREE.BoxGeometry(.26, .5, .01), plate, 0, 3.55, -2.94, null, NS);
    g = newPart('ohe_return', [0, 0, 0], u); rod(g, new V3(0, 8.0, -3.55), new V3(40, 8.0, -3.55), .015, steel, NS); rod(g, new V3(0, 7.72, -3.2), new V3(0, 7.72, -3.55), .025, steel, NS); rod(g, new V3(0, 7.45, -3.2), new V3(0, 7.72, -3.5), .015, steel, NS); addMesh(g, new THREE.CylinderGeometry(.035, .045, .27, 10), ins, 0, 7.86, -3.55); [7.8, 7.89].forEach(y => addMesh(g, new THREE.CylinderGeometry(.075, .075, .014, 12), ins, 0, y, -3.55));
    g = newPart('ohe_bond', [0, 0, 0], u);
    addMesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(.25, -.1, -2.82), new V3(.25, -.26, -2.3), new V3(.25, -.27, -1.4), new V3(.25, -.05, -.88)]), 24, .013, 6, false), M.rubber, 0, 0, 0, null, NS);
    addMesh(g, new THREE.BoxGeometry(.05, .06, .05), steel, .25, -.1, -2.82, null, NS); addMesh(g, new THREE.BoxGeometry(.05, .04, .05), steel, .25, -.045, -.87, null, NS);
    if (k % 5 === 0) {
      g = newPart('ohe_counterweight', [0, 0, 0], u);
      addMesh(g, new THREE.CylinderGeometry(.17, .17, .05, 20), steel, 0, 7.6, -2.85, [Math.PI / 2, 0, 0], NS); rod(g, new V3(0, 7.6, -2.97), new V3(0, 7.6, -2.85), .03, steel, NS);
      const out = new V3(0, 7.77, -2.85), join = new V3(40, my(40), zc(40)), along = t => out.clone().lerp(join, t);
      rod(g, out, join, .01, wire, NS); rod(g, along(.07), along(.085), .04, ins, NS); rod(g, new V3(-.17, 7.6, -2.85), new V3(-.17, 3.6, -2.85), .01, wire, NS);
      for (let i = 0; i < 8; i++) addMesh(g, new THREE.CylinderGeometry(.16, .16, .11, 16), conc, -.17, 3.55 - i * .12, -2.77, null, NS);
      rod(g, new V3(-.17, 2.5, -2.77), new V3(-.17, 3.7, -2.77), .03, steel, NS);
    }
    if (k === 3) {
      g = newPart('ohe_switch', [0, 0, 0], u);
      addMesh(g, new THREE.BoxGeometry(.3, .45, .18), std(0x4F5B6B, .5, .5), .12, 1.9, -2.86); addMesh(g, new THREE.CylinderGeometry(.015, .015, .3, 8), steel, .12, 2.0, -2.74, [Math.PI / 2, 0, 0], NS);
      rod(g, new V3(.12, 2.1, -2.84), new V3(.12, 7.45, -2.84), .016, steel, NS); rod(g, new V3(0, 7.45, -3.1), new V3(.6, 7.45, -3.1), .03, steel, NS); rod(g, new V3(.6, 7.45, -3.1), new V3(.6, 7.45, -1.4), .03, steel, NS);
      [-2.5, -1.7].forEach(z => { addMesh(g, new THREE.CylinderGeometry(.06, .07, .3, 10), ins, .6, 7.6, z, null, NS); for (let i = 0; i < 3; i++) addMesh(g, new THREE.CylinderGeometry(.1, .1, .012, 12), ins, .6, 7.55 + i * .07, z, null, NS); });
      rod(g, new V3(.6, 7.78, -2.5), new V3(.6, 7.9, -1.7), .02, cop, NS);
    }
  }
  oheParts = parts.splice(p0); ohePicks = picks.splice(k0);
}
function stepScenery() {
  const L = 400;
  if (sleepers) { const mm = new THREE.Matrix4(); for (let i = 0; i < 667; i++) { const x = (((i * .6 - state.runX) % L) + L) % L - 200; mm.makeTranslation(x, -.27, 0); sleepers.setMatrixAt(i, mm); trackFit.forEach(f => f.offs.forEach((o, j) => { mm.makeTranslation(x + o[0], o[1], o[2]); f.im.setMatrixAt(i * f.offs.length + j, mm); })); } sleepers.instanceMatrix.needsUpdate = true; trackFit.forEach(f => { f.im.instanceMatrix.needsUpdate = true; }); }
  if (gravelTex) gravelTex.offset.x = (state.runX / 2) % 1;
  scen.forEach(c => { c.o.position.x = (((c.base - state.runX) % L) + L) % L - 200; });
}


/* ───────────── real-paint palette (switch: Part colours > Real) ───────────── */
const REAL_RULES = [
  [/^(wheel|wheelset)$/, 0x8d9094], [/^axle$/, 0x76797d], [/^disc$/, 0x93959a],
  [/damper|yaw_damper|primary_damper|lateral_damper/, 0x6e7378],          // RAL 7012 basalt grey
  [/airspring$|emergency_spring|motor_bellows/, 0x1f1f21], [/airspring_plate/, 0x6d7075],
  [/primary$|primary_inner|spring_pad/, 0x2b2e33],
  [/bush|silent|motor_pad|bump|hose|bogie_cable|wire_rope|bogie_piping/, 0x1b1b1d],
  [/^motor$|motor_tbox|motor_fan/, 0x4a5058], [/gearbox|gear_oil/, 0x3d4247], [/motor_coupling/, 0x5a5f66],
  [/caliper|brake_actuator|brake_hanger|parking_brake/, 0x3f464d], [/brake_pad/, 0x2a2a2a],
  [/axlebox|ctrb|hot_box|speed_sensor|earthing/, 0x565b61],
  [/bogie_frame|transom|frame_|center_pivot|control_arm|lift_stop|stab_|install_lever|reaction_rod|motor_catch|gear_catch|yaw_bracket|traction_link|anti_roll|lifting_lug|height_valve|aux_reservoir|bogie_accel|rfid_beam|apc_beam|motor_bush/, 0x3b4046],
  [/^(ltc|acu|battery|charger|cc415|bcr|bcr_fan|line_reactor|shroud|cable_duct|converter_cooler)$/, 0xb9bec4],   // SS304 cabinets
  [/^transformer$|tx_cooler|tx_conservator/, 0x5b636b], [/^(reservoir|water_tank|bio_tank)$/, 0x9aa3ab], [/^compressor$/, 0x5d646b],
  [/^ep_panel$|iv_coupler/, 0x7d848b],
  [/^pantograph$|panto_guide|panto_buffer|panto_add|panto_ord|panto_air|panto_damper|panto_shunts/, 0xaeb3b8], [/panto_hv/, 0x9b6a45],
  [/^(vcb|surge_arrester|roof_pt|roof_isolator)$/, 0x8c9195], [/^rmpu$/, 0xd6d9dc], [/^horn$/, 0x666b70]
];
const realCache = {};
function realHex(id) { if (id in realCache) return realCache[id]; let h = null; for (const [re, c] of REAL_RULES) if (re.test(id)) { h = c; break; } return realCache[id] = h; }

/* ───────────────────────── materials per mode / selection ───────────────────────── */
const derived = new Map();
function variant(base, kind) {
  const k = base.uuid + kind; if (derived.has(k)) return derived.get(k);
  let m;
  if (kind === 'hi' || kind === 'hv') {                  // bright orange: tint the base colour (textures and shading survive, so details stay readable) plus a mild orange glow
    m = base.clone(); const OR = C(0xFF6A00);
    if (m.color) m.color = base.color.clone().lerp(OR, kind === 'hi' ? 0.8 : 0.4);
    if (m.emissive) { m.emissive = OR.clone(); m.emissiveIntensity = kind === 'hi' ? 0.3 : 0.12; }
  }
  else if (kind === 'xr') { m = base.clone(); m.transparent = true; m.opacity = base.userData.isGlass ? 0.1 : 0.14; m.depthWrite = false; }
  else if (kind === 'gh') { m = base.clone(); m.transparent = true; m.opacity = .045; m.depthWrite = false; }
  else if (kind === 'bp') { m = new THREE.MeshStandardMaterial({ color: C(state.dark ? 0x242424 : 0xEAF0FA), roughness: .9, metalness: 0, transparent: !!base.transparent, opacity: base.transparent ? .35 : 1, side: base.side }); }
  else if (kind.indexOf('rc') === 0) { m = base.clone(); if (m.color) m.color = C(parseInt(kind.slice(2), 10)); if (m.emissive) m.emissiveIntensity = 0; if (m.map) m.map = null; m.roughness = .6; m.metalness = Math.max(m.metalness || 0, .35); m.needsUpdate = true; }
  derived.set(k, m); return m;
}
const GHOST_NOSE = new Set(['nose', 'windscreen', 'wipers', 'underframe', 'cover_sheet', 'floor', 'cab_desk', 'deflector', 'marker_lamps', 'headlight', 'flasher']);
function matFor(mesh) {
  let m = mesh.userData.m0; const id = mesh.userData.comp, layer = (COMP_MAP[id] || { layer: 2 }).layer;
  if (state.mode === 'blueprint') m = variant(m, 'bp');
  else if (state.real && realHex(id) !== null && !(m.transparent && m.opacity < .9)) m = variant(m, 'rc' + realHex(id));
  else if (state.mode === 'xray' && (layer <= 2 || id === 'floor' || id === 'underframe' || id === 'cover_sheet')) m = variant(m, 'xr');
  if (state.noCone && GHOST_NOSE.has(id)) m = variant(m, 'gh');               // coupler study: cab shell and floor turn see-through
  if (id === state.sel || (state.multi && state.multi.has(id))) m = variant(m, 'hi'); else if (id === state.hov) m = variant(m, 'hv');
  return m;
}
let edgesBuilt = false;
let hlMat = null;
function applyMaterials() {
  picks.forEach(m => { m.material = matFor(m); });
  /* dark-orange outline on the selected part: keeps its shape and fine detail visible against the orange fill */
  if (!hlMat) hlMat = new THREE.LineBasicMaterial({ color: 0x8A2E00, transparent: true, opacity: .9 });
  picks.forEach(m => {
    const on = !!state.sel && m.userData.comp === state.sel && !m.isInstancedMesh && m.geometry && m.geometry.attributes.position.count <= 20000;
    let l = m.userData.hlLine;
    if (on && !l) { l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 28), hlMat); l.userData.hl = true; m.add(l); m.userData.hlLine = l; }
    if (l) l.visible = on;
  });
  if (state.edges || state.mode === 'blueprint') {
    if (!edgesBuilt) { picks.forEach(m => { if (m.isInstancedMesh || !m.geometry || m.geometry.attributes.position.count > 20000) return; const l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 28), new THREE.LineBasicMaterial({ color: 0x1B2B45, transparent: true, opacity: .45 })); l.userData.edge = true; m.add(l); }); edgesBuilt = true; }
    picks.forEach(m => m.children.forEach(c => { if (c.userData.edge) { c.visible = true; c.material.color.setHex(state.mode === 'blueprint' ? (state.dark ? 0x9CC4F2 : 0x103E8F) : 0x1B2B45); c.material.opacity = state.mode === 'blueprint' ? .85 : .4; } }));
  } else picks.forEach(m => m.children.forEach(c => { if (c.userData.edge) c.visible = false; }));
}
function setMode(mode) {
  state.mode = mode;
  const p = PAINT_MODES[mode] || PAINT_MODES.classic;
  M.white.color.copy(C(p.white)); M.blue.color.copy(C(p.blue)); M.roof.color.copy(C(p.roof)); M.door.color.copy(C(p.door)); M.pin.color.copy(C(p.pin));
  M.white.metalness = p.met; M.white.roughness = p.rough; M.door.metalness = p.met; M.door.roughness = p.rough;
  NM.white.color.copy(M.white.color); NM.white.metalness = p.met; NM.white.roughness = p.rough; NM.blue.color.copy(M.blue.color);
  derived.forEach((v, k) => { if (!k.endsWith('bp')) derived.delete(k); });
  if (decals.length) redrawDecals();
  document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  applyMaterials();
}

/* ───────────────────────── the whole train (run mode): 16 coaches in depot formation, cloned from one build of each type ───────────────────────── */
let consist = null, consistInfo = [], poolLights = [], lodNose = null, consistSig = '';
const PITCH = 24.1;                                                // coach spacing: the two half-couplers meet at the joint
function cloneTemplate(root) {
  const src = []; root.traverse(o => src.push(o));
  const saved = src.map(o => { const m = o.userData.m0; if (m) delete o.userData.m0; return m; });       // Object3D.clone would JSON-copy the material held here
  const c = root.clone(true), dst = []; c.traverse(o => dst.push(o));
  src.forEach((o, i) => { if (saved[i]) { o.userData.m0 = saved[i]; dst[i].userData.m0 = saved[i]; } });
  return { c, map: new Map(src.map((o, i) => [o, dst[i]])) };
}
function makeLOD(T) {                                              // a few boxes stand in for coaches far from the camera
  const g = new THREE.Group(), isD = T === 'DTC', L = isD ? NOSE.x0 + 11.55 : 23.1, cx = isD ? (NOSE.x0 - 11.55) / 2 : 0;
  const bx = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
  bx(L, 2.45, 3.2, M.white, cx, 2.32, 0); bx(L, .26, 3.24, M.blue, cx, 1.2, 0); bx(L, .13, 3.24, M.blue, cx, 3.52, 0); bx(L, .25, 2.8, M.roof, cx, 3.72, 0);
  [1, -1].forEach(s => bx(L - 3, .9, .02, M.rubber, cx, 2.5, s * 1.615));
  bx(22, .45, 2.6, M.dark, 0, 1.0, 0); [-7.45, 7.45].forEach(x => bx(3.4, .8, 2.3, M.dark, x, .48, 0));
  if (isD) {
    if (!lodNose) lodNose = { w: loft(nP, 28, 60, 0, 1, -Math.PI / 2, Math.PI * 1.5), b: [1, -1].map(sg => loft((t, p) => nSide(t, -1 + (fBL(t) + 1) * p, sg), 30, 30, 0, 1, 0, 1, 1.009)) };
    g.add(new THREE.Mesh(lodNose.w, NM.white)); lodNose.b.forEach(b => g.add(new THREE.Mesh(b, NM.blue)));
  }
  return g;
}
function buildConsist() {
  const keep = { type: state.type, variant: state.variant }, main = coachGroup, tpl = {}, allLamps = [];
  try {
    ['DTC', 'MC', 'TC', 'NDTC'].forEach(T => {
      const holder = new THREE.Group(); coachGroup = holder; state.type = T; state.variant = 'cc';
      clearCoach(); buildCoach(T);
      tpl[T] = { root: holder, parts: parts.slice(), picks: picks.slice(), lights: lights.slice(), glows: glows.slice(), decals: decals.slice(), mk: { mats: markerRefs.mats.slice(), glows: markerRefs.glows.slice() }, flash: flashRefs.slice() };
      allLamps.push(...lamps);
    });
  } finally { coachGroup = main; state.type = keep.type; state.variant = keep.variant; pan = null; seatParts = {}; }
  consist = new THREE.Group(); scene.add(consist);
  parts.length = 0; picks.length = 0; spinners.length = 0; fans.length = 0; lights.length = 0; glows.length = 0; decals.length = 0; lamps.length = 0; flashRefs.length = 0; markerRefs.mats.length = 0; markerRefs.glows.length = 0;
  lamps.push(...allLamps); consistInfo = [];
  FORMATION.forEach((T, i) => {
    const t = tpl[T], rot = i >= 12, { c, map } = cloneTemplate(t.root), info = { i, T, root: c, picks: [], lod: makeLOD(T) };
    c.position.x = info.lod.position.x = -i * PITCH; if (rot) c.rotation.y = info.lod.rotation.y = Math.PI;        // the rear Basic Unit is the mirror image
    consist.add(c, info.lod);
    t.parts.forEach(q => { if (q.id.startsWith('ohe_')) return; const cx = q.center ? q.center.clone() : new V3(); if (rot) { cx.x = -cx.x; cx.z = -cx.z; } cx.x += c.position.x; parts.push({ g: map.get(q.g), vec: q.vec, layer: q.layer, id: q.id, center: cx, hide: q.hide, coach: i }); });
    t.picks.forEach(m => { if (m.userData.comp && m.userData.comp.startsWith('ohe_')) return; const cm = map.get(m); if (cm) info.picks.push(cm); });
    c.traverse(o => { if (o.userData.spin) spinners.push({ obj: o }); if (o.userData.fan) fans.push(o); });
    t.lights.forEach(x => { const cl = map.get(x.l); if (!cl) return; if (x.l.isSpotLight && i === 0) { cl.target = map.get(x.l.target) || cl.target; lights.push({ l: cl, base: x.base, day: x.day, head: true }); } else if (cl.parent) cl.parent.remove(cl); });   // headlights only on the leading cab; saloon lights come from a moving pool
    t.glows.forEach(x => {
      const co = map.get(x.o); if (!co) return;
      if (t.mk.glows.includes(x)) {                                // marker lamps: white at the front, red at the rear
        if (i === 0) { const e = { m: x.m, o: co, d: x.d, n: x.n, head: false }; glows.push(e); markerRefs.glows.push(e); }
        else if (i === 15) { const m2 = x.m.clone(); m2.color.copy(C(0xFF2A1F)); co.material = m2; glows.push({ m: m2, o: co, d: 0, n: .8, head: false }); }
        else if (co.parent) co.parent.remove(co);
        return;
      }
      if (x.head) { if (i === 0) glows.push({ m: x.m, o: co, d: x.d, n: x.n, head: true }); else if (co.parent) co.parent.remove(co); return; }
      glows.push({ m: x.m, o: co, d: x.d, n: x.n, head: false });
    });
    t.flash.forEach(x => { const co = map.get(x.o); if (!co) return; if (i === 0) flashRefs.push({ m: x.m, o: co }); else if (co.parent) co.parent.remove(co); });
    if (i === 0) markerRefs.mats.push(...t.mk.mats);
    if (i === 15) c.traverse(o => { if (o.isMesh && t.mk.mats.includes(o.material)) { const m2 = new THREE.MeshBasicMaterial({ color: C(0xFF2A1F) }); o.material = m2; lamps.push({ m: m2, on: C(0xFF2A1F), off: LAMP_OFF }); } });
    const dm = new Map();                                          // every coach gets its own number boards
    c.traverse(o => {
      if (!o.isMesh || !o.material || !o.material.map) return; const d = t.decals.find(q => q.tex === o.material.map); if (!d) return;
      let nd = dm.get(d); if (!nd) { const pos = i + 1; nd = mkDecal(d.cv.width, d.cv.height, (c2, w, h) => { const sp = state.pos, st = state.type, sv = state.variant; state.pos = pos; state.type = T; state.variant = 'cc'; try { d.draw(c2, w, h); } finally { state.pos = sp; state.type = st; state.variant = sv; } }); dm.set(d, nd); }
      o.material = o.material.clone(); o.material.map = nd.tex;
    });
    consistInfo.push(info);
  });
  redrawDecals();
  poolLights = []; for (let k = 0; k < 5; k++) { const pl = new THREE.PointLight(0xFFEBD0, 0, 16, 1.4); scene.add(pl); poolLights.push(pl); lights.push({ l: pl, base: 1.0, day: .45 }); }
  oheParts.forEach(r => parts.push(r));
  consist.position.x = (state.pos - 1) * PITCH; edgesBuilt = false; main.visible = false; consistSig = ''; updateConsist(0);
}
function updateConsist(dt) {
  if (!consist) return;
  const tx = (state.pos - 1) * PITCH; consist.position.x = dt ? consist.position.x + (tx - consist.position.x) * (1 - Math.exp(-3 * dt)) : tx;
  let sig = '';
  consistInfo.forEach(f => { const full = Math.abs(consist.position.x + f.root.position.x - cam.tgt.x) < 34; f.root.visible = full; f.lod.visible = !full; if (full) sig += f.i + ','; });
  if (sig !== consistSig) { consistSig = sig; picks.length = 0; consistInfo.forEach(f => { if (f.root.visible) f.picks.forEach(m => picks.push(m)); }); ohePicks.forEach(m => picks.push(m)); applyMaterials(); }
  poolLights.forEach((pl, k) => pl.position.set(cam.tgt.x + (k - 2) * 14, 3.1, 0));
}
function destroyConsist() {
  if (!consist) return;
  scene.remove(consist); consist.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  poolLights.forEach(pl => scene.remove(pl)); poolLights = []; consist = null; consistInfo = [];
}

/* ───────────────────────── lights, night scene, run mode ───────────────────────── */
function applyLights() {
  const on = state.lights, lead = state.lead;
  M.led.color.copy(on ? LAMP_ON : LAMP_OFF);
  lamps.forEach(x => x.m.color.copy(on ? x.on : x.off));
  const mk = C(lead ? 0xFFFFFF : 0xFF2A1F);
  markerRefs.mats.forEach(m => m.color.copy(on ? mk : LAMP_OFF)); markerRefs.glows.forEach(x => x.m.color.copy(mk));
  lights.forEach(x => { x.l.intensity = on && (lead || !x.head) ? x.base * (state.night ? 1 : x.day) : 0; });
  glows.forEach(x => { const v = on && (lead || !x.head); x.m.opacity = v ? (state.night ? x.n : x.d) : 0; x.o.visible = v; });
  scenGlows.forEach(x => { x.m.opacity = state.night ? x.n : x.d; });
  M.glass.opacity = state.night && on ? .42 : .62;
}
function applyScene() {
  const n = state.night;
  if (hemiL) { hemiL.intensity = n ? .08 : .35; hemiL.color.setHex(n ? 0x6F88C0 : 0xffffff); key.intensity = n ? .2 : 1.5; key.color.setHex(n ? 0x8FA8E0 : 0xffffff); fillL.intensity = n ? .06 : .45; }
  const f = n ? .1 : 1, setEnv = m => { if (m.envMapIntensity === undefined) return; if (m.userData.env0 === undefined) m.userData.env0 = m.envMapIntensity; m.envMapIntensity = m.userData.env0 * f; };
  scene.traverse(o => { if (o.material && !o.isSprite) (Array.isArray(o.material) ? o.material : [o.material]).forEach(setEnv); });
  derived.forEach(setEnv);
  const fogOn = n || state.run, wasFog = !!scene.fog;
  scene.fog = fogOn ? new THREE.Fog(n ? 0x050505 : 0xDDE5F0, 150, 700) : null;
  if (groundMesh) { groundMesh.visible = fogOn; groundMesh.material.color.copy(C(n ? 0x0A0A0A : 0xA3AAA0)); }
  applyLights();
}
function setDark(v) {
  state.dark = v; $('tTheme').checked = v; document.body.classList.toggle('dark', v);
  const mt = $('mTheme'); if (mt) { mt.textContent = v ? 'Light mode' : 'Dark mode'; mt.setAttribute('aria-pressed', String(v)); }
  derived.forEach((m, k) => { if (k.endsWith('bp')) m.color.copy(C(v ? 0x242424 : 0xEAF0FA)); }); applyMaterials();
}
function setScene(night) {
  if (night === state.night) return;
  state.night = night; document.body.classList.toggle('night', night);
  if (night) { state.darkBefore = state.dark; setDark(true); } else setDark(state.darkBefore);
  document.querySelectorAll('#scene button').forEach(b => b.classList.toggle('on', (b.dataset.sc === 'night') === night));
  applyScene();
}
function setRun(on) {
  if (on === state.run || state.building) return;
  const label = () => { $('btnRun').innerHTML = state.run ? '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z" fill="currentColor" stroke="none"/></svg> Stop train' : '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/></svg> Run train (assembled view)'; };
  if (on) {
    if (state.ga) $('btnGA').click();
    state.building = true; $('btnRun').textContent = 'Building the 16-car train…';
    setTimeout(() => {
      try {
        state.exBefore = state.target; state.run = true; buildConsist();
        document.body.classList.add('running'); $('btnRun').classList.add('on'); state.sim = true; $('tSim').checked = true;
        preset('assembled'); applyScene(); applyMaterials(); renderParts($('q').value || ''); select(state.sel);
      } catch (e) { console.error(e); state.run = false; destroyConsist(); coachGroup.visible = true; setCoach(state.type, state.pos); }
      state.building = false; label();
    }, 40);
  } else {
    state.run = false; destroyConsist(); document.body.classList.remove('running'); $('btnRun').classList.remove('on'); label();
    coachGroup.visible = true; coachGroup.position.y = 0; coachGroup.rotation.z = 0;
    setCoach(state.type, state.pos); setExplode(state.exBefore); applyScene();
  }
}
function toggleSide() { const c = document.body.classList.toggle('noside'); $('sideToggle').setAttribute('aria-label', c ? 'Show information panel' : 'Hide information panel'); }

/* ───────────────────────── orbit controls ───────────────────────── */
function attachOrbit(canvas, c, onHover, onClick) {
  let drag = false, pan = false, moved = 0, lx = 0, ly = 0, pinch = 0, cx = 0, cy = 0, lastTap = 0, tapX = 0, tapY = 0;
  const pts = new Map(), span = () => { const a = [...pts.values()]; return Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) || 1; }, mid = () => { const a = [...pts.values()]; return [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2]; };
  const panBy = (dx, dy) => { const k = c.tDist * 0.0017; c.tTgt.x -= Math.cos(c.yaw) * dx * k; c.tTgt.z += Math.sin(c.yaw) * dx * k; c.tTgt.y += dy * k; c.tTgt.y = Math.max(-6, Math.min(12, c.tTgt.y)); c.tTgt.x = Math.max(-40, Math.min(40, c.tTgt.x)); c.tTgt.z = Math.max(-20, Math.min(20, c.tTgt.z)); };
  canvas.addEventListener('pointerdown', e => {
    pts.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId);
    if (pts.size === 2) { pinch = span(); const m = mid(); cx = m[0]; cy = m[1]; moved = 99; drag = false; return; }              // two fingers: pinch to zoom and slide to move the view
    drag = true; pan = e.shiftKey || e.button === 2 || !!c.panMode; moved = 0; lx = e.clientX; ly = e.clientY;
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  const up = e => { const wasPinch = pts.size > 1; pts.delete(e.pointerId); drag = false; if (pts.size === 1) { const r = [...pts.values()][0]; lx = r[0]; ly = r[1]; drag = true; moved = 99; pan = !!c.panMode; } if (!wasPinch && moved < 4 && onClick && e.type === 'pointerup') onClick(e); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointermove', e => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const d = span(), m = mid(); c.tDist = Math.max(3, Math.min(state.run && c === cam ? 320 : 70, c.tDist * pinch / d)); pinch = d; panBy(m[0] - cx, m[1] - cy); cx = m[0]; cy = m[1]; return; }
    if (drag) {
      const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (pan) panBy(dx, dy);
      else { c.tYaw -= dx * 0.006; c.tPitch = Math.max(-1.4, Math.min(1.5, c.tPitch + dy * 0.006)); }
    } else if (onHover) onHover(e);
  });
  canvas.addEventListener('wheel', e => { e.preventDefault(); c.tDist = Math.max(3, Math.min(state.run && c === cam ? 320 : 70, c.tDist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
}
/* narrow (portrait) screens: widen the vertical field of view so the horizontal view stays as wide as on a 1.3:1 screen */
function fitFov(cam3, aspect) { if (!cam3.userData.fov0) cam3.userData.fov0 = cam3.fov; const f0 = cam3.userData.fov0 * Math.PI / 360; cam3.fov = aspect < 1.3 ? 2 * Math.atan(Math.tan(f0) * 1.3 / aspect) * 180 / Math.PI : cam3.userData.fov0; }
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
function onClick(e) { const id = pickAt(e); if (!id) { if (state.sel) deselect(); } else if (id === state.sel) deselect(); else select(id, true); }   // click empty space or the selected part again to clear
function processHover() {
  if (!pendingHover) return; const e = pendingHover; pendingHover = null;
  const id = pickAt(e), tip = $('tip'), r = $('stage').getBoundingClientRect();
  if (id !== state.hov) { state.hov = id; applyMaterials(); }
  if (id) { const c = COMP_MAP[id]; tip.querySelector('.tc').textContent = c.code + ' · ' + c.qty; tip.querySelector('.tn').textContent = c.name; tip.style.opacity = 1; tip.style.left = Math.min(r.width - 300, e.clientX - r.left + 16) + 'px'; tip.style.top = Math.max(8, e.clientY - r.top - 12) + 'px'; $('gl').style.cursor = 'pointer'; }
  else { tip.style.opacity = 0; $('gl').style.cursor = 'grab'; }
}

/* ───────────────────────── side panels ───────────────────────── */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function deselect() { select(null, false); }
function select(id, scrollTab) {
  if (id === null) {
    state.sel = null;
    $('tab-inspect').innerHTML = `<div class="hd"><span class="tag">NOTHING SELECTED</span><div class="ttl">Click a part to explain it</div><div class="lyl">Click a part in the 3D view, a callout, or the Parts tab. Esc, or a click on empty space, clears the selection.</div></div>`;
    document.querySelectorAll('.pr').forEach(r => r.classList.remove('sel')); applyMaterials(); if (scrollTab) tab('inspect'); document.dispatchEvent(new CustomEvent('coach:select', { detail: { id: null } })); return;
  }
  if (!COMP_MAP[id] || (!state.run && !onCoach(id, state.type))) id = DEFAULT_SEL[state.type];
  state.sel = id; const c = COMP_MAP[id], L = LAYERS[c.layer - 1], qty = (QTY_BY[id] && QTY_BY[id][state.type]) || c.qty, oc = ON_COACH[id] && ON_COACH[id][state.type];
  $('tab-inspect').innerHTML = `
    <div class="hd" style="border-left-color:${L.color}"><button class="desel" id="btnDesel" title="Clear the selection (Esc)">Deselect</button><span class="tag">${c.code}</span>
    <div class="ttl">${esc(c.name)}</div><div class="lyl">Layer ${c.layer} · ${L.name} · qty ${esc(qty)} · on ${state.type}</div></div>
    <p class="t lead">${esc(c.lead || firstSentence(c.desc))}</p>
    ${oc ? `<div class="note" style="margin:0 0 8px;background:var(--blue-pale);border-left-color:var(--blue)"><b style="color:var(--blue)">On this coach (${state.type}).</b> ${esc(oc)}</div>` : ''}
    <details class="fold" open><summary>Key points</summary><ul class="kp">${(c.pts || keyPoints(restOf(c.desc) + ' ' + c.how)).map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>
    <details class="fold" open><summary>Key data</summary><div class="kv">${c.kv.map(k => `<div${String(k[1]).length > 46 ? ' class="w"' : ''}><b>${esc(k[0])}</b><span>${esc(k[1])}</span></div>`).join('')}</div></details>
    ${c.chk ? `<details class="fold"><summary>Routine checks</summary><ul class="kp">${c.chk.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    ${depotChecks(id)}
    ${partData(id)}
    <details class="fold"><summary>Sub-components (${c.parts.length})</summary><ul class="pl">${c.parts.map(p => `<li>${esc(p)}</li>`).join('')}</ul></details>
    `;
  $('btnDesel').onclick = deselect;
  document.querySelectorAll('.pr').forEach(r => r.classList.toggle('sel', r.dataset.id === id));
  if (!state.vis[c.layer]) { state.vis[c.layer] = true; renderLayers(); }
  applyMaterials(); if (scrollTab) tab('inspect');
  document.dispatchEvent(new CustomEvent('coach:select', { detail: { id } }));
}
function depotChecks(id) {
  const d = typeof DEPOT_CHECKS !== 'undefined' && DEPOT_CHECKS[id]; if (!d) return '';
  return `<details class="fold"><summary>Depot checks</summary>${CHECK_SCHEDULES.filter(s => d[s[0]]).map(s => `<p class="t"><b>${s[1]}.</b> ${esc(d[s[0]])}</p>`).join('')}<p class="t"><i>From the Train-18 schedule checklists. Confirm against the signed checklist.</i></p></details>`;
}
function partData(id) {
  const d = typeof PART_DATA !== 'undefined' && PART_DATA[id]; if (!d) return '';
  const rows = a => `<div class="kv">${a.map(k => `<div${String(k[1]).length + k[0].length > 40 ? ' class="w"' : ''}><b>${esc(k[0])}</b><span>${esc(k[1])}</span></div>`).join('')}</div>`;
  return `<details class="fold"><summary>Dimensions${d.torque ? ' and torques' : ' and limits'}</summary>${d.dim ? rows(d.dim) : ''}${d.torque ? `<p class="t"><b>Tightening torque (Nm)</b></p>${rows(d.torque)}<p class="t"><i>Unless stated, values are for a plain washer with lock nut; Nord-Lock joints can differ. Sources disagree on some joints (a 2020 check sheet also differs), so confirm which applies before tightening.</i></p>` : ''}<p class="t"><i>Confirm against the current drawing or manual before use.</i></p></details>`;
}
function firstSentence(t) { const m = /^.{20,}?[.!?](?=\s|$)/.exec(t || ''); return m ? m[0] : (t || ''); }
function restOf(t) { return (t || '').slice(firstSentence(t).length).trim(); }
function keyPoints(t) { return (t || '').split(/(?<=[.!?])\s+(?=[A-Z0-9"(])/).map(x => x.trim()).filter(x => x.length > 3).slice(0, 9); }
function tab(name) {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === 'tab-' + name));
}
function renderParts(q = '') {
  q = q.toLowerCase(); let h = '';
  LAYERS.forEach(L => {
    const it = COMPONENTS.filter(c => c.layer === L.id && onCoach(c.id, state.type) && (!q || (c.name + c.code + c.desc + c.parts.join(' ')).toLowerCase().includes(q)));
    if (!it.length) return; h += `<div class="gh" style="color:${L.color}">Layer ${L.id} · ${L.name}</div>`;
    it.forEach(c => h += `<div class="pr${c.id === state.sel ? ' sel' : ''}" data-id="${c.id}"><em>${c.code}</em><span>${esc(c.name)}</span><u>${c.conf}</u></div>`);
  });
  $('pcount').textContent = COMPONENTS.filter(c => onCoach(c.id, state.type)).length + ' parts explained on this coach (' + COMPONENTS.length + ' in the whole train)';
  $('partlist').innerHTML = h || '<p class="t">No part matches.</p>';
  document.querySelectorAll('.pr').forEach(r => r.addEventListener('click', () => select(r.dataset.id, true)));
}
const tbl = (head, rows) => `<table class="st"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
function renderStatic() {
  const T = SPEC_TABLES;
  $('tab-specs').innerHTML = `<div class="hd"><span class="tag">IRIMEE · DEPOT DECK</span><div class="ttl">Train 18 reference data</div><div class="lyl">All values in this tab are copied from the two presentations.</div></div>
    <h4>Trainset</h4>${tbl(['Item', 'Value'], T.train)}
    <h4>Measured fleet figures</h4>${tbl(['Attribute', 'Rake 1', 'Rake 2'], T.fleet)}
    <h4>Emergency and service stopping distance</h4>${tbl(['Speed', 'Service ED+EP', 'Service, auto-brake handle', 'Emergency'], T.ebd)}
    <h4>Equipment by coach type</h4>${tbl(['Coach', 'Equipment'], T.equip)}
    <h4>Coach variants per rake</h4>${tbl(['Type', 'Qty', 'Seats', 'Difference'], T.variants)}
    <h4>Changes required in new rakes</h4><ul class="pl">${T.newRakes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <h4>TCMS communication network</h4><ul class="pl"><li>ECN (Ethernet Consist Network): inside a Basic Unit</li><li>ETB (Ethernet Train Backbone): between Basic Units, in TC1 and MC2</li><li>Train line signal: loop from front DTC to rear DTC and back</li><li>Frequency Generator Unit: if the train line fails, Vmax drops to 100 km/h (rescue drive)</li><li>CAN: if both fail, Vmax drops to 60 km/h</li></ul>`;
  const mx = Math.max(...T.warranty.map(w => w[1]));
  const notes = COMPONENTS.filter(c => c.note);
  $('tab-field').innerHTML = `<div class="hd" style="border-left-color:#B45309"><span class="tag">TRAINSET DEPOT</span><div class="ttl">What went wrong in service, and what was changed</div><div class="lyl">Rake 1 since 17.02.2019, Rake 2 since 05.10.2019; over 15 lakh km; 1 line failure in 15 lakh km attributable to the train.</div></div>
    <h4>Line failures</h4><ul class="pl"><li>2 × surge-arrester insulator flashed over (OHE voltage surge)</li><li>1 × primary spring failure</li><li>1 × air pipes broken by ballast hit</li></ul>
    <h4>Warranty complaints by item</h4>${T.warranty.map(w => `<div class="bar"><span>${w[0]}</span><i style="width:${w[1] / mx * 100}%"></i><b>${w[1]}</b></div>`).join('')}
    <h4>Per-part notes</h4>${notes.map(c => `<div class="note" style="margin-top:6px"><b>${esc(c.name)}.</b> ${esc(c.note)}</div>`).join('')}`;
  $('tab-src').innerHTML = `<div class="hd"><span class="tag">PROVENANCE</span><div class="ttl">Where each fact comes from</div></div>
    <p class="t"><span class="conf S">Source</span> stated in the IRIMEE or depot slides. <span class="conf D">Drawing</span> read from the GA drawings inside them. <span class="conf G">General</span> from public supplier information or engineering convention; not in either PDF.</p>
    <h4>Documents</h4><ul class="pl">${SOURCES.map(s => s.u ? `<li><a href="${s.u}" target="_blank" rel="noopener">${esc(s.t)}</a></li>` : `<li>${esc(s.t)}</li>`).join('')}</ul>
    <h4>Status</h4><ul class="pl"><li>Rajendra Nagar Coaching Complex, Patna.<br>Danapur Division, East Central Railways.</li></ul><h4>Limits of this model</h4><ul class="pl"><li>Positions of underframe equipment are read from the GA side view and are approximate.</li><li>The presentations do not give kVA, DC-link voltage, motor kW, bearing type or brake-chopper resistance, so none are shown as facts. Public figures for motor power range from 210 to 252 kW.</li><li>Bogie parts are modelled to be plausible and in proportion; the bogie slide photographs show the real arrangement.</li><li>The cab nose is modelled from photographs of the train (short blunt fibre-reinforced-plastic nose, wide windscreen, blue cheek swoosh) and public reports; the PDFs give no drawings of the cab end, so its exact curves and length are approximate. The cab desk and the cabinets behind it follow drawing TS/DTC-7-2-001, with sizes scaled off the sheet. The pantograph design and lights are general.</li><li>Equipment positions under the DTC, TC and NDTC follow the depot equipment table (what is fitted) but their exact order and sizes are approximate.</li><li>Coach numbers, the zone code, the train number and the destination board are illustrative and editable; the PDFs do not give real coach numbers.</li></ul>`;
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
const DEFAULT_SEL = { DTC: 'nose', MC: 'ltc', TC: 'pantograph', NDTC: 'seats' };
/* focus(id): select the part and glide the camera to it (used while a narration mentions it) */
function focusPart(id, minD) {
  if (!COMP_MAP[id] || (!state.run && !onCoach(id, state.type))) return false;   // not on the coach on screen: leave the view alone
  select(id, false);
  if (state.run) return true;
  let best = null, bd = 1e9;
  const groups = {};
  picks.forEach(m => { if (m.userData.comp === id && m.visible !== false) (groups[m.parent ? m.parent.uuid : 0] = groups[m.parent ? m.parent.uuid : 0] || []).push(m); });
  Object.keys(groups).forEach(k => {
    const b = new THREE.Box3(); groups[k].forEach(m => b.expandByObject(m)); if (b.isEmpty()) return;
    const c = b.getCenter(new THREE.Vector3()), d = c.distanceTo(cam.tTgt); if (d < bd) { bd = d; best = b; }
  });
  if (!best) return true;
  const c = best.getCenter(new THREE.Vector3()), s = best.getSize(new THREE.Vector3()).length();
  cam.tTgt.copy(c); cam.tDist = Math.max(minD || 12, Math.min(30, s * 2.6 + 3));
  return true;
}
/* snapshot(id): a picture of one part for printed cards. Shows only that part's layer, the part highlighted, from a fixed three-quarter view; the viewer is put back afterwards. */
function snapshot(id) {
  if (!renderer || state.run || state.ga || !COMP_MAP[id] || !onCoach(id, state.type)) return null;
  const keep = { sel: state.sel, vis: Object.assign({}, state.vis), multi: state.multi, cam: { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist, tYaw: cam.tYaw, tPitch: cam.tPitch, tDist: cam.tDist, tgt: cam.tgt.clone(), tTgt: cam.tTgt.clone() } };
  let url = null;
  try {
    const L = COMP_MAP[id].layer; state.multi = new Set();
    Object.keys(state.vis).forEach(k => { state.vis[k] = Number(k) === L; });
    select(id, false); const ok = focusPart(id, 5);
    cam.tYaw = -0.62; cam.tPitch = 0.3; cam.yaw = cam.tYaw; cam.pitch = cam.tPitch; cam.dist = cam.tDist; cam.tgt.copy(cam.tTgt);
    placeCam(camera, cam); camera.updateMatrixWorld(true);
    parts.forEach(p => { p.g.visible = !!state.vis[p.layer] && !p.hide; });
    if (oheRoot) oheRoot.visible = false; trackGroup.visible = false;
    applyMaterials(); renderer.render(scene, camera);
    const src = renderer.domElement, out = document.createElement('canvas'); out.width = src.width; out.height = src.height;
    const g = out.getContext('2d'); g.fillStyle = '#F4F7FB'; g.fillRect(0, 0, out.width, out.height); g.drawImage(src, 0, 0);
    if (ok) url = out.toDataURL('image/jpeg', 0.88);
  } catch (e) { url = null; }
  Object.assign(state.vis, keep.vis); state.multi = keep.multi; Object.assign(cam, keep.cam, { tgt: keep.cam.tgt, tTgt: keep.cam.tTgt });
  select(keep.sel, false); renderLayers(); applyMaterials();
  return url;
}
function preset(p) {
  state.preset = p; const DX = state.type === 'DTC' ? 1.2 : 0;
  const set = (yaw, pitch, dist, x, y, z, e, layers, cut) => {
    if (state.run) { e = 0; layers = null; cut = false; }           // while the train runs the view stays fully assembled
    Object.assign(cam, { tYaw: yaw, tPitch: pitch, tDist: dist }); cam.tTgt.set(x, y, z); setExplode(e); state.iso = null;
    LAYERS.forEach(L => state.vis[L.id] = layers ? layers.includes(L.id) : true);
    state.cut = !!cut; renderLayers();
  };
  if (p === 'iso') set(-0.62, 0.28, state.type === 'DTC' ? 54 : 50, -2.2 + DX, 2.2, 0, 0.8);
  if (p === 'assembled') set(-0.62, 0.2, state.type === 'DTC' ? 46 : 38, -1.8 + DX, 2.0, 0, 0);
  if (p === 'side') set(0, 0.03, state.type === 'DTC' ? 56 : 52, -2.2 + DX, 2.2, 0, 0.8);
  if (p === 'under') set(-0.5, -0.25, 24, -1.8, 0.3, 0, 0.35);
  if (p === 'bogie') set(-0.7, 0.3, 13, -8.6, -0.4, 0, 0.55);
  if (p === 'interior') { set(-1.0, 0.55, 17, -1.0, 2.0, 0, 0, [3], true); if (!state.run) { state.iso = 3; renderLayers(); } }
  if (p === 'nose') set(1.0, 0.1, 15, 9.0, 2.0, 2.2, 0);
  if (p === 'roof') set(-0.6, 0.42, state.type === 'TC' ? 15 : 24, state.type === 'TC' ? -0.2 : 1.0, 4.3, state.type === 'TC' ? 1.6 : 0, 0);
  if (p === 'plan') set(0, 1.5, 36, -1.5 + DX, 1.5, 0, 0.3);
  document.querySelectorAll('#cams button').forEach(b => b.classList.toggle('on', b.dataset.cam === p));
}
function setExplode(e) { state.target = e; $('explode').value = Math.round(e * 100); $('exv').textContent = Math.round(e * 100) + '%'; }

/* ───────────────────────── 2D GA drawing ───────────────────────── */
const EQ_GA = {
  MC: [[-4.72, .6, 'End panel', 12], [-3.31, 1.86, 'Traction converter', 0], [-1.56, 1.16, 'Reservoirs', 12], [.01, .75, 'Water 1,100 L', 0], [1.42, .55, 'Brake resistor', 24], [3.36, 1.8, 'Traction converter', 0], [4.72, .6, 'End panel', 12]],
  TC: [[-4.62, .58, 'End panel', 0], [-2.4, 3.4, 'Main transformer', 12], [.06, 1.62, 'Middle panel', 0], [1.33, .8, 'Reservoirs', 24], [2.23, .75, 'Water 1,100 L', 12], [3.5, 1.27, 'Aux converter', 0], [4.69, .58, 'End panel', 12]],
  DTC: [[-4.53, .63, 'End panel', 0], [-3.55, .58, 'Reservoir', 24], [-2.83, .54, 'Air supply', 0], [-1.52, 2.18, 'Pneumatic panel', 12], [.79, 1.7, 'Battery box', 0], [2.45, .75, 'Water 1,100 L', 24], [3.65, 1.2, 'Charger', 0], [4.79, .52, 'End panel', 12]],
  NDTC: [[-5.35, .7, 'End panel', 0], [-3.4, 1.4, '415 V contactor', 12], [-.9, 2.2, 'Fresh water tank', 0], [1.55, 1.0, 'Reservoirs', 12], [3.3, .5, 'Mid panel', 0], [5.6, .7, 'End panel', 12]]
};
function drawGA() {
  const cv = $('ga'), dpr = Math.min(devicePixelRatio || 1, 2), r = cv.parentElement.getBoundingClientRect();
  const w = Math.floor(r.width), h = Math.floor(r.height); if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const T = state.type, isD = T === 'DTC', isT = T === 'TC', cs = getComputedStyle(document.body), ink = state.dark ? '#9CC4F2' : '#0B2F7A', dim = '#B45309', bg = cs.getPropertyValue('--bg').trim();
  c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.strokeStyle = state.dark ? 'rgba(255,255,255,.06)' : 'rgba(0,63,165,.06)'; for (let x = 0; x < w; x += 24) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  const span = isD ? 25.3 : 24.0, bw = Math.min(w - 440, 860), x0 = 270 + (w - 300 - bw) / 2, s = bw / span, ox = x0 + .45 * s;
  const rail = h * .42, X = m => ox + (m + 11.55) * s, XF = isD ? NOSE.x0 : 11.55;
  c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 1.6; c.font = '600 12px IBM Plex Mono, monospace';
  c.fillText('GENERAL ARRANGEMENT (schematic) · ' + T + ' · ' + COACH_TYPES[T].name + (T === 'DTC' ? ', 44 seats' : T === 'TC' ? ', 78 seats, pantograph' : T === 'MC' ? (state.variant === 'cc' ? ', 78 seats' : ', 52 seats exec.') : (state.variant === 'cc' ? ', 78 seats' : ', 52 seats exec.')), x0, 104);
  c.beginPath(); c.moveTo(x0 - 20, rail); c.lineTo(x0 + bw + 20, rail); c.stroke();
  const yy = m => rail - m * s;
  // side elevation outline
  c.beginPath(); c.moveTo(X(-11.55), yy(1.0)); c.lineTo(X(-11.55), yy(3.6)); if (isT) c.lineTo(X(-11.3), yy(3.7)); else c.quadraticCurveTo(X((XF - 11.55) / 2), yy(4.5), X(XF), yy(3.6));
  if (isT) { c.lineTo(X(-7.2), yy(3.7)); c.lineTo(X(-7.2), yy(4.05)); c.quadraticCurveTo(X(2), yy(4.45), X(11.55), yy(3.6)); }
  if (isD) { for (let i = 0; i <= 30; i++) { const q = nsec(i / 30); c.lineTo(X(q.x), yy(q.yt)); } for (let i = 30; i >= 0; i--) { const q = nsec(i / 30); c.lineTo(X(q.x), yy(q.yb)); } c.lineTo(X(XF), yy(1.0)); }
  else { c.lineTo(X(11.55), yy(1.0)); }
  c.lineTo(X(-11.55), yy(1.0)); c.stroke();
  if (!isD) { c.strokeRect(X(11.55), yy(3.9), .45 * s, 2.5 * s); }
  c.strokeRect(X(-11.55 - .45), yy(3.9), .45 * s, 2.5 * s);
  if (isD) { c.strokeStyle = ink; c.beginPath(); c.moveTo(X(10.86), yy(3.22)); c.lineTo(X(11.72), yy(2.42)); c.stroke(); c.save(); c.font = '600 9.5px Inter, sans-serif'; c.fillStyle = dim; c.fillText('Windscreen', X(NOSE.x0 + 1.4), yy(4.2)); c.fillText('Coupler cover', X(NOSE.x0 + 3.0), yy(.55)); c.restore(); }
  if (isT) { c.strokeStyle = dim; c.beginPath(); c.moveTo(X(-.55), yy(4.2)); c.lineTo(X(.7), yy(4.7)); c.lineTo(X(-.8), yy(5.5)); c.moveTo(X(-1.25), yy(5.5)); c.lineTo(X(.15), yy(5.5)); c.stroke(); c.strokeStyle = ink; c.strokeRect(X(1.6), yy(4.55), 1.1 * s, .3 * s); c.save(); c.font = '600 9.5px Inter, sans-serif'; c.fillStyle = dim; c.textAlign = 'center'; c.fillText('Pantograph', X(-.5), yy(5.75)); c.fillText('VCB', X(2.15), yy(4.7)); c.restore(); }
  c.strokeStyle = ink; (isD ? [-9.94, 5.9] : isT ? [-5.75, 9.9] : [-9.9, 9.9]).forEach(x => c.strokeRect(X(x - 1.275), yy(4.07), 2.55 * s, .22 * s));
  (isD ? [[-8.95, .6], [-6.86, 1.5], [-4.9, 1.5], [-2.94, 1.5], [-.98, 1.5], [.98, 1.5], [2.5, .6], [5.93, .65]] : [0, 1, 2, 3, 4, 5, 6, 7].map(i => [-6.86 + i * 1.96, 1.5])).forEach(([x, w]) => c.strokeRect(X(x - w / 2), yy(2.95), w * s, .9 * s));
  (isD ? [-10.73, 4.04] : [-10.73, 10.73]).forEach(x => c.strokeRect(X(x - .5), yy(3.34), 1.01 * s, 2.02 * s));
  if (isD) c.strokeRect(X(7.7), yy(3.25), .6 * s, 1.9 * s);
  [-7.45, 7.45].forEach(bx => { c.strokeRect(X(bx - 1.75), yy(.98), 3.5 * s, .36 * s);[-1.35, 1.35].forEach(a => { c.beginPath(); c.arc(X(bx + a), rail - .476 * s, .476 * s, 0, TAU); c.stroke(); }); });
  const box = (x, wd, lbl, y) => { c.strokeRect(X(x - wd / 2), yy(.95), wd * s, .55 * s); c.save(); c.font = '600 9.5px Inter, sans-serif'; c.textAlign = 'center'; c.fillStyle = dim; c.fillText(lbl, X(x), rail + 30 + (y || 0)); c.restore(); };
  EQ_GA[T].forEach(e => box(e[0], e[1], e[2], e[3]));
  c.strokeStyle = dim; c.fillStyle = dim; c.lineWidth = 1; c.font = '600 10px IBM Plex Mono, monospace'; c.textAlign = 'center';
  const dm = (xa, xb, y, t) => { c.beginPath(); c.moveTo(X(xa), y); c.lineTo(X(xb), y); c.stroke(); c.fillText(t, X((xa + xb) / 2), y - 4); };
  dm(-11.55 - .45, isD ? NOSE.x0 + NOSE.L : 12, rail + 80, isD ? 'about ' + String(Math.round((NOSE.x0 + NOSE.L + 12) * 10) * 100).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' mm over nose (model approximation)' : '24,000 mm over gangway shrouds'); dm(-11.55, isD ? 11.55 : 11.55, rail + 98, '23,100 mm body (standard coach)'); dm(-7.45, 7.45, rail + 116, '14,900 mm bogie centres');
  c.textAlign = 'left'; c.fillText(isT ? '4,128 mm (roof) · pantograph pocket lower' : '4,128 mm', X(isD ? 9 : 12) + 10, (yy(0) + yy(4.1)) / 2);
  c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 1.6;
  // plan view
  const py = h * .74, ph = 3.24 * s * .62, sy = ph / 3.24, zc = py + ph / 2;
  c.beginPath(); c.moveTo(X(-11.55), py); c.lineTo(X(XF), py);
  if (isD) { for (let i = 1; i <= 24; i++) { const q = nsec(i / 24); c.lineTo(X(q.x), zc - q.hw * sy); } for (let i = 24; i >= 0; i--) { const q = nsec(i / 24); c.lineTo(X(q.x), zc + q.hw * sy); } } else c.lineTo(X(XF), py + ph);
  c.lineTo(X(-11.55), py + ph); c.closePath(); c.stroke();
  c.strokeRect(X(-11.55), py, (isD ? 3.8 : 4.03) * s, ph); if (!isD) c.strokeRect(X(8.22), py, 3.33 * s, ph);
  c.font = '600 9px IBM Plex Mono, monospace'; c.fillText(isD ? 'ACC. TOILET' : 'PANTRY / ECC', X(isD ? -10.3 : -11.4), py + 12); if (!isD) c.fillText('TOILETS', X(9.3), py + 12); else { c.fillText('PANTRY / ECC', X(4.3), py + 12); c.strokeRect(X(6.4), py + 2, 0, ph - 4); c.fillText('CAB', X(9.2), zc + 3); c.strokeRect(X(9.8), zc - .8 * sy, .9 * s, 1.6 * sy); }
  const seatBox = (x, z) => c.strokeRect(X(x - .25), py + ph / 2 - z * sy - .22 * sy, .5 * s, .44 * sy);
  if (!isD && !isT && state.variant !== 'cc') EC_X.forEach(x => EC_Z.forEach(z => seatBox(x, z)));
  else (isD ? DTC_SEATS : MC_SEATS).forEach(([x, zz]) => zz.forEach(z => seatBox(x, z)));
  c.textAlign = 'left'; c.fillStyle = dim; c.fillText('3,240 mm', X(isD ? 12.6 : 12) + 10, py + ph / 2);
}

/* ───────────────────────── callout pins ───────────────────────── */
const PINS = {
  DTC: [['nose', 'Streamlined cab nose', 'r'], ['windscreen', 'Cab windscreen', 'r'], ['headlight', 'LED headlight', 'r'], ['front_coupler', 'Front coupler + cover', 'r'], ['rmpu', 'Roof-mounted AC unit', 'r'], ['doors', 'Plug door', 'l'], ['gangway', 'Sealed gangway', 'l'], ['seats', 'Seating, 44', 'l'], ['cab_desk', 'Driver desk + displays', 'r'], ['compressor', 'Oil-free compressor', 'l'], ['battery', 'Battery box', 'l'], ['charger', 'Battery charger', 'r'], ['airspring', 'Secondary air springs', 'r'], ['wheelset', 'Wheelsets + discs', 'l']],
  MC: [['rmpu', 'Roof-mounted AC unit', 'r'], ['windows', 'Continuous flush windows', 'l'], ['doors', 'Plug doors + sliding step', 'r'], ['gangway', 'Sealed gangway + fairing', 'r'], ['seats', 'Seating', 'l'], ['ceiling', 'Ceiling duct + diffuser', 'l'], ['ltc', 'Line & traction converter', 'l'], ['bcr', 'Brake chopper resistor', 'r'], ['water_tank', 'Fresh-water tank 1,100 L', 'r'], ['motor', 'Frame-suspended motors', 'l'], ['airspring', 'Secondary air springs', 'r'], ['wheelset', 'Wheelsets + discs', 'l'], ['coupler', 'Semi-permanent coupler', 'r']],
  TC: [['pantograph', 'Pantograph', 'r'], ['vcb', 'Vacuum circuit breaker', 'r'], ['panto_shunts', 'Pantograph shunts', 'r'], ['panto_add', 'ADD valve + strip hose', 'r'], ['panto_ord', 'ORD over-reach valve', 'r'], ['panto_air', 'Air tubes + insulating hose', 'l'], ['panto_damper', 'Hydraulic damper', 'r'], ['surge_arrester', 'Surge arrester', 'l'], ['low_roof', 'Low-roof pocket + sleek duct', 'l'], ['rmpu', 'Roof-mounted AC unit', 'r'], ['windows', 'Continuous flush windows', 'l'], ['doors', 'Plug doors', 'r'], ['seats', 'Seating', 'l'], ['transformer', 'Main transformer', 'l'], ['acu', 'Auxiliary converter', 'r'], ['reservoir', 'Air reservoirs', 'r'], ['airspring', 'Secondary air springs', 'r'], ['wheelset', 'Wheelsets + discs', 'l']],
  NDTC: [['rmpu', 'Roof-mounted AC unit', 'r'], ['windows', 'Continuous flush windows', 'l'], ['doors', 'Plug doors', 'r'], ['gangway', 'Sealed gangway', 'r'], ['seats', 'Seating', 'l'], ['ceiling', 'Ceiling duct + diffuser', 'l'], ['cc415', '415 V changeover contactor', 'l'], ['water_tank', 'Fresh-water tank', 'r'], ['livery', 'Coach ID + brand plates', 'l'], ['airspring', 'Secondary air springs', 'r'], ['wheelset', 'Wheelsets + discs', 'l'], ['coupler', 'Semi-permanent coupler', 'r']]
};
const tmp = new V3(); let XA = null;
function drawCallouts(w, h) {
  const cv = $('callouts'), dpr = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  if (!state.labels || state.ga || (state.run && cam.dist > 90)) return;
  if (XA && XA.bogieLabels && XA.bogieLabels(c, w, h)) return;
  const L = [], R = [];
  PINS[state.type].forEach(([id, label, side]) => {
    const pt = parts.find(p => p.id === id && p.g.visible && state.vis[p.layer] && (p.coach === undefined || p.coach === state.pos - 1)); if (!pt) return;
    tmp.copy(pt.center).addScaledVector(pt.vec, state.explode); if (pt.coach !== undefined && consist) tmp.x += consist.position.x; if (pt.bogieRoot) { /* center already includes root offset */ }
    tmp.project(camera); if (tmp.z > 1) return;
    const it = { id, label, sx: (tmp.x * .5 + .5) * w, sy: (-tmp.y * .5 + .5) * h };
    (it.sx < w / 2 ? L : R).push(it);
  });
  if (!state.guides) return;                             // guide lines off: hide the labels too
  const lay = a => { a.sort((p, q) => p.sy - q.sy); let cur = 24; a.forEach(it => { it.ly = Math.max(cur, Math.min(h - 70, it.sy)); cur = it.ly + 24; }); };
  lay(L); lay(R); c.font = '600 10.5px Inter, sans-serif';
  const col = (a, left) => a.forEach(it => {
    const act = it.id === state.sel || it.id === state.hov, tw = c.measureText(it.label).width, bx = left ? 258 : w - tw - 30, ex = left ? bx + tw + 14 : bx;
    c.strokeStyle = act ? '#FF6A00' : (state.dark ? 'rgba(190,190,190,.5)' : 'rgba(11,26,46,.4)'); c.lineWidth = act ? 1.6 : .9;
    c.beginPath(); c.moveTo(it.sx, it.sy); c.lineTo(left ? ex + 6 : ex - 6, it.ly); c.lineTo(left ? ex : ex, it.ly); c.stroke();
    c.fillStyle = act ? '#FF6A00' : '#1A5FBF'; c.beginPath(); c.arc(it.sx, it.sy, act ? 3.6 : 2.6, 0, TAU); c.fill();
    c.fillStyle = act ? '#FF6A00' : (state.dark ? 'rgba(12,12,12,.92)' : 'rgba(255,255,255,.92)'); c.strokeStyle = act ? '#FF6A00' : (state.dark ? '#3A3A3A' : '#C8D4E8');
    c.beginPath(); c.roundRect ? c.roundRect(bx, it.ly - 10, tw + 14, 20, 3) : c.rect(bx, it.ly - 10, tw + 14, 20); c.fill(); c.stroke();
    c.fillStyle = act ? '#fff' : (state.dark ? '#ECECEC' : '#0B1A2E'); c.fillText(it.label, bx + 7, it.ly + 3.6);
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
  const res = buildBogie(root, { cad: lab.cad, noPick: true, trailer: state.type !== 'MC' }); lab.list = res.comps; lab.spin = res.spin;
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
    const tr = state.type !== 'MC';
    $('mt').textContent = tr ? 'Trailer bogie lab: same bolsterless frame as the motor bogie, no motors, wheel-mounted discs' : 'Motor bogie lab: bolsterless, frame-suspended motors, wheel-mounted discs';
    ctl.innerHTML = `Explode <input type="range" id="lx" min="0" max="100" value="40" style="width:90px"><button id="lTop">Top-down plan</button><button id="lIso">3D</button><button id="lCad">CAD colours</button>`;
    lab.explode = .4; lab.speed = 130; lab.cad = false; buildLabBogie(); Object.assign(lab.cam, { tYaw: -.7, tPitch: .4, tDist: 7.5 }); lab.cam.tTgt.set(0, .6, 0);
    info.innerHTML = `<div class="hd"><span class="tag">SLIDES 25–31</span><div class="ttl">Bolsterless bogie with fully suspended traction motors</div></div>
      <p class="t">The Fiat 160 km/h bogie could not be a motor bogie, so ICF developed a new bogie used under both motor and trailer coaches. Disc brakes are mounted on the wheel, not the axle, which frees the axle for the gearbox.</p>
      <h4>Why this layout</h4><ul class="pl"><li>Lower unsprung mass</li><li>Better ride comfort</li><li>Fewer wearing parts</li><li>Greater stability at speed (yaw dampers, rigid rubber items)</li><li>Better curving; speed potential 200 km/h</li></ul>
      ${tr ? '<h4>Trailer version</h4><p class="t">Under a DTC, TC or NDTC the frame, air springs, dampers, axle boxes and wheel discs are the same; the motor and gear positions are simply empty. The presentations say the new bogie was made as one design for both motor and trailer coaches so car body and bogie stay standardised.</p>' : ''}
      <h4>${tr ? 'Where the motors would sit' : 'Diagonal drive'}</h4><p class="t">The motor and gearbox of one axle sit on opposite sides from those of the other axle, so mass is balanced around the bogie centre. Use "Top-down plan" to see it. This arrangement is shown in the bogie CAD slide; part sizes here are proportional, not measured.</p>
      <div class="note"><b>Validation:</b> frame EN 13749:2011, bolted joints VDI 2230:2014, monobloc wheel EN 13979-1, running behaviour EN 14363:2016 (stable to 180 km/h).</div>`;
    $('lx').oninput = e => lab.explode = e.target.value / 100;
    if (XA && XA.labParts) XA.labParts(info);
    $('lTop').onclick = () => { Object.assign(lab.cam, { tYaw: 0, tPitch: 1.5, tDist: 6.5 }); lab.explode = 0; $('lx').value = 0; };
    $('lIso').onclick = () => { Object.assign(lab.cam, { tYaw: -.7, tPitch: .4, tDist: 7.5 }); lab.explode = .4; $('lx').value = 40; };
    $('lCad').onclick = e => { lab.cad = !lab.cad; e.target.classList.toggle('on', lab.cad); buildLabBogie(); };
  } else if (type === 'gear') {
    $('mt').textContent = 'Drive cutaway: motor, coupling, 19-tooth pinion and 98-tooth gear (5.158 : 1)';
    ctl.innerHTML = `Explode <input type="range" id="lx" min="0" max="100" value="45" style="width:90px"> Speed <input type="range" id="ls" min="0" max="200" value="130" style="width:100px"><b id="lsv">130 km/h</b><button id="lw">Wheel 952 new</button>`;
    lab.explode = .45; lab.speed = 130; lab.worn = false; buildLabGear(); Object.assign(lab.cam, { tYaw: -.55, tPitch: .28, tDist: 6.2 }); lab.cam.tTgt.set(.2, -.1, 0);
    info.innerHTML = `<div class="hd"><span class="tag">GENERAL</span><div class="ttl">Single-stage reduction</div></div><div class="tele" id="tele"></div>
      <p class="t">The pinion turns about 5.16 times for each turn of the axle gear, so a motor running at several thousand rpm drives a wheel at a few hundred. The tooth counts (19:98) and the 952 / 877 mm wheel diameters are supplier reference data (TSA), not figures in the IRIMEE or depot slides. Teeth here are straight for clarity; the real gears are helical.</p>`;
    $('lx').oninput = e => lab.explode = e.target.value / 100; $('ls').oninput = e => { lab.speed = +e.target.value; $('lsv').textContent = lab.speed + ' km/h'; tele(); };
    $('lw').onclick = e => { lab.worn = !lab.worn; e.target.textContent = lab.worn ? 'Wheel 877 worn' : 'Wheel 952 new'; tele(); }; tele();
  } else if (type === 'brake') {
    BrakeLab.open({ lab, $, ctl, info });
  } else if (type === 'bdiag') {
    BrakeDiag.open({ box: document.querySelector('#modal .mbox'), title: $('mt'), ctl, info, canvasWrap: document.querySelector('.mcv') });
  } else {
    /* the neutral-section viewer lives in coach/ns*.js (facts in nsdata.js) */
    NSV.open({ box: document.querySelector('#modal .mbox'), title: $('mt'), ctl, info, canvasWrap: document.querySelector('.mcv') });
  }
};
function tele() {
  const d = lab.worn ? .877 : .952, wr = (lab.speed * 1000 / 60) / (Math.PI * d), mr = wr * 98 / 19;
  $('tele').innerHTML = `<div><small>Wheel</small><b>${Math.round(wr)} rpm</b></div><div><small>Motor</small><b>${Math.round(mr)} rpm</b></div><div><small>Stator freq. (4-pole, no slip)</small><b>${(mr * 2 / 60).toFixed(1)} Hz</b></div><div><small>Ratio</small><b>5.158</b></div>`;
}
const closeModal = () => { if (lab.type === 'ns') NSV.close(); if (lab.type === 'bdiag' && window.BrakeDiag) BrakeDiag.close(); if (lab.type === 'brake' && window.BrakeLab) BrakeLab.close(); $('modal').classList.remove('open'); lab.type = null; };
$('mx').onclick = closeModal;
$('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

/* ───────────────────────── frame loop ───────────────────────── */
let last = performance.now();
/* power saving: the 3D view is only redrawn while something moves (input, camera easing, motion, run mode, an open lab);
   touch screens are held to ~30 fps, and the render resolution steps down by itself if the device cannot keep up */
const COARSE = matchMedia('(pointer:coarse)').matches;
let wakeUntil = 0, lastR = 0, emaR = 33, nR = 0, dprNow = COARSE ? 1.5 : 2;
const wake = (ms) => { wakeUntil = performance.now() + (ms || 1600); };
['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'click', 'input', 'change', 'touchstart', 'resize'].forEach(ev => addEventListener(ev, () => wake(), { passive: true, capture: true }));
function renderGate(ts) {
  if (lab.type === 'bdiag' || lab.type === 'ns') return false;   // an SVG sheet covers the 3D scene: give it the whole frame budget
  if (COARSE && ts - lastR < 30) return false;
  const moving = state.sim || state.run || lab.type || ts < wakeUntil || state.ga || Math.abs(state.explode - state.target) > .001 ||
    (pan && Math.abs(pan.k - (state.panto ? 1 : 0)) > .002) || Math.abs(cam.tYaw - cam.yaw) + Math.abs(cam.tPitch - cam.pitch) + Math.abs(cam.tDist - cam.dist) > 1e-3 || cam.tgt.distanceToSquared(cam.tTgt) > 1e-6;
  if (!moving) return false;
  const d = ts - lastR; lastR = ts;
  if (COARSE && d < 250) { emaR = emaR * .92 + d * .08; if (++nR > 90) { nR = 0; if (emaR > 48 && dprNow > 1) { dprNow = Math.max(1, dprNow - .25); renderer.setPixelRatio(dprNow); } } }
  return true;
}
function frame(ts) {
  const dt = Math.min(.05, (ts - last) / 1000); last = ts;
  if (state.sim || state.run) state.t += dt;
  const k = 1 - Math.exp(-9 * dt);
  state.explode += (state.target - state.explode) * k;
  if (renderer && !state.ga && !window.DRIVING && renderGate(ts)) {
    const st = $('stage'), w = st.clientWidth, h = st.clientHeight;
    if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) renderer.setSize(w, h, false);
    fitFov(camera, w / h); camera.aspect = w / h; camera.updateProjectionMatrix();
    stepCam(cam, k); placeCam(camera, cam);
    const e = state.explode;
    parts.forEach(p => { p.g.visible = !!state.vis[p.layer] && !p.hide && !(state.cut && (p.id === 'ceiling' || p.id === 'safety_roof')); p.g.position.set(p.vec.x * e, p.vec.y * e, p.vec.z * e); });
    trackGroup.position.y = -2.75 * e; trackGroup.visible = state.vis[5] && cam.pitch > -.1;
    { const below = Math.min(1, Math.max(0, -cam.pitch / .4)), day = state.night ? .25 : 1; bellyL.intensity = 1.6 * below * day; if (hemiL) hemiL.groundColor.setHex(0x4a5568).lerp(BELLY_SKY, below); }
    if (pan) { const tk = state.panto ? 1 : 0; if (Math.abs(pan.k - tk) > .002) pan.set(pan.k + (tk - pan.k) * (1 - Math.exp(-3.5 * dt))); }
    if (oheRoot) oheRoot.visible = state.explode < .12 || state.run;
    if (state.run) {
      state.runX += state.speed / 3.6 * dt; stepScenery(); const sw = Math.min(1, state.speed / 50);
      const sg = consist || coachGroup; sg.position.y = Math.sin(state.t * 13) * .004 * sw; if (!consist) sg.rotation.z = Math.sin(state.t * 6.1) * .0012 * sw; updateConsist(dt);
    }
    if (state.sim || state.run) { const om = state.run ? state.speed / 3.6 / .476 : 6; spinners.forEach(s => s.obj.rotation.z -= dt * om); fans.forEach(f => f.rotation.y += dt * 14); }
    flashRefs.forEach(x => { const on = state.lights && state.lead && Math.sin(state.t * 7) > 0; x.m.opacity = on ? (state.night ? .9 : .3) : 0; x.o.visible = on; });
    processHover(); renderer.render(scene, camera); drawCallouts(w, h);
  }
  if (state.ga) drawGA();
  if (lab.type && lab.r) {
    const a = document.querySelector('.mcv'), w = a.clientWidth, h = a.clientHeight;
    if (lab.type === 'ns' || lab.type === 'bdiag') { /* drawn as SVG by NSV and BrakeDiag */ }
    else {
      lab.r.setSize(w, h, false); fitFov(lab.camera, w / h); lab.camera.aspect = w / h; lab.camera.updateProjectionMatrix(); stepCam(lab.cam, k); placeCam(lab.camera, lab.cam);
      if (lab.type === 'bogie') {
        lab.list.forEach(c => c.g.position.set(c.vec[0] * lab.explode * 1.6, c.vec[1] * lab.explode * 1.6, c.vec[2] * lab.explode * 1.6));
        const om = (lab.speed / 3.6) / .476; lab.spin.forEach(s => s.obj.rotation.z -= om * dt * .25);
      } else if (lab.type === 'brake') {
        if (window.BrakeLab) BrakeLab.frame(dt, w, h);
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

/* ───────────────────────── coach switching, formation strip, train tab ───────────────────────── */
function setCoach(type, pos) {
  state.noCone = false; document.dispatchEvent(new CustomEvent('coach:type'));      // a change of coach ends the coupler study view
  state.type = type; state.pos = pos || (FORMATION.indexOf(type) + 1);
  if (type !== 'MC' && type !== 'NDTC') state.variant = 'cc';
  if (state.run) { renderParts($('q').value || ''); select(state.sel); updateCoachUI(); preset(state.preset); return; }          // the whole train is already built: just move the focus
  clearCoach(); buildCoach(type); state.hov = null;
  if (seatParts.ec) { seatParts.cc.hide = state.variant !== 'cc'; seatParts.ec.hide = state.variant !== 'ec'; }
  redrawDecals(); applyMaterials(); applyScene(); renderParts($('q').value || ''); select(state.sel); updateCoachUI(); preset(state.preset);
}
function renderRake() {      // the four coach types of the rake (no C1..C16 chips)
  const SUB = { DTC: 'cab + nose', MC: 'motors', TC: 'pantograph', NDTC: 'plain' };
  $('rake').innerHTML = ['DTC', 'MC', 'TC', 'NDTC'].map(t => `<button class="rk ${COACH_TYPES[t].cls}${t === state.type ? ' on' : ''}" data-type="${t}" title="${COACH_TYPES[t].name}"><b>${t}</b><span>${SUB[t]}</span></button>`).join('');
  $('rake').querySelectorAll('button').forEach(b => b.onclick = () => { const t = b.dataset.type; if (t !== state.type) setCoach(t, FORMATION.indexOf(t) + 1); });
}
const coachId = n => state.zone + ' ' + coachNo(n);
function renderTrain() {
  const CT = COACH_TYPES[state.type];
  $('tab-train').innerHTML = `<div class="hd"><span class="tag">${state.type}</span><div class="ttl">${esc(CT.name)}</div><div class="lyl">${esc(CT.bu)} · ${esc(CT.qty)} · ${esc(CT.pw)}</div></div>
    <p class="t">${esc(CT.blurb)}</p>
    <div class="kv">${CT.facts.map(k => `<div><b>${esc(k[0])}</b><span>${esc(k[1])}</span></div>`).join('')}</div>
    <h4>Identification (edit: the 3D decals and boards update)</h4>
    <div class="form"><label>Zone<select id="inZone">${Object.keys(ZONES).map(z => `<option value="${z}"${z === state.zone ? ' selected' : ''}>${z}  ${ZONES[z]}</option>`).join('')}</select></label><label>Coach no. of C1<input id="inBase" maxlength="6" value="${state.base}"></label><label>Train no.<input id="inNo" maxlength="5" value="${esc(state.trainNo)}"></label><label class="w">Destination board<input id="inDest" maxlength="22" value="${esc(state.dest)}"></label></div>
    <p class="t" style="font-size:11.5px;color:var(--tx3)">Side markings copy what is on the real coaches: the owning-zone code in Hindi and English with a six-digit coach number (top, left), a small LED board reading the coach code and "Vande Bharat" (top, right), the "वंदे भारत EXPRESS" logo and "INDIAN RAILWAYS" lettering (lower body). Position C1 to C16 follows the depot formation; chair cars are coded C and executive cars E. The coach numbers here are illustrative, not a real rake.</p>
    <h4>All 16 coaches (click to open)</h4>
    <table class="st form-t"><thead><tr><th>Pos</th><th>Type</th><th>ID</th><th>Seats</th><th>Carries</th></tr></thead><tbody>${FORMATION.map((t, i) => { const C = COACH_TYPES[t]; return `<tr data-pos="${i + 1}" class="${i + 1 === state.pos ? 'sel' : ''}"><td>C${i + 1}</td><td><span class="pill ${C.cls}">${t}</span></td><td class="cid">${esc(coachId(i + 1))}</td><td>${C.seats}</td><td>${t === 'TC' ? 'Pantograph, transformer' : t === 'MC' ? 'Motors, converter' : t === 'DTC' ? 'Cab, compressor' : '415 V contactor'}</td></tr>`; }).join('')}</tbody></table>
    <h4>Basic units</h4><ul class="pl"><li>C1 to C4: DTC · MC · TC · MC (end unit with front cab)</li><li>C5 to C8: NDTC · MC · TC · MC (middle unit)</li><li>C9 to C12: NDTC · MC · TC · MC (middle unit)</li><li>C13 to C16: MC · TC · MC · DTC (end unit, mirror image)</li></ul>
    <div class="note"><b>Reading the formation.</b> The pointed nose is on the DTC, the pantograph on the TC, and the traction motors under the MC. The NDTC is the plain coach that starts each middle unit. Each 4-car unit has one pantograph; half of the 16 coaches are powered.</div>`;
  const refreshIds = () => document.querySelectorAll('.cid').forEach((el, i) => el.textContent = coachId(i + 1));
  const bind = (id, key, up) => { $(id).oninput = e => { state[key] = up ? e.target.value.toUpperCase() : e.target.value; redrawDecals(); }; };
  bind('inNo', 'trainNo', false); bind('inDest', 'dest', true);
  $('inZone').onchange = e => { state.zone = e.target.value; redrawDecals(); refreshIds(); };
  $('inBase').oninput = e => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); if (v > 99999) { state.base = v; redrawDecals(); refreshIds(); } };
  $('tab-train').querySelectorAll('tbody tr').forEach(r => r.onclick = () => setCoach(FORMATION[r.dataset.pos - 1], +r.dataset.pos));
}
function updateCoachUI() {
  const T = state.type, CT = COACH_TYPES[T], vis = (id, on) => { const e = $(id); if (e) e.style.display = on ? '' : 'none'; };
  document.querySelectorAll('#coachSel button').forEach(b => b.classList.toggle('on', b.dataset.type === T));
  $('coachBlurb').innerHTML = `<b>${esc(CT.name)}</b> · ${esc(CT.qty)}`;
  vis('lLead', T === 'DTC'); vis('variants', T === 'MC' || T === 'NDTC'); vis('varh', T === 'MC' || T === 'NDTC'); vis('lPanto', T === 'TC');
  document.querySelectorAll('#variants button').forEach(b => b.classList.toggle('on', b.dataset.var === state.variant));
  document.querySelector('[data-cam="nose"]').style.display = T === 'DTC' ? '' : 'none';
  vis('openGear', T === 'MC'); $('openBogie').querySelector('b').textContent = T === 'MC' ? 'Motor bogie lab' : 'Trailer bogie lab';
  $('brandSub').innerHTML = `Rajendra Nagar Coaching Complex, Patna · Danapur Division, ECR`;
  renderRake(); renderTrain();
  document.dispatchEvent(new CustomEvent('coach:type', { detail: { type: T, pos: state.pos } }));
}

/* ───────────────────────── init ───────────────────────── */
function init() {
  window.__cv = { state, select, deselect, focus: focusPart, snapshot, setCoach, preset, tab, onCoach, setExplode, setRun, highlight: ids => { state.multi = new Set(ids || []); (ids || []).forEach(i => { const c = COMP_MAP[i]; if (c && !state.vis[c.layer]) state.vis[c.layer] = true; }); renderLayers(); applyMaterials(); } };   // hook for tutor.js (language, tutor, quiz, tour)
  renderLayers(); renderStatic();
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => tab(b.dataset.tab));
  $('q').oninput = e => renderParts(e.target.value);
  $('explode').oninput = e => { state.target = e.target.value / 100; $('exv').textContent = e.target.value + '%'; };
  document.querySelectorAll('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  document.querySelectorAll('#paint button').forEach(b => b.onclick = () => { state.real = b.dataset.paint === 'real'; document.querySelectorAll('#paint button').forEach(x => x.classList.toggle('on', x === b)); applyMaterials(); });
  document.querySelectorAll('#coachSel button').forEach(b => b.onclick = () => setCoach(b.dataset.type));
  document.querySelectorAll('#variants button').forEach(b => b.onclick = () => {
    state.variant = b.dataset.var; document.querySelectorAll('#variants button').forEach(x => x.classList.toggle('on', x === b));
    if (seatParts.ec) { seatParts.cc.hide = state.variant !== 'cc'; seatParts.ec.hide = state.variant !== 'ec'; } redrawDecals();
  });
  document.querySelectorAll('#cams button').forEach(b => b.onclick = () => preset(b.dataset.cam));
  $('tLabels').onchange = e => state.labels = e.target.checked; $('tSim').onchange = e => state.sim = e.target.checked;
  if (COARSE) { state.sim = false; $('tSim').checked = false; }                    // phones start with the continuous spin animation off
  $('tPanto').onchange = e => state.panto = e.target.checked;
  $('tEdges').onchange = e => { state.edges = e.target.checked; applyMaterials(); };
  $('tTheme').onchange = e => setDark(e.target.checked);
  $('mTheme').onclick = () => setDark(!state.dark);
  document.querySelectorAll('#scene button').forEach(b => b.onclick = () => setScene(b.dataset.sc === 'night'));
  $('tGuides').onchange = e => state.guides = e.target.checked;
  $('tLights').onchange = e => { state.lights = e.target.checked; applyLights(); };
  $('tLead').onchange = e => { state.lead = e.target.checked; applyLights(); };
  $('btnRun').onclick = () => setRun(!state.run);
  $('runSpeed').oninput = e => { state.speed = +e.target.value; $('spv').textContent = state.speed + ' km/h'; $('spdv').textContent = state.speed; };
  $('sideToggle').onclick = toggleSide;
  document.addEventListener('keydown', e => {
    const t = e.target, typing = t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'checkbox' && t.type !== 'range';
    if (e.key === 'Escape') { if ($('modal').classList.contains('open')) return; if (typing) { t.blur(); return; } if (state.sel) deselect(); }
    else if ((e.key === 'i' || e.key === 'I') && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) toggleSide();
  });
  $('btnGA').onclick = e => { state.ga = !state.ga; e.target.classList.toggle('on', state.ga); $('ga').classList.toggle('on', state.ga); $('callouts').style.display = state.ga ? 'none' : 'block'; };
  $('openBogie').onclick = () => openModal('bogie'); $('openGear').onclick = () => openModal('gear'); $('openNS').onclick = () => openModal('ns'); $('openBrake').onclick = () => openModal('brake');
$('openBD').onclick = () => openModal('bdiag');

  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: !(matchMedia('(pointer:coarse)').matches && (devicePixelRatio || 1) >= 2), alpha: true, powerPreference: 'high-performance' });
  } catch (e) { $('nogl').style.display = 'flex'; renderParts(); select(state.sel); updateCoachUI(); requestAnimationFrame(frame); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, COARSE ? 1.5 : 2)); renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const SHADOWS = false; renderer.shadowMap.enabled = SHADOWS; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(32, 1, .3, 1800);
  scene.environment = makeEnv(renderer); key = addLights(scene, SHADOWS);
  hemiL = scene.children.find(c => c.isHemisphereLight); fillL = scene.children.filter(c => c.isDirectionalLight)[1];
  bellyL = new THREE.DirectionalLight(0xF2F5FA, 0); bellyL.position.set(8, -22, 10); scene.add(bellyL);      // lights the underside when it is looked at from below
  coachGroup = new THREE.Group(); scene.add(coachGroup);
  buildTrack(); attachOrbit($('gl'), cam, onHover, onClick);
  const q = new URLSearchParams(location.search), qt = (q.get('coach') || '').toUpperCase();
  setCoach(COACH_TYPES[qt] ? qt : 'DTC'); setMode('classic');
  window.__coach = { state, parts, cam, select, deselect, preset, setMode, setCoach, setScene, setRun, applyLights, scene, renderer, applyMaterials, wake };
  XA = { state, cam, picks, select, setCoach, renderLayers, onCoach, $, esc, buildBogie, makeEnv, addLights, attachOrbit, stepCam, placeCam, mkCam, lab, getCamera: () => camera };
  if (window.coachExtras) { try { window.coachExtras(XA); } catch (e) { console.error('extras', e); } }
  wake(5000); try { new ResizeObserver(() => wake()).observe($('stage')); } catch (e) {}
  requestAnimationFrame(frame);
}
init();
})();
