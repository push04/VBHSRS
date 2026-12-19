'use strict';
/* Parses the data embedded in the public NTES spot-train map page (TrnMap?opt=map&subOpt=spot): JavaScript arrays such as
   train, cStn, jStn, myStns, myStnNames, runInfo. Returns null if the page does not look like a live train (no data, changed layout). */
const arr = (html, name) => {
  const m = new RegExp('var\\s+' + name + '\\s*=\\s*\\[(.*?)\\]\\s*;', 's').exec(html);
  return m ? [...m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(x => x[1]) : null;
};
const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const stamp = s => { const m = /(\d{2})-([A-Za-z]{3})-(\d{4})\s+(\d{2}):(\d{2})/.exec(s || ''); return m && m[2] in MON ? Date.UTC(+m[3], MON[m[2]], +m[1], +m[4], +m[5]) / 60000 : null; };
const delayMin = s => { s = (s || '').trim(); if (/^on time$/i.test(s)) return 0; const m = /^(\d{1,3}):(\d{2})$/.exec(s); return m ? +m[1] * 60 + +m[2] : null; };
const half = (s, edge) => { const [t, d] = (s || '').split('|'); if (!t || t === edge) return null; return { time: t, delay_min: delayMin(d), label: (d || '').trim() || null }; };

function parseSpot(html) {
  if (typeof html !== 'string' || html.length < 2000) return null;
  const train = arr(html, 'train'), c = arr(html, 'cStn'), codes = arr(html, 'myStns'), names = arr(html, 'myStnNames'), run = arr(html, 'runInfo');
  if (!train || train.length < 7 || !codes || !run || !codes.length || run.length < codes.length) return null;
  const nowT = stamp(c && c[1]);
  const stops = codes.map((code, i) => {
    const [a, d] = (run[i] || '').split('#');
    const arrv = half(a, 'Source'), dep = half(d, 'Destination'), ref = stamp((dep || arrv || {}).time);
    return { code, name: (names && names[i]) || code, arr: arrv, dep, passed: nowT != null && ref != null ? ref <= nowT : null };
  });
  return {
    train: { number: train[0], name: train[1], from: train[2], to: train[3], from_code: train[4], to_code: train[5], start_date: train[6] },
    current: c ? { code: c[0], text: c[1], next: c[2] || null } : null,
    stops,
  };
}
module.exports = { parseSpot, delayMin };
