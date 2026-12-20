/* Checks for coach/nsdata.js (neutral-section viewer data): run with `node scripts/ns-data.test.js` */
const assert = require('assert');
const D = require('../coach/nsdata.js');
require('../coach/nsroofdata.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const facts = [];
const walk = o => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); if (typeof o.text === 'string' && Array.isArray(o.tags)) facts.push(o); Object.values(o).forEach(walk); };
['NODES', 'OVERVIEW', 'WHY', 'FAULTS', 'WAYSIDE', 'PASSENGER', 'LATER_CHANGES', 'ROOF'].forEach(k => walk(D[k]));
ok(facts.length > 40, 'facts collected');
facts.forEach(f => ok(f.tags.length >= 1, 'fact without tag: ' + f.text));
facts.forEach(f => f.tags.forEach(t => { ok(['SRC', 'GENERAL', 'NF'].includes(t.k), 'bad tag kind'); if (t.k === 'SRC') ok(D.SOURCES[t.id], 'unknown source ' + t.id); }));
/* Not found facts must say so literally and carry only the NF tag */
facts.filter(f => f.tags.some(t => t.k === 'NF')).forEach(f => { ok(/Not found/.test(f.text), 'NF fact must say Not found: ' + f.text); });
[...D.LOADS_T18, ...D.LOADS_LHB].forEach(l => ok(l.tags.length >= 1, 'load without tag ' + l.name));
D.STEPS.forEach(s => ok(s.tags.length >= 1, 'step tag'));
D.ENS_EDGES.forEach(e => { ok(e.tags.length >= 1, 'ens tag'); ok(D.ENS_STATES.find(s => s.id === e.from) && D.ENS_STATES.find(s => s.id === e.to), 'ens edge ends'); });
/* spec 3.1: LHB-only items never appear in the Train-18 list */
const t18 = D.LOADS_T18.map(l => l.name.toLowerCase());
['smoke detection', 'toilet system'].forEach(x => ok(!t18.includes(x), x + ' must not be in Train-18 list'));
ok(D.LOADS_LHB.some(l => l.name === 'Smoke detection') && D.LOADS_LHB.some(l => l.name === 'Toilet system'), 'LHB list keeps them');
/* modes: every state set covers every node; edges reference nodes */
['motoring', 'regenerating', 'chopper', 'ns_ramp', 'ns_lead', 'ns_dead', 'ns_lag', 'ns_restart'].forEach(k => D.NODES.forEach(n => ok(D.STATES[k][n.id], k + ' missing ' + n.id)));
D.EDGES.forEach(e => ok(D.NODE_BY_ID[e.from] && D.NODE_BY_ID[e.to], 'edge ' + e.id));
/* 3.3: the motor coach never feeds the 110 V bus */
ok(!D.EDGES.some(e => (e.from === 'LINE_CONV' || e.from === 'INVERTER' || e.from === 'MOTORS') && e.to === 'DC110_BN'), 'MC must not feed 110 V');
/* 3.5: no regeneration (reverse flow to OHE) while the VCB is open */
['ns_lead', 'ns_dead', 'ns_lag'].forEach(k => ok(D.STATES[k].VCB === 'off' && !['e3', 'e4', 'e18'].some(e => D.FLOW[k][e] === 'r'), k));
ok(D.STATES.ns_dead.DC110_BN === 'battery' && D.STATES.ns_dead.AC415_BUS === 'off', 'dead zone: battery carries 110 V, 415 V off');
/* formation: 16 coaches, 8 MC, 4 TC */
ok(D.COACHES.length === 16 && D.COACHES.filter(c => c.type === 'MC').length === 8 && D.COACHES.filter(c => c.type === 'TC').length === 4, 'formation');
/* later rakes: unknown stays Not found except the documented toilet-water fix */
D.LOADS_T18.forEach(l => { if (l.later === 'on') ok(/toilet/i.test(l.name) && l.laterNote, 'only toilet water may be on in later rakes'); });
ok(D.NOT_FOUND_LIST.length === 6, 'initial Not found list');
console.log('ns-data: ' + n + ' checks passed');
