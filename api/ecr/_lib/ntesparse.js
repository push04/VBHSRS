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

/* ---- other NTES pages: Live Station board, full route, average delay. Each returns null if the layout is not recognised. ---- */
const labelMin = s => {
  s = (s || '').replace(/&nbsp;/g, ' ').trim();
  if (/^(on|right) time$/i.test(s)) return 0;
  let m = /^(\d{1,2}):(\d{2})\s*hrs?\.?$/i.exec(s); if (m) return +m[1] * 60 + +m[2];
  m = /^(\d{1,4})\s*mins?\.?$/i.exec(s); return m ? +m[1] : null;
};
const clean = s => (s || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function boardCell(cell) {
  const word = /(Source|Destination)/.exec(cell);
  const t = /<font color="?\w+"?>\s*(\d{2}:\d{2})(\*?)\s*<\/font>/.exec(cell);
  if (!t) return word ? { kind: word[1].toLowerCase() } : null;
  const lab = /<span class="w3-round w3-\w+[^>]*>([^<]+)<\/span>/.exec(cell), sch = /<font size="1">(?:&nbsp;)*\s*(\d{2}:\d{2})/.exec(cell);
  return { expected: t[1], actual: t[2] === '*', scheduled: sch ? sch[1] : null, delay_min: lab ? labelMin(lab[1]) : null, label: lab ? clean(lab[1]) : null };
}
function parseStation(html) {
  if (typeof html !== 'string' || html.length < 2000) return null;
  const parts = html.split(/<tr><td nowrap style="width:20px;"[^>]*>/).slice(1), trains = [];
  for (const p of parts) {
    const id = /<b>(\d{5})<\/b>&nbsp;\|\s*<b>\s*([^<]*?)\s*<\/b>/.exec(p); if (!id) continue;
    const rt = /\(([A-Z0-9]+)-([A-Z0-9]+)\)&nbsp;([^<]*)<br\/?>([^<]*)/.exec(p);
    const cells = [...p.matchAll(/<td\s+nowrap\s+width="130px">([\s\S]*?)<\/td>/g)].map(m => m[1]);
    const pf = /<td\s+width="80px">\s*<b>([^<]*)<\/b>/.exec(p);
    trains.push({ number: id[1], name: clean(id[2]), from: rt ? rt[1] : null, to: rt ? rt[2] : null, type: rt ? clean(rt[3]) : null, classes: rt ? clean(rt[4]) : null,
      arr: boardCell(cells[0] || ''), dep: boardCell(cells[1] || ''), platform: pf ? clean(pf[1]) : null });
  }
  return trains.length ? { trains } : null;
}

function routeHalf(h) {
  const tm = [...h.matchAll(/(\d{2}:\d{2}) (\d{2}-[A-Za-z]{3})(\*?)/g)], chip = /<span class="w3-round w3-(?:red|green|orange|blue)"[^>]*>([^<]+)<\/span>/.exec(h);
  if (!tm.length) return null;
  const e = tm[1] || null;
  return { scheduled: `${tm[0][1]} ${tm[0][2]}`, expected: e ? `${e[1]} ${e[2]}` : null, actual: !!(e && e[3]), delay_min: chip ? labelMin(chip[1].replace(/^(\d+)\s*Min$/i, '$1 Mins')) : null };
}
function parseRoute(html) {
  if (typeof html !== 'string' || html.length < 2000) return null;
  const title = /<title>(\d{5}) - ([^<]+)<\/title>/.exec(html); if (!title) return null;
  const cur = /<div class="panel w3-green"[^>]*><b>([^<]+)<\/b>/.exec(html), sd = /Start Date : (\d{2}-[A-Za-z]{3}-\d{4})/.exec(html);
  const stops = [];
  for (const c0 of html.split('stopRow"').slice(1)) {
    const c = c0.split('w3-sand nonStopRow')[0];
    const code = /<b>([A-Z0-9]{1,6})\s*<span class="w3-round w3-orange"[^>]*>PF ([^<]*)<\/span>/.exec(c), name = /<font size="1"><b>([^<]+)<\/b><br>/.exec(c);
    if (!code || !name) continue;
    const [left, rest] = c.split('w3-bar-block'), right = (rest || '').split('float:right;text-align:right;')[1] || '', km = /<b>(\d+)<\/b>\s*KMs/.exec(c);
    stops.push({ code: code[1], name: clean(name[1]), platform: clean(code[2]), km: km ? +km[1] : 0, arr: routeHalf(left), dep: routeHalf(right) });
  }
  return stops.length ? { train: { number: title[1], name: clean(title[2]), start_date: sd ? sd[1] : null }, current: cur ? clean(cur[1]) : null, stops } : null;
}

function parseAvg(html) {
  if (typeof html !== 'string' || html.length < 1000) return null;
  const head = /<span >(\d{5}) ([^<]*)<\/span>/.exec(html), days = /Days of Run: &nbsp;<\/span>([^<]*)</.exec(html), stops = [];
  for (const r of html.split(/<tr>/).slice(1)) {
    const tds = [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m => clean(m[1]));
    if (tds.length === 5 && /^\d+$/.test(tds[0])) {
      const f = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(v); return m ? +m[1] * 60 + +m[2] : null; };
      stops.push({ name: tds[1], code: tds[2], avg_arr_delay_min: f(tds[3]), avg_dep_delay_min: f(tds[4]) });
    }
  }
  return stops.length ? { train: { number: head ? head[1] : null, name: head ? clean(head[2]) : null, days: days ? clean(days[1]) : null }, stops } : null;
}
Object.assign(module.exports, { parseStation, parseRoute, parseAvg, labelMin });
