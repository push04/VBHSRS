/* ECR-OPT dashboard (real data only). Public sources and live weather; no simulated or demo values anywhere.
   All dynamic text goes through textContent via h(), so source content cannot inject markup. */
import { auth, onAuth, initAuth, signIn, signOut, authHeaders, canUseLive } from './auth.js';
import { bars as cBars, hbars, lines, heat, scatter, ranges, waterfall, legend, figure, fmt } from './charts.js';
import { classify, fogProb, fogRisk, FACTOR, BRAKE, muAvailable, stoppingM } from './adhesion.mjs';
const NS = 'http://www.w3.org/2000/svg';
const css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
function h(tag, attrs, ...kids) {
  const e = tag.startsWith('svg:') ? document.createElementNS(NS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === 'class') e.setAttribute('class', v); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const $ = id => document.getElementById(id);
const CONDCOL = { dry: '--green', damp: '--blue-mid', wet: '--blue', dew_or_fog: '--amber', leaf_or_oil: '--red' };
const CONDLAB = { dry: 'dry', damp: 'damp', wet: 'wet', dew_or_fog: 'dew or fog', leaf_or_oil: 'leaf or oil' };
const LIVE_N = 40, REFRESH_MS = 10 * 60 * 1000;
/* live-weather sites: best station (most ECR-zone trains) per 0.6 degree cell, so the sample spreads across the zone */
function liveSites() { const seen = new Set(), out = []; for (const s of state.base.stations) { const k = Math.floor(s.lat / 0.6) + ':' + Math.floor(s.lon / 0.6); if (!seen.has(k)) { seen.add(k); out.push(s); } } return out.slice(0, LIVE_N); }
const state = { boards: {}, cong: null, hf: null, acc: null, scn: { sec: 0, pct: -20, extra: 0 }, india: null, fogModel: null, fog: null, imp: undefined, base: null, live: null, liveAt: null, liveErr: null, tab: 'over', sel: null };

async function getJson(url, ms = 8000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
async function loadBase() { state.fogModel = await getJson('data/fog_model.json', 4000).catch(() => null); state.base = await getJson('data/real_base.json'); state.sel = state.base.stations[0].code; render(); }
async function loadLive() {
  if (!state.base) return;
  const st = liveSites();
  const q = new URLSearchParams({ latitude: st.map(s => s.lat).join(','), longitude: st.map(s => s.lon).join(','), timezone: 'Asia/Kolkata',
    current: 'temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,cloud_cover,wind_speed_10m,visibility' });
  try {
    const r = await getJson('https://api.open-meteo.com/v1/forecast?' + q);
    const arr = Array.isArray(r) ? r : [r];
    state.live = {}; arr.forEach((o, i) => { const c = o.current; c.fog_risk = fogRisk(c.temperature_2m, c.dew_point_2m, c.relative_humidity_2m, c.wind_speed_10m); c.fog_p = state.fogModel ? fogProb(c, state.fogModel) : null; c.cond = classify(c, state.fogModel); state.live[st[i].code] = c; });
    state.liveAt = Date.now(); state.liveErr = null;
  } catch (e) { state.liveErr = String(e.message || e); }
  render();
}

function banner() {
  const d = $('dot'), a = $('ageBadge');
  if (state.liveErr && !state.live) { d.className = 'dot bad'; a.textContent = 'live weather unavailable (' + state.liveErr + '); showing the static timetable only'; return; }
  if (!state.live) { d.className = 'dot warn'; a.textContent = 'loading live weather…'; return; }
  const m = Math.round((Date.now() - state.liveAt) / 60000), t = Object.values(state.live)[0].time;
  d.className = 'dot ' + (state.liveErr ? 'warn' : 'ok'); a.textContent = `live weather ${t.replace('T', ' ')} IST, fetched ${m} min ago${state.liveErr ? ' (refresh failed)' : ''}`;
}

/* ---------- map: Leaflet over OpenStreetMap, live and interactive ---------- */
const COND_HEX = { dry: '#00724D', damp: '#1A5FBF', wet: '#003FA5', dew_or_fog: '#B45309', leaf_or_oil: '#B91C1C' };
const M = { acc: null, delay: null, dsec: null, sec: null, secLines: {}, map: null, rail: null, radar: null, routes: null, stations: null, probe: null, started: false };
const wxRows = v => [['Condition', CONDLAB[v.cond]], ['Temp', v.temperature_2m + ' °C'], ['Humidity', v.relative_humidity_2m + ' %'], ['Dew spread', (v.temperature_2m - v.dew_point_2m).toFixed(1) + ' °C'], ['Visibility', v.visibility == null ? 'n/a' : Math.round(v.visibility) + ' m'], ['Fog chance', v.fog_p == null ? 'n/a' : Math.round(100 * v.fog_p) + ' %'], ['Rain', v.precipitation + ' mm'], ['Wind', v.wind_speed_10m + ' km/h'], ['Adhesion ×', FACTOR[v.cond]]];
function popupFor(s) {
  const lv = state.live && state.live[s.code], d = h('div', null, h('b', null, `${s.name} (${s.code})`), h('div', null, `${s.ecr_trains} ECR-zone trains, ${s.trains} total scheduled (2016)`), s.elev_m != null && h('div', null, `Ground level about ${s.elev_m} m (90 m elevation grid)`));
  if (lv) d.append(h('table', null, wxRows(lv).map(([k, v]) => h('tr', null, h('td', null, k), h('td', null, v)))), h('div', { style: 'color:#667;margin-top:3px' }, 'Live ' + lv.time.replace('T', ' ') + ' IST'));
  else d.append(h('div', { style: 'color:#667;margin-top:3px' }, 'No live reading for this station; click the map beside it for weather at that point.'));
  d.append(liveBox(s.code));
  d.append(h('div', { style: 'margin-top:5px' }, h('a', { href: '#', onclick: e => { e.preventDefault(); state.sel = s.code; state.tab = 'time'; document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x.dataset.tab === 'time')); renderTab(); } }, 'Show timetable profile')));
  return d;
}
/* live arrivals/departures with delay for one station: read from NTES by this site's server (sign-in required, cached 5 min) */
function liveBox(code) {
  const out = h('div', { style: 'margin-top:6px' });
  const btn = h('button', { class: 'lnk', onclick: async () => {
    btn.disabled = true; out.replaceChildren(h('span', { class: 'cap' }, 'Fetching live board…'));
    try {
      if (!canUseLive()) { out.replaceChildren(h('span', { class: 'cap' }, 'Sign in with your depot account to use live data. '), h('a', { href: '#', onclick: e => { e.preventDefault(); openAuth(); } }, 'Sign in')); btn.disabled = false; return; }
      const r = await fetch('../api/ecr/ntes?kind=station&hours=4&station=' + encodeURIComponent(code), { headers: authHeaders() }), j = await r.json();
      if (!r.ok) { out.replaceChildren(h('span', { class: 'cap' }, j.message || ({ not_enabled: 'The NTES reader is not switched on for this server.', no_live_data: 'NTES has no board for this station.' }[j.error]) || 'Live board unavailable (' + (j.error || r.status) + ').')); btn.disabled = false; return; }
      const rows = j.trains.map(t => { const x = t.arr && t.arr.delay_min != null ? t.arr : t.dep; return { number: t.number, name: t.name, state: t.platform ? 'platform ' + t.platform : '', delay_min: x ? x.delay_min : null }; }).filter(t => t.delay_min != null).sort((a, b) => (b.delay_min || 0) - (a.delay_min || 0)).slice(0, 12);
      out.replaceChildren(h('table', null, h('tr', null, ...['Train', 'Status', 'Late'].map(x => h('td', { style: 'font-weight:600' }, x))), rows.map(t => h('tr', null, h('td', null, `${t.number} ${(t.name || '').slice(0, 18)}`), h('td', null, (t.state || '').replace('-', ' ')), h('td', { style: t.delay_min > 15 ? 'color:#B91C1C;font-weight:600' : '' }, t.delay_min + ' min')))),
        h('div', { style: 'color:#667;margin-top:3px' }, `${j.trains.length} trains in the next 4 h${j.cached ? ` (cached ${j.age_s} s)` : ''}. Source: ${j.source.name}. Not an official system.`));
    } catch (e) { out.replaceChildren(h('span', { class: 'cap' }, 'Live feed unavailable: ' + e.message)); btn.disabled = false; }
  } }, 'Live board now');
  return h('div', null, btn, out);
}
async function radarLayer() {
  const j = await getJson('https://api.rainviewer.com/public/weather-maps.json');
  const f = (j.radar && j.radar.past && j.radar.past.slice(-1)[0]); if (!f) throw new Error('no radar frames');
  return L.tileLayer(`${j.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`, { opacity: .6, maxNativeZoom: 7, maxZoom: 18, attribution: 'Radar © RainViewer' });
}
function initMap() {
  if (M.map) return;
  const b = state.base, S = b.stations, bounds = L.latLngBounds(S.map(s => [s.lat, s.lon]));
  M.map = L.map('map', { zoomControl: true, preferCanvas: true, minZoom: 5 }).fitBounds(bounds.pad(0.08));
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(M.map);
  M.rail = L.tileLayer('https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png', { subdomains: 'abc', maxZoom: 19, opacity: .85, attribution: '<a href="https://www.openrailwaymap.org/" target="_blank" rel="noopener">OpenRailwayMap</a>' });
  M.routes = L.layerGroup(b.routes.map(r => L.polyline(r.map(p => [p[1], p[0]]), { color: '#003FA5', weight: 1.4, opacity: .45, interactive: false })));
  const nm = c => (S.find(x => x.code === c) || {}).name || c, by = Object.fromEntries(S.map(x => [x.code, x])), mxT = Math.max(...b.sections.map(x => x.trains), 1);
  M.sec = L.layerGroup(b.sections.map(x => {
    const f = x.trains / mxT, ln = L.polyline([[by[x.a].lat, by[x.a].lon], [by[x.b].lat, by[x.b].lon]], { color: f > .75 ? '#B91C1C' : f > .5 ? '#E4572E' : f > .25 ? '#B45309' : '#1A5FBF', weight: 3 + 6 * f, opacity: .85 });
    ln.bindPopup(() => h('div', null, h('b', null, `${nm(x.a)} – ${nm(x.b)}`), h('div', null, `${x.trains} scheduled trains (2016), peak ${String(x.peak_hour).padStart(2, '0')}:00 with ${x.peak_trains}`), h('div', null, x.osm && x.osm.tracks ? `OSM estimate: ${trk(x)} track(s), ${Math.round(100 * (x.osm.electrified || 0))}% electrified, ${x.osm.chord_km} km chord` : ''), h('div', { style: 'color:#667;margin-top:3px' }, 'Timetable count, not measured loading. Line capacity is unknown.')));
    M.secLines[x.a + '-' + x.b] = ln; return ln;
  }));
  M.acc = L.layerGroup(); M.delay = L.layerGroup(); M.dsec = L.layerGroup(); M.stations = L.layerGroup(); M.probe = L.layerGroup().addTo(M.map);
  M.map.on('click', async e => {
    M.probe.clearLayers(); const pin = L.circleMarker(e.latlng, { radius: 6, color: '#111', weight: 2, fillColor: '#fff', fillOpacity: 1 }).addTo(M.probe).bindPopup('Loading live weather…').openPopup();
    try {
      const q = new URLSearchParams({ latitude: e.latlng.lat.toFixed(4), longitude: e.latlng.lng.toFixed(4), timezone: 'Asia/Kolkata', current: 'temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,wind_speed_10m,visibility' });
      const c = (await getJson('https://api.open-meteo.com/v1/forecast?' + q)).current; c.fog_p = state.fogModel ? fogProb(c, state.fogModel) : null; c.cond = classify({ ...c, fog_risk: fogRisk(c.temperature_2m, c.dew_point_2m, c.relative_humidity_2m, c.wind_speed_10m) }, state.fogModel);
      pin.setPopupContent(h('div', null, h('b', null, `${e.latlng.lat.toFixed(3)}, ${e.latlng.lng.toFixed(3)}`), h('table', null, wxRows(c).map(([k, v]) => h('tr', null, h('td', null, k), h('td', null, v)))), h('div', { style: 'color:#667;margin-top:3px' }, 'Live ' + c.time.replace('T', ' ') + ' IST. Model weather, not a gauge.')));
    } catch (err) { pin.setPopupContent('Live weather unavailable: ' + err.message); }
  });
  ['lyAcc', 'lyDelay', 'lySec', 'lyRoutes', 'lyRail', 'lyRadar', 'lyLabels'].forEach(id => $(id).addEventListener('change', syncLayers));
  syncLayers();
}
async function syncLayers() {
  const on = (id, layer) => { const c = $(id).checked; if (layer && c !== M.map.hasLayer(layer)) c ? layer.addTo(M.map) : M.map.removeLayer(layer); };
  on('lyAcc', M.acc); on('lyDelay', M.dsec); on('lyDelay', M.delay); on('lySec', M.sec); on('lyRoutes', M.routes); on('lyRail', M.rail); M.stations.addTo(M.map);
  if ($('lyRadar').checked && !M.radar) { try { M.radar = await radarLayer(); } catch (e) { $('lyRadar').checked = false; $('radarNote').textContent = 'Radar unavailable: ' + e.message; } }
  if (M.radar) on('lyRadar', M.radar);
  drawStations();
}
const DCOL = m => (m >= 60 ? '#B91C1C' : m >= 35 ? '#E4572E' : m >= 15 ? '#B45309' : '#00724D');
function drawAcc() {
  if (!M.map || !state.acc) return; M.acc.clearLayers();
  state.acc.accidents.filter(a => a.lat != null).forEach(a => L.circleMarker([a.lat, a.lon], { radius: 7, weight: 2, color: '#111', fillColor: '#B91C1C', fillOpacity: .9 })
    .bindPopup(h('div', null, h('b', null, `${a.date}${a.deaths ? ', ' + a.deaths + ' killed' : ''}`), h('div', null, (a.place || a.cause).slice(0, 220)), h('div', { style: 'color:#667;margin-top:3px' }, `Position is approximate (${a.located_by}). From Wikipedia's list of notable accidents, CC BY-SA. Not a complete record.`))).addTo(M.acc));
}
function drawDelay() {
  drawAcc(); if (!M.map || !state.india) return; M.delay.clearLayers(); M.dsec.clearLayers();
  state.india.sections_ecr.slice(0, 25).forEach(x => L.polyline(x.ll, { color: x.mean_added >= 10 ? '#B91C1C' : x.mean_added >= 6 ? '#E4572E' : '#B45309', weight: 3 + Math.min(6, x.mean_added / 2), opacity: .9 })
    .bindPopup(h('div', null, h('b', null, `${x.from} – ${x.to}`), h('div', null, `Trains add ${x.mean_added} min on average here (90th percentile ${x.p90_added}); ${x.pct_lose_5}% lose over 5 min, ${x.pct_gain_5}% gain over 5 min.`), h('div', { style: 'color:#667;margin-top:3px' }, `September 2024, ${x.n} train passages, scheduled run ${x.mean_run_min} min. Delay is clipped at 0.`))).addTo(M.dsec));
  state.india.stations_ecr.forEach(s => L.circleMarker([s.lat, s.lon], { radius: 4 + Math.sqrt(s.n) / 6, weight: 1.5, color: '#fff', fillColor: DCOL(s.mean), fillOpacity: .95 })
    .bindPopup(h('div', null, h('b', null, s.name), h('div', null, `Mean delay ${s.mean} min, median ${s.median}, 90th percentile ${s.p90}; ${s.pct_over_15}% of passages over 15 min.`), h('div', { style: 'color:#667;margin-top:3px' }, `September 2024, ${s.n} train passages (long-distance trains). Real data.`), liveBox(s.code))).addTo(M.delay));
}
function drawStations() {
  if (!M.map) return; drawDelay(); M.stations.clearLayers();
  const wx = $('lyWx').checked, lab = $('lyLabels').checked;
  state.base.stations.forEach((s, i) => {
    const lv = state.live && state.live[s.code], sel = s.code === state.sel;
    const m = L.circleMarker([s.lat, s.lon], { radius: 2.5 + Math.sqrt(s.ecr_trains) * 0.45 + (sel ? 2 : 0), weight: sel ? 3 : 1, color: sel ? '#111' : '#fff', fillColor: wx && lv ? COND_HEX[lv.cond] : '#6b7a90', fillOpacity: .92 });
    m.bindPopup(() => popupFor(s)); m.on('click', () => { state.sel = s.code; if (state.tab === 'time') renderTab(); });
    m.bindTooltip(s.name.replace(/ Jn$/, ''), { direction: 'right', offset: [6, 0], className: 'stl', permanent: lab && i < 14 });
    m.addTo(M.stations);
  });
}
function drawMap() { if (!state.base) return; initMap(); drawStations(); setTimeout(() => M.map.invalidateSize(), 0); }
function legends() { $('legend').replaceChildren(...Object.keys(CONDCOL).map(c => h('div', { class: 'lg' }, h('i', { class: 'dot2', style: `background:${css(CONDCOL[c])}` }), CONDLAB[c] + ' (adhesion ×' + FACTOR[c] + ')')), h('div', { class: 'lg' }, h('i', { class: 'dot2', style: 'background:#8a94a6' }), 'no live reading')); }
function insets() {
  if (!state.base) return; const f = (v, l) => h('span', null, h('b', null, v), l), t = state.base.totals;
  const lv = state.live ? Object.values(state.live) : [];
  $('insets').replaceChildren(f(t.ecr_trains, 'ECR-zone trains (2016 timetable)'), f(state.base.stations.length, 'stations mapped'), f(lv.length ? lv.filter(x => x.cond !== 'dry').length + ' of ' + lv.length : 'n/a', 'with reduced adhesion now'));
}

/* ---------- tabs ---------- */
const hd = (t, s) => h('div', { class: 'hd' }, h('div', { class: 'ttl' }, t), s && h('div', { class: 'lyl' }, s));
const cap = t => h('p', { class: 'cap' }, t);
const th = (...c) => h('tr', null, c.map(x => h('th', null, x)));

function tabOver() {
  const b = state.base, lv = state.live ? Object.entries(state.live) : [];
  const worst = lv.filter(([, v]) => v.cond !== 'dry').sort((x, y) => FACTOR[x[1].cond] - FACTOR[y[1].cond]).slice(0, 8);
  const name = c => (b.stations.find(s => s.code === c) || {}).name || c;
  return [...findings(), askPanel(), hd('East Central Railway area', 'Public data and live weather only'),
    h('table', { class: 'dt', style: 'margin-top:8px' }, [['ECR-zone trains in the 2016 timetable', b.totals.ecr_trains], ['Stations mapped (called at by ECR-zone trains)', b.stations.length], ['Stations with live weather', lv.length],
      ['Rail condition worse than dry now', lv.length ? worst.length ? lv.filter(([, v]) => v.cond !== 'dry').length : 0 : 'n/a']].map(([k, v]) => h('tr', null, h('td', { class: 'k' }, k), h('td', { class: 'r' }, v)))),
    h('h4', null, 'Lowest adhesion now'), worst.length ? h('table', { class: 'dt' }, th('Station', 'Condition', 'Temp °C', 'RH %', 'Visibility m'), worst.map(([c, v]) => h('tr', null, h('td', { class: 'k' }, name(c)), h('td', null, CONDLAB[v.cond]), h('td', { class: 'r' }, v.temperature_2m), h('td', { class: 'r' }, v.relative_humidity_2m), h('td', { class: 'r' }, v.visibility == null ? 'n/a' : Math.round(v.visibility))))) : h('p', { class: 'plain' }, lv.length ? 'All live stations read dry or near-dry right now.' : 'Waiting for live weather.'),
    cap('Rail condition is inferred from air temperature, humidity, dew point, rain and visibility. Weather is from a global model (Open-Meteo), not a railway gauge. This is not a measurement of rail adhesion.'),
    h('p', { class: 'plain' }, 'Rolling-stock failures, depot, wheel, WSP and delay data are not loaded: they are internal records. See the Data tab for what is needed.')];
}
function tabWx() {
  const b = state.base, lv = state.live;
  if (!lv) return [hd('Live weather and adhesion'), h('p', { class: 'plain' }, state.liveErr ? 'Live weather could not be fetched: ' + state.liveErr : 'Loading…')];
  const rows = b.stations.filter(s => lv[s.code]);
  const worst = rows.map(s => lv[s.code].cond).sort((x, y) => FACTOR[x] - FACTOR[y])[0] || 'dry';
  return [hd('Live weather and adhesion', rows.length + ' stations, spread across the zone'),
    h('table', { class: 'dt', style: 'margin-top:8px' }, th('Station', 'Condition', 'Temp', 'RH %', 'Fog %', 'Vis m', 'Rain mm', 'Adhesion ×'),
      rows.map(s => { const v = lv[s.code]; return h('tr', { class: v.cond === 'dry' ? '' : 'warnrow' }, h('td', { class: 'k' }, s.name.replace(/ Jn$/, '')), h('td', null, CONDLAB[v.cond]), h('td', { class: 'r' }, v.temperature_2m), h('td', { class: 'r' }, v.relative_humidity_2m), h('td', { class: 'r' }, v.fog_p == null ? 'n/a' : Math.round(100 * v.fog_p)), h('td', { class: 'r' }, v.visibility == null ? 'n/a' : Math.round(v.visibility)), h('td', { class: 'r' }, v.precipitation), h('td', { class: 'r' }, FACTOR[v.cond])); })),
    cap('Source: Open-Meteo forecast API, current conditions (global model, 15-minute interval). Fog chance is a logistic model fitted on 2015-2022 airport visibility and weather at Patna and Gaya and tested on 2023-2025' + (state.fogModel ? ` (AUC ${state.fogModel.test.auc}, precision ${state.fogModel.test.precision}, recall ${state.fogModel.test.recall}; the old rule scored AUC ${state.fogModel.test.heuristic_auc})` : '') + '. Applying it elsewhere is an extrapolation. Adhesion factors per condition are assumptions.'),
    h('h4', null, 'Emergency stopping distance by rail condition (m)'),
    h('table', { class: 'dt' }, th('Class @ km/h', ...Object.keys(FACTOR).map(c => CONDLAB[c])), Object.entries(BRAKE).map(([k, p]) => h('tr', null, h('td', { class: 'k' }, `${k} @ ${p.v}`), ...Object.keys(FACTOR).map(c => h('td', { class: 'r' }, Math.round(stoppingM(p.v, p.emg, p.build, muAvailable(p.v, c)))))))),
    ...fogPanel(),
    cap('Braking rates and build-up times are placeholders until taken from brake-power certificates, so read the change between columns, not the absolute metres. Model: unvalidated. Worst live condition now: ' + CONDLAB[worst] + '.')];
}
const trk = x => (x.osm && x.osm.tracks ? (x.osm.tracks >= 4 ? '4+' : x.osm.tracks) : 'n/a');
function hfBlock() {
  const d = state.hf; if (!d) return [];
  const mo = d.monthly_ecr, mx = Math.max(...mo.map(x => x.mean), 1), w = 480 / mo.length;
  const f = d.forecast;
  return [hd('A longer record', `${d.configs.kaggle_2025.from} to ${d.configs.ntes_2026.to} (community data, origin unverified)`),
    cap(`${d.rows_all.toLocaleString()} arrivals across India, ${d.rows_ecr.toLocaleString()} at ${d.stations_ecr} ECR stations. Community data of unverified origin: the blue months are a converted Kaggle set, the amber months were collected from NTES by a third party. Unofficial; see the caveats.`),
    h('h4', null, 'ECR mean arrival delay by month (min)'), legend([{ c: 'var(--c1)', n: 'converted Kaggle set' }, { c: 'var(--c2)', n: 'collected from NTES by a third party' }]), figure(null, null, cBars({ label: 'ECR mean arrival delay by month', unit: ' min', yLabel: 'min', every: 2, data: mo.map(x => ({ label: x.month.slice(5) + "'" + x.month.slice(2, 4), title: x.month, value: x.mean, c: x.src === 'ntes_2026' ? 'var(--c2)' : 'var(--c1)', tip: [{ n: 'mean', v: x.mean + ' min' }, { n: 'median', v: x.median + ' min' }, { n: '90th percentile', v: x.p90 + ' min' }, { n: 'over 15 min', v: x.pct_over_15 + '%' }, { n: 'arrivals', v: x.n.toLocaleString() }] })) })),
    h('h4', null, 'Zones compared over Feb 2025 to Feb 2026'), figure(null, null, hbars({ label: 'Mean arrival delay', unit: ' min', rowH: 15, labelW: 44, data: d.zones_year.map(z => ({ label: z.zone, value: z.mean, hl: z.zone === 'ECR' ? true : false, tip: [{ n: 'mean', v: z.mean + ' min' }, { n: 'median', v: z.median + ' min' }, { n: '90th percentile', v: z.p90 + ' min' }, { n: 'over 15 min', v: z.pct_over_15 + '%' }] })) })), h('table', { class: 'dt' }, th('Zone', 'Mean', 'Median', 'P90', '>15 min'), d.zones_year.map(z => h('tr', { class: z.zone === 'ECR' ? 'selrow' : '' }, h('td', { class: 'k' }, z.zone), h('td', { class: 'r' }, z.mean), h('td', { class: 'r' }, z.median), h('td', { class: 'r' }, z.p90), h('td', { class: 'r' }, z.pct_over_15 + '%')))),
    h('h4', null, 'ECR divisions'), figure(null, null, hbars({ label: 'Mean arrival delay by division', unit: ' min', rowH: 17, labelW: 44, data: d.divisions_ecr.map(z => ({ label: z.division, value: z.mean, tip: [{ n: 'mean', v: z.mean + ' min' }, { n: '90th percentile', v: z.p90 + ' min' }, { n: 'arrivals', v: z.n.toLocaleString() }] })) })), h('table', { class: 'dt' }, th('Division', 'Mean', 'P90', '>15 min', 'Arrivals'), d.divisions_ecr.map(z => h('tr', null, h('td', { class: 'k' }, z.division), h('td', { class: 'r' }, z.mean), h('td', { class: 'r' }, z.p90), h('td', { class: 'r' }, z.pct_over_15 + '%'), h('td', { class: 'r' }, z.n.toLocaleString())))),
    cap('DNR Danapur, SPJ Samastipur, DHN Dhanbad, SEE Sonnagar, DDU Pt Deen Dayal Upadhyaya, MGS Mughalsarai (division codes from the station list).'),
    h('h4', null, 'Does the season change delay? Mean delay by arrival hour (min)'), legend([{ c: 'var(--c1)', n: 'winter (Dec–Jan)' }, { c: 'var(--c2)', n: 'monsoon (Jul–Sep)' }, { c: 'var(--c3)', n: 'summer (Apr–Jun)' }]), figure('Hover the chart: all three seasons at that hour', null, lines({ label: 'Mean delay by arrival hour and season', unit: ' min', yLabel: 'min', every: 3, x: Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')), series: Object.entries(d.hour_by_season).map(([k, v], i) => ({ name: k, c: ['var(--c1)', 'var(--c2)', 'var(--c3)'][i], values: v })) })), h('table', { class: 'dt' }, th('Hour', ...Object.keys(d.hour_by_season)), [0, 3, 6, 9, 12, 15, 18, 21].map(hr => h('tr', null, h('td', { class: 'k' }, String(hr).padStart(2, '0') + ':00'), Object.values(d.hour_by_season).map(a => h('td', { class: 'r' }, a[hr] == null ? 'n/a' : a[hr]))))),
    h('h4', null, 'Next-stop forecast on a held-out season'), h('table', { class: 'dt' }, th('Test months', 'Rows', 'Model MAE', 'Carry-forward', 'Gain'), h('tr', null, h('td', { class: 'k' }, f.test_months), h('td', { class: 'r' }, f.rows.toLocaleString()), h('td', { class: 'r' }, f.mae_lightgbm), h('td', { class: 'r' }, f.mae_carry_forward), h('td', { class: 'r' }, f.improvement_vs_carry_forward_pct + '%'))),
    cap(`Trained on ${f.train_months}, tested later, so the model never saw the winter it is scored on. ${d.caveat_rights}`),
    h('ul', { class: 'bl' }, d.caveats.map(t => h('li', null, t)))];
}
function tabDel() {
  const d = state.india; if (!d) return [hd('Real delays'), h('p', { class: 'plain' }, 'Loading… (data/real_india.json)')];
  const e = d.ecr, f = d.forecast, mx = Math.max(...d.profiles.mean_delay_by_hour, 1), days = Object.entries(d.profiles.mean_delay_by_day), dmx = Math.max(...days.map(x => x[1]), 1);
  return [hd('Real train delays, September 2024', `${d.records.toLocaleString()} station passages, ${d.trains} trains, 17 zones`),
    h('table', { class: 'dt', style: 'margin-top:8px' }, [['Passages at ECR stations', e.records.toLocaleString()], ['Mean delay (min)', e.mean], ['Median / 90th percentile (min)', `${e.median} / ${e.p90}`], ['Passages over 15 min late', e.pct_over_15 + '%']].map(([k, v]) => h('tr', null, h('td', { class: 'k' }, k), h('td', { class: 'r' }, v)))),
    h('h4', null, 'Zones compared (delay at stations of each zone)'), figure('Mean delay by zone, minutes', 'ECR highlighted. Hover or tab to a bar for the median and 90th percentile.', hbars({ label: 'Mean delay', unit: ' min', data: d.zones.map(z => ({ label: z.zone, value: z.mean, hl: z.zone === 'ECR' ? true : false, c: z.zone === 'ECR' ? 'var(--c1)' : null, tip: [{ n: 'mean', v: z.mean + ' min' }, { n: 'median', v: z.median + ' min' }, { n: '90th percentile', v: z.p90 + ' min' }, { n: 'over 15 min', v: z.pct_over_15 + '%' }] })), rowH: 15, labelW: 44 })), h('table', { class: 'dt' }, th('Zone', 'Mean', 'Median', 'P90', '>15 min', '>60 min'), d.zones.map(z => h('tr', { class: z.zone === 'ECR' ? 'selrow' : '' }, h('td', { class: 'k' }, z.zone), h('td', { class: 'r' }, z.mean), h('td', { class: 'r' }, z.median), h('td', { class: 'r' }, z.p90), h('td', { class: 'r' }, z.pct_over_15 + '%'), h('td', { class: 'r' }, z.pct_over_60 + '%')))),
    h('h4', null, 'Where trains lose time inside ECR (average minutes added between consecutive stops)'), figure('Minutes added per train, 12 worst section pairs', 'Click a row in the table below to zoom the map there.', hbars({ label: 'Minutes added', unit: ' min', data: d.sections_ecr.slice(0, 12).map(x => ({ label: `${x.from} – ${x.to}`, value: x.mean_added, tip: [{ n: 'added on average', v: x.mean_added + ' min' }, { n: '90th percentile', v: x.p90_added + ' min' }, { n: 'trains per day', v: x.per_day }, { n: 'passages', v: x.n }] })), labelW: 150, rowH: 16 })),
    (() => { const P = d.sections_ecr.filter(x => x.per_day != null), n = P.length, mx = P.reduce((a, x) => a + x.per_day, 0) / n, my = P.reduce((a, x) => a + x.mean_added, 0) / n, b = P.reduce((a, x) => a + (x.per_day - mx) * (x.mean_added - my), 0) / P.reduce((a, x) => a + (x.per_day - mx) ** 2, 0); return figure('Do busier sections lose more time?', 'Each dot is a section pair: trains per day (across) against minutes added (up). The dashed line is the fitted trend.', scatter({ label: 'Trains per day against minutes added', xLabel: 'long-distance trains per day', yLabel: 'min added', trend: { a: my - b * mx, b }, points: P.map(x => ({ x: x.per_day, y: x.mean_added, label: `${x.from} – ${x.to}`, tip: [{ n: 'trains per day', v: x.per_day }, { n: 'added', v: x.mean_added + ' min' }, { n: 'tracks (OSM est.)', v: x.osm && x.osm.tracks ? x.osm.tracks : 'n/a' }] })) })); })(),
    h('table', { class: 'dt' }, th('Between', 'Added', 'P90', 'Lose >5', 'Trains/day', 'Tracks*', 'N'), d.sections_ecr.slice(0, 15).map(x => h('tr', { onclick: () => { initMap(); M.map.fitBounds(L.latLngBounds(x.ll).pad(2)); } }, h('td', { class: 'k' }, `${x.from} – ${x.to}`), h('td', { class: 'r' }, x.mean_added), h('td', { class: 'r' }, x.p90_added), h('td', { class: 'r' }, x.pct_lose_5 + '%'), h('td', { class: 'r' }, x.per_day), h('td', { class: 'r' }, x.osm && x.osm.tracks ? (x.osm.tracks >= 4 ? '4+' : x.osm.tracks) : 'n/a'), h('td', { class: 'r' }, x.n)))),
    d.bottleneck_stats && d.bottleneck_stats.rho_trains_per_day_vs_delay_added !== undefined ? cap(`*Tracks from OpenStreetMap (estimate). Across ${d.bottleneck_stats.sections_used} ECR section pairs, time lost does not rise with the number of long-distance trains per day (rank correlation ${d.bottleneck_stats.rho_trains_per_day_vs_delay_added}, p=${d.bottleneck_stats.p2}) or per track (${d.bottleneck_stats.rho_trains_per_track_vs_delay_added}, p=${d.bottleneck_stats.p1}). Freight, local trains, failures and blocks are not in this data, so they cannot be ruled in or out as the cause.`) : null,
    h('h4', null, 'Worst ECR stations by mean delay'), h('table', { class: 'dt' }, th('Station', 'Mean', 'P90', '>15 min', 'N'), d.stations_ecr.slice(0, 12).map(x => h('tr', null, h('td', { class: 'k' }, x.name), h('td', { class: 'r' }, x.mean), h('td', { class: 'r' }, x.p90), h('td', { class: 'r' }, x.pct_over_15 + '%'), h('td', { class: 'r' }, x.n)))),
    h('h4', null, 'Mean delay by scheduled departure hour (ECR stations)'), figure(null, null, cBars({ label: 'Mean delay', unit: ' min', yLabel: 'min', every: 3, data: d.profiles.mean_delay_by_hour.map((v, i) => ({ label: String(i), title: String(i).padStart(2, '0') + ':00', value: v })) })),
    h('h4', null, 'Mean delay by day, September 2024'), figure(null, null, lines({ label: 'Mean delay by day', unit: ' min', yLabel: 'min', every: 5, x: days.map((x, i) => String(i + 1)), series: [{ name: 'mean delay', c: 'var(--c1)', values: days.map(x => x[1]) }] })),
    ...(d.weather_effect && d.weather_effect.available ? [h('h4', null, 'Does rain add delay? (excess over each station’s own mean)'), h('table', { class: 'dt' }, th('Rain in the 3 h to scheduled time', 'Passages', 'Excess delay, min', '± 95%'), d.weather_effect.bins.map(b => h('tr', null, h('td', { class: 'k' }, b.rain), h('td', { class: 'r' }, b.n.toLocaleString()), h('td', { class: 'r' }, (b.mean_excess_delay > 0 ? '+' : '') + b.mean_excess_delay), h('td', { class: 'r' }, b.ci95)))),
      figure('Excess delay by rain, with 95% range', 'Minutes above each station’s own average. A range that includes zero is not distinguishable from no effect.', ranges({ label: 'Excess delay by rain', unit: ' min', yLabel: 'min', data: d.weather_effect.bins.map(b => ({ label: b.rain.split(' ')[0], lo: b.mean_excess_delay - b.ci95, mid: b.mean_excess_delay, hi: b.mean_excess_delay + b.ci95, tip: [{ n: 'excess delay', v: (b.mean_excess_delay > 0 ? '+' : '') + b.mean_excess_delay + ' min' }, { n: '95% range', v: `${(b.mean_excess_delay - b.ci95).toFixed(1)} to ${(b.mean_excess_delay + b.ci95).toFixed(1)} min` }, { n: 'passages', v: b.n.toLocaleString() }] })) })),
      cap(`Passages within ${d.weather_effect.within_km} km of one of six weather points (ERA5 via Open-Meteo). Heavy rain adds a few minutes at most; across ${d.weather_effect.days} days the daily rain–delay correlation is ${d.weather_effect.daily_rho_rain_vs_mean_delay} (p=${d.weather_effect.daily_p}), not statistically clear. Calendar dates assume the run date is the origin date.`)] : []),
    ...(d.terrain_effect && d.terrain_effect.available ? [h('h4', null, 'Do low-lying stations lose more time? (flood-exposure proxy)'), h('table', { class: 'dt' }, th('Station elevation', 'Stations', 'Mean delay, min'), d.terrain_effect.bands.map(b => h('tr', null, h('td', { class: 'k' }, b.band), h('td', { class: 'r' }, b.stations), h('td', { class: 'r' }, b.mean_delay)))),
      figure(null, null, cBars({ label: 'Mean delay by station elevation', unit: ' min', yLabel: 'min', data: d.terrain_effect.bands.map(b => ({ label: b.band.replace(' m', ''), title: b.band, value: b.mean_delay, tip: [{ n: 'mean delay', v: b.mean_delay + ' min' }, { n: 'stations', v: b.stations }] })) })),
      cap(`Rank correlation between elevation and mean delay across ${d.terrain_effect.stations} ECR stations: ${d.terrain_effect.spearman} (p=${d.terrain_effect.p}). No clear link in one month. Elevation comes from a 90 m grid (Copernicus DEM via Open-Meteo, CC BY 4.0); no flood records are used.`)] : []),
    h('h4', null, 'Can next-stop delay be forecast? (held-out days 22 to 30 Sep)'), h('table', { class: 'dt' }, th('Test set', 'Rows', 'Model MAE', 'Carry-forward', 'Gain'), [['All zones', f.all_zones], ['ECR next stop', f.ECR_next_stop]].map(([k, v]) => h('tr', null, h('td', { class: 'k' }, k), h('td', { class: 'r' }, v.rows.toLocaleString()), h('td', { class: 'r' }, v.mae_lightgbm), h('td', { class: 'r' }, v.mae_carry_forward), h('td', { class: 'r' }, v.improvement_vs_carry_forward_pct + '%')))),
    cap(`Gradient-boosted model trained on 1-21 September, tested on later days, minutes of error. Carry-forward means predicting the same delay as the current stop. Only one month of data, so seasonal behaviour is unknown.`),
    ...hfBlock(),
    h('h4', null, 'Read with care'), h('ul', { class: 'bl' }, d.caveats.map(t => h('li', null, t))),
    cap(`Source: ${d.source.name}. Licence: ${d.source.licence} Cite: Chowdhury, Koley, Chakraborty, Ghosh, IEEE T-ITS. Released at `), h('p', { class: 'plain' }, h('a', { href: d.source.url, target: '_blank', rel: 'noopener' }, 'github.com/KoyenaChowdhury/RSTGCN'), ' · ', h('a', { href: d.source.paper, target: '_blank', rel: 'noopener' }, 'paper'))];
}
function tabTraf() {
  const b = state.base, nm = c => (b.stations.find(s => s.code === c) || {}).name || c, tot = Array(24).fill(0);
  b.sections.forEach(x => x.hourly.forEach((v, i) => { tot[i] += v; }));
  const top = b.stations.slice().sort((a, z) => z.ecr_trains - a.ecr_trains).slice(0, 14);
  return [hd('Scheduled traffic between stops', `${b.sections.length} busiest station pairs, 2016 timetable`),
    h('h4', null, 'Departures by hour (all listed pairs)'), figure(null, null, cBars({ label: 'Scheduled departures by hour', yLabel: 'trains', every: 3, data: tot.map((v, i) => ({ label: String(i), title: String(i).padStart(2, '0') + ':00', value: v })) })),
    h('h4', null, 'When the busiest stations are busy'), figure('Trains calling per hour of the day (2016 timetable)', 'Darker = more trains. Hover a cell for the count.', heat({ label: 'Trains per hour', rows: top.map(x => x.name), cols: Array.from({ length: 24 }, (_, i) => String(i)), values: top.map(x => x.hourly), colEvery: 3, rowW: 100 })),
    h('h4', null, 'Busiest pairs'), h('table', { class: 'dt' }, th('Between', 'Trains', 'Tracks*', 'Elec.', 'Trains/track', 'Peak'), b.sections.slice(0, 25).map(x => h('tr', { onclick: () => { initMap(); const l = M.secLines[x.a + '-' + x.b]; if (l) { M.map.fitBounds(l.getBounds().pad(2)); l.openPopup(); } } }, h('td', { class: 'k' }, nm(x.a) + ' – ' + nm(x.b)), h('td', { class: 'r' }, x.trains), h('td', { class: 'r' }, trk(x)), h('td', { class: 'r' }, x.osm && x.osm.electrified != null ? Math.round(100 * x.osm.electrified) + '%' : 'n/a'), h('td', { class: 'r' }, x.osm && x.osm.tracks ? Math.round(x.trains / Math.min(x.osm.tracks, 4)) : 'n/a'), h('td', { class: 'r' }, String(x.peak_hour).padStart(2, '0') + 'h ×' + x.peak_trains)))),
    cap('*Tracks and electrification are estimated from OpenStreetMap geometry along the straight chord (volunteer-mapped; yards and unmapped tracks distort it; 4+ is capped). Trains/track divides by tracks, capped at 4. Counts are distinct trains moving between consecutive timetable stops, any day, from the 2016 timetable. They are a proxy for how much the timetable asks of a section. They are not utilisation: line capacity, block sections and today\'s services are not in public data. Click a row to zoom to it.')];
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fogPanel() {
  const f = state.fog; if (!f) return [];
  const rows = Object.values(f.climatology), chk = f.heuristic_check;
  return [h('h4', null, 'Observed fog: % of hours with visibility under 1 km (airport METAR)'),
    h('table', { class: 'dt' }, th('Airport', ...MON.map(m => m[0])), rows.map(r => h('tr', null, h('td', { class: 'k' }, `${r.name} ${r.years}`), ...r.fog_pct_by_month.map(v => h('td', { class: 'r', style: v >= 5 ? 'font-weight:700;color:var(--red)' : v >= 1 ? 'color:var(--amber)' : '' }, v == null ? '' : v.toFixed(v < 10 ? 1 : 0)))))),
    cap('Real observations, Iowa Environmental Mesonet. Airports are tens of km from the lines; read this as the fog season, not station-level fog.'),
    chk.length ? [h('h4', null, 'Does the dashboard’s fog rule match what was observed?'), h('table', { class: 'dt' }, th('Airport', 'Fog hours', 'AUC', 'Rule flags', 'Precision', 'Recall'), chk.map(c => h('tr', null, h('td', { class: 'k' }, `${c.airport} vs ${c.era5_point}`), h('td', { class: 'r' }, c.fog_hours), h('td', { class: 'r' }, c.auc_fog_risk), h('td', { class: 'r' }, c.rule_flagged_pct + '%'), h('td', { class: 'r' }, c.rule_precision), h('td', { class: 'r' }, c.rule_recall)))), cap('AUC 0.5 is chance, 1.0 is perfect. Precision and recall are for the dew-or-fog rule on model weather, tested against observed fog hours (visibility under 1 km).')] : [],
  ].flat();
}
function tabTime() {
  const b = state.base, s = b.stations.find(x => x.code === state.sel) || b.stations[0], mx = Math.max(...s.hourly, 1);
  const bars = h('svg:svg', { viewBox: '0 0 480 120', class: 'bars' }, s.hourly.map((v, i) => h('svg:g', null, h('svg:rect', { x: 10 + i * 19, y: 100 - (v / mx) * 90, width: 15, height: (v / mx) * 90, fill: css('--blue') }), h('svg:text', { x: 17.5 + i * 19, y: 114, 'text-anchor': 'middle', class: 'pct' }, i % 3 === 0 ? i : ''))));
  return [hd('Scheduled stops by hour', `${s.name} (${s.code}), 2016 timetable`), h('div', { style: 'margin:8px 0' }, bars), cap('Arrivals plus departures per clock hour across all scheduled trains. Hour of day is the local scheduled time.'),
    h('table', { class: 'dt' }, th('Station', 'ECR trains', 'All trains'), b.stations.slice(0, 25).map(x => h('tr', { class: x.code === s.code ? 'selrow' : '', onclick: () => { state.sel = x.code; render(); } }, h('td', { class: 'k' }, x.name), h('td', { class: 'r' }, x.ecr_trains), h('td', { class: 'r' }, x.trains)))),
    cap('Click a row or a station on the map. Counts are distinct train numbers calling at the station on any day, from the timetable as published in about 2016; services have changed since.')];
}
function tabData() {
  const b = state.base, miss = [['En-route failure and detention log', 'rolling-stock reliability, failure rates'], ['Station-level actual vs scheduled running', 'delay forecasting, congestion'], ['Depot arrivals, pit and exam times', 'depot planner'], ['Per-coach schedule and POH history', 'periodicity risk'], ['Wheel measurements and WSP logs', 'wear, adhesion events'], ['Detector sites and alarms', 'coverage analysis']];
  return [hd('Data in use', 'Only public, real inputs are shown'),
    h('table', { class: 'dt', style: 'margin-top:8px' }, th('Input', 'Source', 'As of'),
      h('tr', null, h('td', { class: 'k' }, 'Live weather'), h('td', null, 'Open-Meteo forecast API (global model)'), h('td', null, state.liveAt ? new Date(state.liveAt).toLocaleTimeString() : 'n/a')),
      [['Year of delays (2025-26)', 'Hugging Face pjay-in/indian-railways-delays, CC BY 4.0 as declared; converted Kaggle set plus NTES-derived data, origin unverified', 'huggingface.co/datasets/pjay-in/indian-railways-delays', '2025-02 to 2026-12'], ['Station zone and division', 'GatiShakti / Indian Railways station list on Hugging Face (licence: other)', 'huggingface.co/datasets/therajasekhar/india-public-railway-stations', '2026'], ['Station elevation', 'Copernicus DEM 90 m via Open-Meteo elevation API (CC BY 4.0)', 'open-meteo.com/en/docs/elevation-api', '2026'], ['Notable accidents', 'Wikipedia list of railway accidents in India (CC BY-SA 4.0)', 'en.wikipedia.org', '2026'], ['Train delays (Sep 2024)', 'RSTGCN dataset, Chowdhury et al. (IIT Kharagpur), research release', 'github.com/KoyenaChowdhury/RSTGCN', '2024-09'], ['Track geometry and electrification', 'OpenStreetMap contributors (ODbL) via Overpass', 'openstreetmap.org', '2026-12'], ['Observed fog (visibility)', 'METAR archive, Iowa Environmental Mesonet', 'mesonet.agron.iastate.edu', '2015-2025'], ['Fog model', 'Fitted here on METAR and ERA5 (Open-Meteo)', 'open-meteo.com', '2015-2025'], ['Live trains and delays (optional)', 'NTES, Indian Railways public pages, read on request by this site\'s server (sign-in, cached 5 min); not an official system', 'enquiry.indianrail.gov.in/mntes', 'on demand']].map(([a, b2, c, d2]) => h('tr', null, h('td', { class: 'k' }, a), h('td', null, b2 + ' · ' + c), h('td', null, d2))),
      b.sources.map(s => h('tr', null, h('td', { class: 'k' }, 'Stations, trains, timetable'), h('td', null, h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.name), ' · ' + s.licence), h('td', null, b.as_of)))),
    state.acc && h('h4', null, `Notable accidents in Bihar and Jharkhand (${state.acc.n}, Wikipedia, ${state.acc.licence})`),
    state.acc && h('table', { class: 'dt' }, th('Date', 'Killed', 'What the source says'), state.acc.accidents.map(a => h('tr', null, h('td', { class: 'k' }, a.date), h('td', { class: 'r' }, a.deaths == null ? '?' : a.deaths), h('td', null, (a.cause || a.place).slice(0, 110))))),
    state.acc && cap(state.acc.scope),
    h('h4', null, 'Not loaded (internal records)'), h('table', { class: 'dt' }, th('Dataset', 'Would enable'), miss.map(([a, c]) => h('tr', null, h('td', { class: 'k' }, a), h('td', null, c)))),
    cap('These need written permission from ECR. Nothing is simulated to fill the gap; the corresponding views stay empty until real records are imported.'), h('h4', null, 'Notes'), h('ul', { class: 'bl' }, b.notes.map(n => h('li', null, n))),
    h('p', { class: 'unv' }, 'Unofficial student research prototype. Not an Indian Railways, ECR or CRIS system.')];
}
function tabImp() {
  const im = state.imp;
  if (im === undefined) return [hd('Imported records'), h('p', { class: 'plain' }, 'Checking…')];
  if (!im.failures && !im.depot && !im.wheels) return [hd('Imported records', 'None loaded'), h('p', { class: 'plain' }, 'No internal records have been imported on this site. Internal data is only shown on your own PC after you run one of:'), h('pre', { class: 'plain' }, 'run_ecr.bat import-failures FILE.csv\nrun_ecr.bat import-depot FILE.csv\nrun_ecr.bat import-wheels FILE.csv'), cap('Summaries stay in git-ignored local files and are never deployed. Templates: run_ecr.bat import-template (writes docs/templates/).')];
  return [im.failures && impFailures(im.failures), im.depot && impDepot(im.depot), im.wheels && impWheels(im.wheels), h('p', { class: 'unv' }, 'Internal data. Do not deploy these files or share a screenshot without permission.')].flat().filter(Boolean);
}
function impDepot(d) {
  const r = d.replay;
  return [hd('Imported depot visits', `${d.period.from} to ${d.period.to} · ${d.cleaning.accepted} of ${d.cleaning.rows_read} rows accepted`),
    h('h4', null, 'Durations by depot and schedule (minutes)'), h('table', { class: 'dt' }, th('Depot', 'Sched', 'N', 'Exam P50', 'Exam P90', 'Wait P50', 'Wait P90', 'Post P50'), d.by_schedule.map(x => h('tr', null, h('td', { class: 'k' }, x.depot), h('td', null, x.schedule), h('td', { class: 'r' }, x.n), h('td', { class: 'r' }, x.exam_p50), h('td', { class: 'r' }, x.exam_p90), h('td', { class: 'r' }, x.wait_p50), h('td', { class: 'r' }, x.wait_p90), h('td', { class: 'r' }, x.post_p50 ?? 'n/a')))),
    cap('Wait is arrival to exam start; post is exam end to departure.'),
    h('h4', null, 'Throughput'), h('table', { class: 'dt' }, th('Depot', 'Visits', 'Per day', 'Exam hours/day'), d.by_depot.map(x => h('tr', null, h('td', { class: 'k' }, x.depot), h('td', { class: 'r' }, x.visits), h('td', { class: 'r' }, x.per_day), h('td', { class: 'r' }, x.busy_hours_per_day)))),
    h('h4', null, 'Planner replay on your days'), ...(r && r.status === 'ok' ? [h('table', { class: 'dt' }, [['Days replayed', r.days], ['Lateness, what happened (min/day)', r.mean_actual_min], ['Lateness, FIFO', r.mean_fifo_min], ['Lateness, planner', r.mean_planner_min], ['Planner better / tied / worse', `${r.days_planner_better_than_actual} / ${r.days_tied} / ${r.days_worse}`]].map(([k, v]) => h('tr', null, h('td', { class: 'k' }, k), h('td', { class: 'r' }, v)))), cap(r.caveats.join(' '))] : [h('p', { class: 'plain' }, 'Replay skipped: ' + (r ? r.reason : 'not run'))]),
  ];
}
function impWheels(d) {
  return [hd('Imported wheel measurements', `${d.wheelsets} wheelsets · ${d.cleaning.accepted} of ${d.cleaning.rows_read} rows accepted`),
    h('table', { class: 'dt', style: 'margin-top:8px' }, th('Parameter', 'Fitted', 'Rate P10', 'P50', 'P90 (mm/1000 km)'), d.fits.map(f => h('tr', null, h('td', { class: 'k' }, f.parameter.replace(/_/g, ' ')), h('td', { class: 'r' }, f.wheelsets_fitted), h('td', { class: 'r' }, f.rate_mm_per_1000km_p10 ?? 'n/a'), h('td', { class: 'r' }, f.rate_mm_per_1000km_p50 ?? 'n/a'), h('td', { class: 'r' }, f.rate_mm_per_1000km_p90 ?? 'n/a')))),
    ...d.fits.filter(f => f.limit_note).map(f => cap(f.limit_note)),
    ...d.fits.filter(f => f.lowest_rul).map(f => [h('h4', null, 'Lowest remaining life: ' + f.parameter.replace(/_/g, ' ')), h('table', { class: 'dt' }, th('Wheelset', 'Class', 'Now', 'RUL P10 km', 'P50', 'P90'), f.lowest_rul.map(x => h('tr', null, h('td', { class: 'k' }, x.wheelset), h('td', null, x.class), h('td', { class: 'r' }, x.current), h('td', { class: 'r' }, x.rul_km_p10 ?? '∞'), h('td', { class: 'r' }, x.rul_km_p50 ?? '∞'), h('td', { class: 'r' }, x.rul_km_p90 ?? '∞'))))]).flat(),
    cap(d.notes.join(' '))];
}
function impFailures(d) {
  const mx = Math.max(...d.by_dept.map(x => x.stop_min), 1), hm = Math.max(...d.by_hour, 1);
  const bars = h('svg:svg', { viewBox: '0 0 480 100', class: 'bars' }, d.by_hour.map((v, i) => h('svg:g', null, h('svg:rect', { x: 10 + i * 19, y: 80 - (v / hm) * 70, width: 15, height: (v / hm) * 70, fill: css('--blue') }), h('svg:text', { x: 17.5 + i * 19, y: 94, 'text-anchor': 'middle', class: 'pct' }, i % 3 === 0 ? i : ''))));
  return [hd('Imported failure records', `${d.period.from} to ${d.period.to} · provenance: ${d.provenance} · local only`),
    h('table', { class: 'dt', style: 'margin-top:8px' }, [['Rows read', d.cleaning.rows_read], ['Accepted', d.cleaning.accepted], ['Rejected (time / minutes / duplicate)', `${d.cleaning.rejected_bad_time} / ${d.cleaning.rejected_bad_minutes} / ${d.cleaning.rejected_duplicates}`], ['Cause not mapped', d.unmapped_events], ['Stop minutes (total)', d.totals.stop_min]].map(([k, v]) => h('tr', null, h('td', { class: 'k' }, k), h('td', { class: 'r' }, v)))),
    h('h4', null, 'By department'), h('table', { class: 'dt' }, th('Department', 'Events', 'Stop min', 'Share', 'Median', 'P90'), d.by_dept.map(x => h('tr', null, h('td', { class: 'k' }, x.dept), h('td', { class: 'r' }, x.events), h('td', { class: 'r' }, x.stop_min), h('td', { class: 'r' }, Math.round(100 * x.share) + '%'), h('td', { class: 'r' }, x.median), h('td', { class: 'r' }, x.p90)))),
    h('h4', null, 'By cause'), h('table', { class: 'dt' }, th('Cause', 'Events', 'Median', 'Mean', 'P90', 'ln σ'), d.by_cause.slice(0, 15).map(x => h('tr', null, h('td', { class: 'k' }, x.cause.replace(/_/g, ' ').toLowerCase()), h('td', { class: 'r' }, x.events), h('td', { class: 'r' }, x.median), h('td', { class: 'r' }, x.mean), h('td', { class: 'r' }, x.p90), h('td', { class: 'r' }, x.ln_sigma ?? 'n/a')))),
    cap('ln σ is the lognormal spread (shown from 30 events). The foreign-data prior for comparison is in config/duration_priors.yaml.'),
    h('h4', null, 'By hour of day'), h('div', null, bars),
    h('h4', null, 'Worst sections (stop minutes)'), h('table', { class: 'dt' }, th('Section', 'Events', 'Stop min'), d.top_sections.map(x => h('tr', null, h('td', { class: 'k' }, x.section), h('td', { class: 'r' }, x.events), h('td', { class: 'r' }, x.stop_min)))),
    ...(d.repeat_rakes_hashed.length ? [h('h4', null, 'Rakes with repeat failures (hashed IDs)'), h('table', { class: 'dt' }, d.repeat_rakes_hashed.map(x => h('tr', null, h('td', { class: 'k' }, x.rake), h('td', { class: 'r' }, x.events))))] : []),
  ];
}
function congBlock() {
  const c = state.cong; if (!c) return [];
  const iv = c.imported_vs_generated, de = c.density_effect.density_and_incoming_delay, d6 = c.density_effect_2026.density_and_incoming_delay, f = c.forecast, ra = c.recovery;
  const ho = (o, k) => o.held_out[k];
  return [hd('What the year of data says', 'Observed, community data of unverified origin'),
    h('h4', null, 'Is ECR delay brought in, or made inside ECR?'), figure('Average delay along a train’s way through ECR', 'Blue is the level; orange is what ECR adds. Hover for detail.', waterfall({ label: 'Delay entering ECR, added inside, leaving', unit: ' min', steps: [{ label: 'at first ECR station', value: iv.mean_delay_at_first_ecr_station, total: true }, { label: 'added inside ECR', value: iv.mean_net_change_inside_ecr_per_run }, { label: 'at last ECR station', value: iv.mean_delay_at_last_ecr_station, total: true }] })),
    h('table', { class: 'dt' }, [['Runs that touch ECR (Feb 2025 – Feb 2026)', iv.runs_touching_ecr.toLocaleString()], ['Mean delay at the first ECR station (min)', iv.mean_delay_at_first_ecr_station], ['Mean delay at the last ECR station (min)', iv.mean_delay_at_last_ecr_station], ['Net change inside ECR per run (min)', '+' + iv.mean_net_change_inside_ecr_per_run], ['Runs losing over 10 min inside ECR', iv.pct_runs_losing_over_10_inside_ecr + '%'], ['Runs gaining over 10 min inside ECR', iv.pct_runs_gaining_over_10_inside_ecr + '%']].map(([k, v]) => h('tr', null, h('td', { class: 'k' }, k), h('td', { class: 'r' }, v)))),
    cap(`Trains typically arrive already late (${iv.mean_delay_at_first_ecr_station} min) and add about ${iv.mean_net_change_inside_ecr_per_run} more inside ECR, so roughly three quarters of the delay at the end of ECR is brought in and one quarter is added here. Stops missing from the station list are not placed in a zone, so treat the split as approximate.`),
    iv.inbound_from_zone.filter(z => z.zone !== '?').length ? h('table', { class: 'dt' }, th('Last zone before ECR', 'Entries', 'Delay before (min)', 'On entering'), iv.inbound_from_zone.filter(z => z.zone !== '?').map(z => h('tr', null, h('td', { class: 'k' }, z.zone), h('td', { class: 'r' }, z.n.toLocaleString()), h('td', { class: 'r' }, z.delay_before_entering), h('td', { class: 'r' }, z.delay_on_entering)))) : null,
    h('h4', null, 'Does a denser timetable at a station add delay?'),
    h('table', { class: 'dt' }, th('Period', 'Min added per extra train within 10 min', '95% interval'), [['Feb 2025 – Feb 2026', de], ['Oct – Dec 2026', d6]].map(([k, v]) => h('tr', null, h('td', { class: 'k' }, k), h('td', { class: 'r' }, '+' + v.min_per_extra_train), h('td', { class: 'r' }, `${v.ci95[0]} to ${v.ci95[1]}`)))),
    cap(`Controls: station, hour of day, month and the delay the train already had. Yes, but small: an extra train in the same ten minutes goes with about ${de.min_per_extra_train} more minutes lost. Typical stations see 0.1 other trains in that window in this data, so this is a floor, not the full congestion cost: freight, local trains and the clean-run filter are not counted.`),
    c.stations.length ? h('table', { class: 'dt' }, th('Station', 'Arrivals', 'Slope (min/train)', '± se', 'Mean gain'), c.stations.map(x => h('tr', null, h('td', { class: 'k' }, x.name), h('td', { class: 'r' }, x.n.toLocaleString()), h('td', { class: 'r' }, x.slope), h('td', { class: 'r' }, x.se), h('td', { class: 'r' }, x.mean_gain)))) : null,
    cap('Only stations with enough traffic (average of at least 0.5 other trains in the window) are shown; the rest have too little variation to estimate a slope. Patna Jn is the one clear case.'),
    h('h4', null, 'Would extra running-time allowance help? (held-out replay)'), figure('Average delay after adding running-time allowance', 'Replay on months the choice never saw. The dashed line is today’s average; the bars barely move.', cBars({ label: 'Mean delay after allowance', unit: ' min', yLabel: 'min', ref: { value: ho(ra.options[0], 'same_source_Nov2025_Feb2026').mean_delay_before, label: 'today' }, data: ra.options.map(o => ({ label: o.total_allowance_minutes + 'm', title: o.total_allowance_minutes + ' extra minutes over ' + o.sections + ' sections', value: ho(o, 'same_source_Nov2025_Feb2026').mean_delay_after, tip: [{ n: 'mean delay after', v: ho(o, 'same_source_Nov2025_Feb2026').mean_delay_after + ' min' }, { n: 'saved (Nov 2025 – Feb 2026)', v: ho(o, 'same_source_Nov2025_Feb2026').delay_minutes_saved_per_arrival + ' min' }, { n: 'saved (Oct – Dec 2026)', v: ho(o, 'later_source_Oct_Dec_2026').delay_minutes_saved_per_arrival + ' min' }, { n: 'scheduled time added', v: ho(o, 'same_source_Nov2025_Feb2026').scheduled_minutes_added_per_arrival + ' min' }] })) })),
    h('table', { class: 'dt' }, th('Extra time', 'Sections', 'Mean delay', 'Saved', 'Sched. added'), ra.options.map(o => { const a = ho(o, 'same_source_Nov2025_Feb2026'); return h('tr', null, h('td', { class: 'k' }, o.total_allowance_minutes + ' min total'), h('td', { class: 'r' }, o.sections), h('td', { class: 'r' }, `${a.mean_delay_before} → ${a.mean_delay_after}`), h('td', { class: 'r' }, a.delay_minutes_saved_per_arrival), h('td', { class: 'r' }, a.scheduled_minutes_added_per_arrival)); })),
    cap(`Allowances chosen on data before Nov 2025 and replayed on Nov 2025 – Feb 2026 (and again on Oct – Dec 2026, with the same direction of result). Even 100 extra minutes spread over ${ra.options[3].sections} sections trims under a minute from a ${ra.options[3].held_out.same_source_Nov2025_Feb2026.mean_delay_before}-minute average delay. Padding the timetable cannot fix delay of this size, and it only moves the goalposts: it adds no capacity.`),
    ...(c.risk_table ? [h('h4', null, 'What happens to a late train by its next stop'), figure('Change in delay by the next ECR stop, by how late the train is now', 'Bar = 10th to 90th percentile, tick = median. Most trains hold their delay; the spread widens as they get later.', ranges({ label: 'Change in delay by next stop', unit: ' min', yLabel: 'min', data: c.risk_table.by_current_delay.map(r => ({ label: r.delay_now, lo: r.next_stop_change_p10, mid: r.median, hi: r.p90, tip: [{ n: 'median change', v: r.median + ' min' }, { n: '10th to 90th', v: `${r.next_stop_change_p10} to +${r.p90} min` }, { n: 'lose 15+ more', v: r.pct_lose_15 + '%' }, { n: 'trains', v: r.n.toLocaleString() }] })) }))] : []),
    h('h4', null, 'Forecast with an uncertainty band'),
    h('table', { class: 'dt' }, [['Model error (min), median forecast', f.mae_median], ['Same-delay-as-now error (min)', f.mae_carry_forward], ['Improvement', f.improvement_vs_carry_forward_pct + '%'], ['Where trains were over 30 min late: model vs carry-forward', `${f.late_trains_over_30.mae_median} vs ${f.late_trains_over_30.mae_carry_forward}`], ['Actual delay inside the 10–90% band (target 80%)', f.band_10_90_coverage_pct + '%'], ['Below the band / above the band (target 10% each)', `${f.below_p10_pct}% / ${f.above_p90_pct}%`]].map(([k, v]) => h('tr', null, h('td', { class: 'k' }, k), h('td', { class: 'r' }, v)))),
    cap('Tested on Nov 2025 – Feb 2026, never seen in training. The band is slightly too narrow (77% inside rather than 80%) and misses more often on the late side, so use it as a guide, not a guarantee.'),
    h('ul', { class: 'bl' }, c.caveats.map(t => h('li', null, t)))];
}
/* ---------- sign-in (same accounts as the depot portal) ---------- */
function openAuth() { const d = $('authDlg'); if (d && !d.open) { $('authErr').textContent = ''; d.showModal(); } }
function authChip() {
  const b = $('authBtn'); if (!b) return;
  if (!auth.available) { b.textContent = 'Sign-in off'; b.disabled = true; b.title = 'Supabase is not configured on this site'; return; }
  if (!auth.session) { b.textContent = 'Sign in'; b.title = 'Use your depot portal account'; return; }
  const p = auth.profile; b.textContent = `${(p && p.full_name) || auth.session.user.email} · ${p && p.approved ? p.role : 'pending approval'} · Sign out`; b.title = 'Sign out';
}
$('authBtn').addEventListener('click', () => { if (auth.session) signOut(); else openAuth(); });
$('authForm').addEventListener('submit', async e => { e.preventDefault(); $('authErr').textContent = ''; try { await signIn($('authEmail').value.trim(), $('authPw').value); $('authPw').value = ''; $('authDlg').close(); } catch (err) { $('authErr').textContent = err.message || 'Sign-in failed'; } });
$('authCancel').addEventListener('click', () => $('authDlg').close());
onAuth(() => { authChip(); renderTab(); });
/* ---------- live traffic board: read from NTES by this site's server, login required, cached ---------- */
const mm = t => { if (t == null) return null; const m = /(\d{1,2}):(\d{2})/.exec(String(t)); return m ? (+m[1]) * 60 + (+m[2]) : null; };
const dd = (a, b) => { if (a == null || b == null) return null; let d = b - a; if (d < -720) d += 1440; if (d > 720) d -= 1440; return d; };
function riskFor(delay) {
  const r = state.cong && state.cong.risk_table; if (!r || delay == null) return null;
  const k = delay < 0 ? 'early or on time' : delay < 15 ? '0-15' : delay < 30 ? '15-30' : delay < 60 ? '30-60' : delay < 120 ? '60-120' : 'over 120';
  return r.by_current_delay.find(x => x.delay_now === k) || null;
}
function flagsFor(t) {
  const f = [], rk = riskFor(t.delay_min);
  if (t.delay_min != null && t.delay_min >= 60) f.push('over 60 min late'); else if (t.delay_min != null && t.delay_min >= 15) f.push('late');
  if (t.held_min != null && t.held_min >= 5) f.push(`held ${t.held_min} min longer than scheduled`);
  if (rk && rk.pct_lose_5 >= 20) f.push(`about 1 in ${Math.round(100 / rk.pct_lose_5)} trains this late lose 5+ more min by the next stop`);
  return f;
}
async function fetchBoard(code) {
  const r = await fetch('../api/ecr/ntes?kind=station&hours=4&station=' + encodeURIComponent(code), { headers: authHeaders() }), j = await r.json();
  if (!r.ok) throw new Error(j.message || j.error || r.status);
  /* one row per train: use the arrival delay, else the departure delay; held = departure delay minus arrival delay */
  const rows = j.trains.map(t => { const a = t.arr && t.arr.delay_min != null ? t.arr : null, d = t.dep && t.dep.delay_min != null ? t.dep : null, x = a || d;
    return { number: t.number, name: t.name, type: t.type, platform: t.platform, delay_min: x ? x.delay_min : null, held_min: a && d ? d.delay_min - a.delay_min : null, expected: x ? x.expected : null, scheduled: x ? x.scheduled : null, from: t.from, to: t.to }; });
  state.boards[code] = { at: Date.now(), j: { trains: rows, cached: j.cached, fetched_at: j.fetched_at } };
}
const WATCH = ['PNBE', 'DNR', 'RJPB', 'MFP', 'GAYA', 'DHN', 'DDU', 'SPJ', 'ARA', 'BGP'];
const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ntesDate = d => `${String(d.getDate()).padStart(2, '0')}-${MONS[d.getMonth()]}-${d.getFullYear()}`;
/* Link-out to the OFFICIAL NTES spot-train map. Nothing is fetched by this site: the link opens in the reader's own browser. */
export function ntesUrl(train, station, date) {
  return 'https://enquiry.indianrail.gov.in/mntes/TrnMap?' + new URLSearchParams({ opt: 'map', subOpt: 'spot', trainNo: train, jStation: station, jDate: date, arrDepFlag: 'D', from: 'N' }).toString();
}
function ntesPanel() {
  const tn = h('input', { type: 'text', inputmode: 'numeric', maxlength: 5, placeholder: 'train no. e.g. 13242', class: 'sel', style: 'width:150px;display:inline-block', 'aria-label': 'Train number' });
  const st = h('input', { type: 'text', maxlength: 5, placeholder: 'start stn e.g. RJPB', class: 'sel', style: 'width:130px;display:inline-block', 'aria-label': 'Journey start station code' });
  const dt = h('input', { type: 'date', class: 'sel', style: 'width:150px;display:inline-block', 'aria-label': 'Journey date', value: new Date(Date.now() + 19800000).toISOString().slice(0, 10) });
  const msg = h('span', { class: 'cap' }, '');
  const go = h('button', { class: 'lnk', style: 'font-weight:700', onclick: () => {
    const n = tn.value.trim(), c = st.value.trim().toUpperCase(), d = dt.value ? new Date(dt.value + 'T00:00:00') : null;
    if (!/^\d{5}$/.test(n) || !/^[A-Z]{2,5}$/.test(c) || !d) { msg.textContent = 'Enter a 5-digit train number, the station code where that run started, and a date.'; return; }
    msg.textContent = '';
    /* NTES answers a plain GET with "HTTP method GET is not supported", so submit the same form NTES's own page uses (POST) from the reader's browser. */
    const f = document.createElement('form'); f.method = 'POST'; f.action = ntesUrl(n, c, ntesDate(d)); f.target = '_blank';
    for (const [k, v] of Object.entries({ opt: 'map', subOpt: 'spot', trainNo: n, jStation: c, jDate: ntesDate(d), arrDepFlag: 'D', from: 'N' })) { const i = document.createElement('input'); i.type = 'hidden'; i.name = k; i.value = v; f.append(i); }
    document.body.append(f); f.submit(); f.remove();
  } }, 'Open on NTES');
  return h('div', { style: 'margin:8px 0;padding:8px;border:1px solid var(--line);border-radius:4px' }, h('div', { class: 'fig-t' }, 'Official NTES: where is this train now?'), h('div', { class: 'cap', style: 'margin:2px 0 6px' }, 'Opens the Indian Railways NTES spot-train map in a new tab. This site does not read NTES; you see it in your own browser, so live position and delay are exactly what Indian Railways shows.'), tn, ' ', st, ' ', dt, ' ', go, h('div', null, msg));
}
/* Reads one train run from NTES through this site's server (opt-in on the server, sign-in required, cached 5 min). */
function ntesReader() {
  const tn = h('input', { type: 'text', inputmode: 'numeric', maxlength: 5, placeholder: 'train no.', class: 'sel', style: 'width:110px;display:inline-block', 'aria-label': 'Train number' });
  const st = h('input', { type: 'text', maxlength: 5, placeholder: 'start stn', class: 'sel', style: 'width:100px;display:inline-block', 'aria-label': 'Start station code (for live position)' });
  const dt = h('input', { type: 'date', class: 'sel', style: 'width:150px;display:inline-block', 'aria-label': 'Journey date', value: new Date(Date.now() + 19800000).toISOString().slice(0, 10) });
  const out = h('div'), msg = h('span', { class: 'cap' }, '');
  const cell = x => (x ? (x.delay_min == null ? x.expected || '' : x.delay_min) : '');
  const run = async kind => {
    msg.textContent = 'Reading NTES…'; out.replaceChildren();
    try {
      const r = await fetch(`../api/ecr/ntes?kind=${kind}&train=${encodeURIComponent(tn.value.trim())}&start=${encodeURIComponent(st.value.trim())}&date=${dt.value}`, { headers: authHeaders() }), j = await r.json();
      if (!r.ok) { msg.textContent = j.message || j.error; return; }
      msg.textContent = j.cached ? `From cache (${j.age_s} s old).` : 'Fresh from NTES.';
      const src = cap('Source: NTES, Indian Railways (public page), read on request and cached for 5 minutes. Not an official system; not for operational use.');
      if (kind === 'avg') {
        out.replaceChildren(h('p', { class: 'plain' }, `${j.train.number} ${j.train.name}${j.train.days ? ', runs ' + j.train.days : ''}: usual delay at each stop.`),
          figure(null, null, lines({ label: 'Average delay by stop', unit: ' min', yLabel: 'min late', every: 3, x: j.stops.map(x => x.code), series: [{ name: 'arrival', c: 'var(--c1)', values: j.stops.map(x => x.avg_arr_delay_min == null ? x.avg_dep_delay_min : x.avg_arr_delay_min) }, { name: 'departure', c: 'var(--c2)', values: j.stops.map(x => x.avg_dep_delay_min == null ? x.avg_arr_delay_min : x.avg_dep_delay_min) }] })),
          h('table', { class: 'dt' }, th('Station', 'Code', 'Avg late on arrival (min)', 'Avg late on departure (min)'), j.stops.map(x => h('tr', null, h('td', { class: 'k' }, x.name), h('td', null, x.code), h('td', { class: 'r' }, x.avg_arr_delay_min == null ? '' : x.avg_arr_delay_min), h('td', { class: 'r' }, x.avg_dep_delay_min == null ? '' : x.avg_dep_delay_min)))), src);
        return;
      }
      const stops = kind === 'route' ? j.stops.map(x => ({ name: x.name, code: x.code, km: x.km, pf: x.platform, arr: x.arr, dep: x.dep, passed: x.arr ? x.arr.actual : x.dep && x.dep.actual })) : j.stops.map(x => ({ name: x.name, code: x.code, arr: x.arr, dep: x.dep, passed: x.passed })),
        seen = stops.filter(x => x.passed && x.arr && x.arr.delay_min != null), last = seen[seen.length - 1], held = stops.filter(x => x.arr && x.dep && x.arr.delay_min != null && x.dep.delay_min != null && x.dep.delay_min - x.arr.delay_min >= 5);
      const where = kind === 'route' ? j.current : j.current ? j.current.text : null;
      out.replaceChildren(h('p', { class: 'plain' }, `${j.train.number} ${j.train.name}: ${where || 'position not reported'}${last ? ` Last reported delay ${last.arr.delay_min} min at ${last.name}.` : ''}`),
        seen.length > 1 ? figure(null, null, lines({ label: 'Delay along the route so far', unit: ' min', yLabel: 'min late', every: 3, x: seen.map(x => x.code), series: [{ name: 'delay', c: 'var(--c1)', values: seen.map(x => x.arr.delay_min) }] })) : null,
        held.length ? h('p', { class: 'warnrow', style: 'padding:6px 8px;font-size:12px' }, 'Held 5+ min longer than the stop time: ' + held.map(x => `${x.name} (+${x.dep.delay_min - x.arr.delay_min})`).join(', ')) : null,
        h('table', { class: 'dt' }, th('Station', ...(kind === 'route' ? ['km', 'Pf'] : []), 'Arrives', 'Late', 'Departs', 'Late'), stops.map(x => h('tr', null, h('td', { class: 'k' }, x.name), ...(kind === 'route' ? [h('td', { class: 'r' }, x.km), h('td', { class: 'r' }, x.pf)] : []), h('td', null, x.arr ? (x.arr.expected || x.arr.time || '') : ''), h('td', { class: 'r' }, x.arr && x.arr.delay_min != null ? x.arr.delay_min : ''), h('td', null, x.dep ? (x.dep.expected || x.dep.time || '') : ''), h('td', { class: 'r' }, x.dep && x.dep.delay_min != null ? x.dep.delay_min : '')))), src);
    } catch (e) { msg.textContent = 'Could not reach the NTES reader on this server.'; }
  };
  const b = (t, k, bold) => h('button', { class: 'lnk', style: bold ? 'font-weight:700' : '', onclick: () => run(k) }, t);
  return h('div', { style: 'margin:8px 0;padding:8px;border:1px solid var(--line);border-radius:4px' }, h('div', { class: 'fig-t' }, 'Train look-up (NTES, read by this site)'), h('div', { class: 'cap', style: 'margin:2px 0 6px' }, 'Live position needs the station the run started from. Full route and usual delays need only the train number (and date for the route).'),
    h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center' }, tn, st, dt, b('Live position', 'spot', true), b('Full route', 'route'), b('Usual delays', 'avg'), msg), out);
}
/* AI assistant: sends the question plus the figures already on this page to the server, which asks the AI service. Sign-in required; off until the server has a key. */
function askContext() {
  const c = state.cong || {}, parts = [];
  parts.push('FINDINGS (Feb 2025 - Feb 2026, community data of unverified origin): trains reach ECR about 35 min late and add about 12 min inside it, so about three quarters of the delay at the end of ECR is brought in. Density effect about 0.4 min per extra train within 10 min. Padding 100 allowance minutes over 89 sections saves under 1 min of 63. Forecast beats carry-forward by 28 percent. Patna Jn is the one clear congestion station. Foreign practice: Netherlands buffers by analysis, Switzerland fixes capacity nodes, Japan central real-time control.');
  for (const k of ['density_effect', 'imported_vs_generated', 'recovery', 'forecast', 'risk_table']) if (c[k]) parts.push(k.toUpperCase() + ': ' + JSON.stringify(c[k]).slice(0, 1800));
  const live = Object.entries(state.boards || {}).flatMap(([st, bd]) => (bd.j.trains || []).filter(t => t.delay_min != null && t.delay_min >= 15).map(t => `${st} ${t.number} ${t.name} late ${t.delay_min} min`)).slice(0, 40);
  if (live.length) parts.push('LIVE ROWS ON SCREEN (NTES): ' + live.join('; '));
  return parts.join('\n').slice(0, 13500);
}
function askPanel() {
  const q = h('input', { type: 'text', maxlength: 600, class: 'sel', style: 'width:100%;max-width:560px', placeholder: 'Ask about the delays, congestion or what other countries do', 'aria-label': 'Question for the AI assistant' });
  const out = h('div', { class: 'plain' }), msg = h('span', { class: 'cap' }, '');
  const go = async () => {
    if (!q.value.trim()) return;
    if (!canUseLive()) { msg.textContent = 'Sign in with your depot account to use the assistant.'; return; }
    msg.textContent = 'Thinking…'; out.replaceChildren();
    try {
      const r = await fetch('../api/ecr/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify({ question: q.value.trim(), context: askContext() }) }), j = await r.json();
      if (!r.ok) { msg.textContent = j.message || j.error; return; }
      msg.textContent = ''; out.replaceChildren(...j.answer.split(/\n+/).map(t => h('p', { class: 'plain' }, t)), cap(j.note));
    } catch (e) { msg.textContent = 'Could not reach the assistant on this server.'; }
  };
  q.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  return h('div', { style: 'margin:8px 0;padding:8px;border:1px solid var(--line);border-radius:4px' }, h('div', { class: 'fig-t' }, 'Ask the AI assistant'), h('div', { class: 'cap', style: 'margin:2px 0 6px' }, 'Answers only from the figures on this page. Sign-in required. AI can be wrong; unofficial, not for operational use.'), h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center' }, q, h('button', { class: 'lnk', style: 'font-weight:700', onclick: go }, 'Ask'), msg), out);
}
function tabLive() {
  const b = state.base, nm = c => (b.stations.find(s => s.code === c) || {}).name || c, watch = WATCH.filter(c => b.stations.some(s => s.code === c));
  const head = [askPanel(), ntesPanel(), ...(canUseLive() ? [ntesReader()] : []), hd('Live traffic and delay watch', 'NTES, read by this site · sign-in required · cached 5 min'), cap('Shows trains due at key ECR stations in the next four hours with their reported delay, flags trains that are late or held longer than scheduled, and says what usually happens next to a train this late. The data comes from the public NTES site (Indian Railways), read by the server of this site only when you ask, and cached for five minutes.')];
  if (!auth.available) return [...head, h('p', { class: 'plain' }, 'Sign-in is not configured on this site, so the live feed is off.')];
  if (!canUseLive()) return [...head, h('p', { class: 'plain' }, auth.session ? 'Your account is waiting for admin approval in the depot portal.' : 'Sign in with your depot portal account to use live data. New accounts are requested and approved in the depot portal.'), h('div', null, h('button', { class: 'lnk', onclick: openAuth }, 'Sign in'), ' ', h('a', { href: '../depot/index.html' }, 'Request an account (depot portal)'))];
  const rows = Object.entries(state.boards).flatMap(([c, bd]) => (bd.j.trains || []).filter(t => t.delay_min != null).map(t => ({ ...t, st: c, flags: flagsFor(t) })));
  const late15 = rows.filter(t => t.delay_min >= 15).length, late60 = rows.filter(t => t.delay_min >= 60).length, held = rows.filter(t => t.flags.some(x => x.startsWith('held'))).length;
  const msg = h('p', { class: 'cap', id: 'liveMsg' }, '');
  if (state.liveCfg === undefined) { state.liveCfg = null; getJson('../api/ecr/ntes?status=1', 6000).then(c => { state.liveCfg = c; renderTab(); }, () => { state.liveCfg = { error: true }; renderTab(); }); }
  const cfg = state.liveCfg, cfgMsg = !cfg ? null : cfg.error ? 'Cannot reach the live API on this server (is the site deployed with the latest version?).' : !cfg.ntes_enabled ? 'The NTES reader is off on this server. Set ECR_NTES_ENABLED=true in Vercel (Settings, Environment Variables) and redeploy; see docs/SETUP.md.' : !cfg.sign_in_configured ? 'The server has no SUPABASE_URL / SUPABASE_ANON_KEY, so it cannot check your sign-in. Add them in Vercel and redeploy.' : null;
  const run = async codes => { msg.textContent = `Fetching ${codes.length} board(s)…`; let err = ''; for (const c of codes) { try { await fetchBoard(c); } catch (e) { err = `${nm(c)}: ${e.message}`; if (/budget|login|approved/.test(err)) break; } } renderTab(); const m = $('liveMsg'); if (m && err) m.textContent = err; };
  const worst = rows.slice().sort((a, z) => z.delay_min - a.delay_min).slice(0, 25);
  return [...head,
    cfgMsg ? h('p', { class: 'warnrow', style: 'padding:6px 8px;font-size:12px' }, cfgMsg) : null,
    h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin:8px 0' }, watch.map(c => h('button', { class: 'lnk', onclick: () => run([c]) }, nm(c).replace(/ Jn.*| Junction.*/, ''))), h('button', { class: 'lnk', style: 'font-weight:700', onclick: () => run(watch) }, `Refresh all (${watch.length} stations)`)), msg,
    Object.keys(state.boards).length ? h('table', { class: 'dt' }, [['Stations fetched', Object.keys(state.boards).length], ['Trains with a live delay', rows.length], ['Late 15+ min', late15], ['Late 60+ min', late60], ['Held longer than scheduled', held]].map(([k, v]) => h('tr', null, h('td', { class: 'k' }, k), h('td', { class: 'r' }, v)))) : h('p', { class: 'plain' }, 'Pick a station above to fetch its board.'),
    rows.length ? h('h4', null, 'How late are the trains on these boards?') : null,
    rows.length ? figure(null, null, cBars({ label: 'Trains by delay band', yLabel: 'trains', data: [['early/on time', -1e9, 1], ['1-14', 1, 15], ['15-29', 15, 30], ['30-59', 30, 60], ['60+', 60, 1e9]].map(([l, a, z]) => ({ label: l, value: rows.filter(t => t.delay_min >= a && t.delay_min < z).length, c: a >= 60 ? 'var(--c2)' : 'var(--c1)' })) })) : null,
    worst.length ? h('h4', null, 'Most delayed trains now') : null,
    worst.length ? h('table', { class: 'dt' }, th('Station', 'Train', 'Late', 'Likely at next stop', 'Flags'), worst.map(t => { const rk = riskFor(t.delay_min); return h('tr', null, h('td', { class: 'k' }, nm(t.st)), h('td', null, `${t.number} ${(t.name || '').slice(0, 16)}`), h('td', { class: 'r' }, t.delay_min), h('td', { class: 'r' }, rk ? `${t.delay_min + rk.median} (${t.delay_min + rk.next_stop_change_p10} to ${t.delay_min + rk.p90})` : 'n/a'), h('td', null, t.flags.join('; ') || '')); })) : null,
    cap('"Likely at next stop" applies the usual change in delay between consecutive ECR stops for a train this late (median, with the 10th to 90th percentile), from Feb 2025 to Feb 2026. It is a statistical outlook, not a forecast for that train, and says nothing about the cause. "Held longer" is the departure delay minus the arrival delay at that station. Not for operational use.'),
    ...(state.cong && state.cong.risk_table ? [h('h4', null, 'What usually happens to a late train by its next ECR stop'), h('table', { class: 'dt' }, th('Delay now (min)', 'Trains', 'Median change', '10th–90th', 'Lose 15+ more'), state.cong.risk_table.by_current_delay.map(r => h('tr', null, h('td', { class: 'k' }, r.delay_now), h('td', { class: 'r' }, r.n.toLocaleString()), h('td', { class: 'r' }, (r.median > 0 ? '+' : '') + r.median), h('td', { class: 'r' }, `${r.next_stop_change_p10} to +${r.p90}`), h('td', { class: 'r' }, r.pct_lose_15 + '%'))))] : [])];
}
function findings() {
  return [hd('What the data says about reducing delay in ECR', 'From a year of delays (Feb 2025 – Feb 2026), community data of unverified origin'),
    h('h4', null, 'Where the delay comes from'),
    h('ul', { class: 'bl' }, ['Trains reach ECR about 35 min late and add about 12 min more inside it, so roughly three quarters of the delay at the end of ECR is brought in.', 'The worst feeders are NER (80 min late on arrival), WCR and NCR.', 'Inside ECR, 39% of runs lose more than 10 min and 23% gain more than 10 min.'].map(t => h('li', null, t))),
    h('h4', null, 'Congestion'),
    h('ul', { class: 'bl' }, ['A denser timetable at a station does add delay, but only about 0.4 min per extra train in the same 10 minutes. That is a floor, because freight and local trains are not in the data.', 'The one clear station is Patna Jn.'].map(t => h('li', null, t))),
    h('h4', null, 'Timetable padding'), h('p', { class: 'plain' }, 'It does not work. 100 extra minutes over 89 sections saves under 1 min of a 63 min average on months the model never saw.'),
    h('h4', null, 'Forecast'), h('p', { class: 'plain' }, 'It beats "same delay as now" by 28% on unseen months (5.2 vs 7.2 min error). Its 10–90% band is a bit too narrow: 77% of actuals fall inside, against a target of 80%.'),
    h('h4', null, 'What other countries do'), h('ul', { class: 'bl' }, ['Netherlands: places buffers by analysis and tests timetable stability.', 'Switzerland: fixes the few capacity-limited nodes first.', 'Japan: central real-time control of every train.', 'Germany: digital signalling to gain capacity without new track.'].map(t => h('li', null, t))),
    cap('Sources and wording are in docs/INTERNATIONAL_PRACTICE.md.'),
    h('h4', null, 'Recommended order for ECR'), h('ol', { class: 'bl' }, ['Coordinate punctuality hand-over with neighbouring zones, since that is where most delay arrives.', 'Fix capacity at the busiest junctions, starting with Patna Jn.', 'Build dispatcher decision support on the forecast.'].map(t => h('li', null, t))),
    h('h4', null, 'Caveats'), h('ul', { class: 'bl' }, ['The year of delays is community data whose origin and upstream rights are unverified.', 'Everything here is an association, not proof of cause.', 'Freight, local trains, failures and blocks are not in the data, so congestion is under-counted and causes cannot be separated.', 'Not validated for operational or safety use.'].map(t => h('li', null, t)))];
}
function tabScn() {
  const d = state.india; if (!d) return [hd('Scenario lab'), h('p', { class: 'plain' }, 'Loading…')];
  const secs = d.sections_ecr.filter(x => x.per_day && x.mean_added != null), sc = state.scn, out = h('div');
  const fmt = v => (Math.abs(v) < 10 ? v.toFixed(1) : Math.round(v)).toLocaleString();
  const calc = () => {
    const x = secs[sc.sec], base = x.per_day * x.mean_added, newAdd = Math.max(0, x.mean_added * (1 + sc.pct / 100) + sc.extra), now = x.per_day * newAdd, dlt = now - base;
    out.replaceChildren(figure('Train-minutes lost per day on this section', null, hbars({ label: 'Train-minutes lost per day', unit: ' min', rowH: 22, labelW: 60, data: [{ label: 'today', value: base, tip: [{ n: 'train-minutes per day', v: fmt(base) }] }, { label: 'scenario', value: now, c: now <= base ? 'var(--c3)' : 'var(--c2)', tip: [{ n: 'train-minutes per day', v: fmt(now) }] }], max: Math.max(base, now, 1) })), h('table', { class: 'dt' }, th('Per day on this section', 'Today', 'Scenario'),
      h('tr', null, h('td', { class: 'k' }, 'Time added per train (min)'), h('td', { class: 'r' }, x.mean_added), h('td', { class: 'r' }, newAdd.toFixed(1))),
      h('tr', null, h('td', { class: 'k' }, 'Long-distance trains'), h('td', { class: 'r' }, x.per_day), h('td', { class: 'r' }, x.per_day)),
      h('tr', null, h('td', { class: 'k' }, 'Train-minutes lost'), h('td', { class: 'r' }, fmt(base)), h('td', { class: 'r' }, fmt(now))),
      h('tr', { class: 'selrow' }, h('td', { class: 'k' }, 'Change (train-minutes/day)'), h('td', { class: 'r' }, ''), h('td', { class: 'r' }, (dlt > 0 ? '+' : '') + fmt(dlt)))),
    cap(`Over a 30-day month that is ${dlt > 0 ? '+' : ''}${fmt(dlt * 30)} train-minutes (${fmt(Math.abs(dlt * 30) / 60)} train-hours). Basis: ${x.n} passages in September 2024.`));
  };
  const sel = h('select', { class: 'sel', onchange: e => { sc.sec = +e.target.value; calc(); } }, secs.map((x, i) => h('option', { value: i, selected: i === sc.sec }, `${x.from} – ${x.to}  (${x.mean_added} min)`)));
  const sl = (lab, key, min, max, step, unit) => { const v = h('b', null, sc[key] + unit), r = h('input', { type: 'range', min, max, step, value: sc[key], oninput: e => { sc[key] = +e.target.value; v.textContent = sc[key] + unit; calc(); } }); return h('label', { class: 'cap', style: 'display:block;margin:8px 0' }, lab + ' ', v, h('br'), r); };
  calc();
  const rank = secs.map(x => ({ ...x, tm: x.per_day * x.mean_added })).sort((a, b) => b.tm - a.tm).slice(0, 10);
  return [hd('Scenario lab', 'What-if arithmetic on measured delays'), cap('Pick an ECR section and change the time trains lose there. This multiplies the observed September 2024 average by the observed trains per day. It is not a simulation: it ignores knock-on delays, freight, local trains and recovery time, because none of that is in the data.'),
    h('div', { style: 'margin-top:8px' }, sel), sl('Change time added per train', 'pct', -100, 100, 5, ' %'), sl('Add or remove fixed minutes per train', 'extra', -10, 30, 1, ' min'), out,
    h('h4', null, 'Where the most train-minutes are lost (measured, per day)'), h('table', { class: 'dt' }, th('Between', 'Trains/day', 'Added', 'Train-min/day'), rank.map(x => h('tr', { onclick: () => { sc.sec = secs.findIndex(y => y.from === x.from && y.to === x.to); renderTab(); } }, h('td', { class: 'k' }, `${x.from} – ${x.to}`), h('td', { class: 'r' }, x.per_day), h('td', { class: 'r' }, x.mean_added), h('td', { class: 'r' }, fmt(x.tm))))),
    cap('Click a row to load it above. Long-distance trains only; real total loading is higher. Model: unvalidated.'), ...congBlock()];
}
const TABS = { over: tabOver, live: tabLive, scn: tabScn, wx: tabWx, del: tabDel, traf: tabTraf, time: tabTime, imp: tabImp, data: tabData };
function renderTab() { const body = $('body'), top = body.scrollTop; if (!state.base) { body.replaceChildren(h('p', { class: 'cap' }, 'Loading…')); return; } body.replaceChildren(...TABS[state.tab]().filter(Boolean)); body.scrollTop = top; }
function render() { banner(); drawMap(); insets(); renderTab(); }
$('tabs').addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; state.tab = t.dataset.tab; document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === t)); renderTab(); });
$('lyWx').addEventListener('change', drawStations);
$('tTheme').addEventListener('change', e => { document.body.classList.toggle('dark', e.target.checked); legends(); });
window.addEventListener('resize', () => M.map && M.map.invalidateSize());
const hs = location.hash.slice(1).split('&'); if (TABS[hs[0]]) { state.tab = hs[0]; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === hs[0])); }
if (hs.includes('dark')) { document.body.classList.add('dark'); $('tTheme').checked = true; }
getJson('data/real_india.json', 6000).then(d => { state.india = d; drawDelay(); if (M.map) syncLayers(); renderTab(); }, () => {});
getJson('data/real_accidents.json', 4000).then(a => { state.acc = a; drawAcc(); if (M.map) syncLayers(); renderTab(); }, () => {});
getJson('data/real_congestion.json', 8000).then(a => { state.cong = a; renderTab(); }, () => {});
getJson('data/real_hf.json', 8000).then(a => { state.hf = a; renderTab(); }, () => {});
getJson('data/real_fog.json', 4000).then(f => { state.fog = f; renderTab(); }, () => {});
Promise.all(['summary', 'depot', 'wheels'].map(k => getJson(`data/imported_${k}.json`, 3000).catch(() => null))).then(([failures, depot, wheels]) => { state.imp = { failures, depot, wheels }; renderTab(); });
legends();
initAuth().catch(() => {}); authChip();
loadBase().then(loadLive).catch(e => { $('body').replaceChildren(h('p', { class: 'cap' }, 'Could not load data/real_base.json: ' + e.message + '. Run run_ecr.bat realbase.')); });
setInterval(loadLive, REFRESH_MS); setInterval(banner, 30000);
