'use strict';
/* Writes golden vectors from the live RS-HSRA JS (learn/assets/rail.js) for the Python parity tests.
   The Archard and Klingel formulas live inside index.html, so they are re-stated here verbatim from buildRWCharts(); keep in sync. */
const fs = require('fs'), path = require('path');
const ML = require('../learn/assets/mathlib.js'); global.ML = ML;
const R = require('../learn/assets/rail.js');
const out = { hertz: [], ellipse: [], kalker: [], polach: [], ck: [], archard: [], klingel: [] };
for (const rw of [0.4, 0.46, 0.5]) for (const d of [1e-5, 1e-4]) out.hertz.push({ rw, delta: d, g: R.hertzG(rw), force: R.hertzForce(d, rw), stiff: R.hertzStiffness(50000, rw) });
for (const [Q, R1, R2, R3] of [[50000, 0.46, Infinity, 0.3], [60000, 0.46, 0.2, 0.3], [40000, 0.4, 0.5, 0.3]]) out.ellipse.push({ Q, R1, R2: R2 === Infinity ? 'inf' : R2, R3, ...R.hertzEllipse(Q, R1, R2, R3) });
for (const ab of [0.05, 0.1, 0.25, 0.8, 4, 12]) out.kalker.push({ ab, c: R.kalkerC11(ab) });
const p = { Q: 50000, G: 80.77e9, a: 0.006, b: 0.004, C: 4.5, mu0: 0.35, A: 0.4, B: 0.25 };
for (const [s, V] of [[0.001, 30], [-0.004, 20], [0.02, 40], [0, 10]]) out.polach.push({ s, V, p, f: R.polach(s, V, p) });
for (const v of [0, 40, 100, 160]) out.ck.push({ v, mu: R.curtiusKniffler(v) });
const hard = 2 * 300 * 280 / (300 + 280);
for (const [v, Tg] of [[10, 80], [25, 150], [0.2, 100]]) out.archard.push({ v, Tg, hardness: 300, railHard: 280, kwear: 1.5, w: v > 0.5 ? (1.5 * 1e-4 * Tg / (hard * 9.8e6)) * (1000 / v) * 1e9 : 0 });
for (const [conic, yaw, wheel] of [[0.1, 5, 920], [0.2, 5, 920], [0.2, 8, 840]]) { const Rw = wheel / 2000, Lk = 2 * Math.PI * Math.sqrt(Rw * 0.7175 / conic), fy = Math.sqrt(yaw * 1e6 / 1800) / (2 * Math.PI); out.klingel.push({ conic, yaw, wheel, vc: Lk * fy * 3.6 }); }
fs.writeFileSync(path.join(__dirname, '..', 'agent', 'tests', 'golden_rail.json'), JSON.stringify(out, null, 1));
console.log('golden vectors written');
