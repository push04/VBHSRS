/* ECR-OPT dashboard. All dynamic text goes through textContent (no innerHTML), so snapshot content cannot inject markup. */
const API = '../api/ecr';
const BANDS = [['<80', '--green', 'below 80%'], ['80-100', '--blue-mid', '80 to 100%'], ['100-120', '--amber', '100 to 120%'], ['120-150', '#E4572E', '120 to 150%'], ['>150', '--red', 'above 150%']];
const NS = 'http://www.w3.org/2000/svg';
const css = n => (n.startsWith('--') ? getComputedStyle(document.body).getPropertyValue(n).trim() : n);
const DEPT = { mechanical: 'Mechanical (C&W)', mechanical_loco: 'Mechanical/Electrical (loco)', electrical: 'Electrical', operating: 'Operating', engineering: 'Engineering', snt: 'S&T', commercial: 'Commercial', external: 'External/Weather' };

function h(tag, attrs, ...kids) {
  const e = tag.startsWith('svg:') ? document.createElementNS(NS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === 'class') e.setAttribute('class', v); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const $ = id => document.getElementById(id);
const fmt = (v, d = 0) => (v == null ? 'n/a' : Number(v).toFixed(d));
const state = { network: null, mech: null, depot: null, age: null, demo: false, tab: 'over', filter: { depot: 'all', type: 'all' }, votes: JSON.parse(localStorage.getItem('ecr.votes') || '{}') };

/* ---------- data ---------- */
async function getJson(url, ms = 4000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); }
}
async function load() {
  try {
    const [n, m, d] = await Promise.all(['network', 'mech', 'depot'].map(t => getJson(`${API}/state?type=${t}`)));
    Object.assign(state, { network: n.snapshot, mech: m.snapshot, depot: d.snapshot, age: Math.max(n.age_s, m.age_s, d.age_s), demo: false });
  } catch (e) {
    const [n, m, d] = await Promise.all(['network', 'mech', 'depot'].map(t => getJson(`data/demo_${t}.json`)));
    Object.assign(state, { network: n, mech: m, depot: d, age: null, demo: true });
  }
  render();
}

/* ---------- status line ---------- */
function banner() {
  const mode = (state.network && state.network.mode) || 'simulated';
  $('modeBadge').textContent = mode;
  $('demoBadge').hidden = !state.demo;
  const a = $('ageBadge'), d = $('dot'), s = state.age;
  if (state.demo) { a.textContent = 'showing bundled sample'; d.className = 'dot warn'; return; }
  a.textContent = s == null ? 'no data' : s > 600 ? `agent offline, last update ${Math.round(s / 60)} min ago` : `updated ${s} s ago`;
  d.className = 'dot ' + (s == null ? '' : s > 600 ? 'bad' : s > 120 ? 'warn' : 'ok');
}

/* ---------- line diagram ---------- */
const tip = (ev, code, text) => { const t = $('tip'); t.querySelector('.tc').textContent = code; t.querySelector('.tn').textContent = text; const r = $('stage').getBoundingClientRect(); t.style.left = ev.clientX - r.left + 12 + 'px'; t.style.top = ev.clientY - r.top + 12 + 'px'; t.style.opacity = 1; };
const untip = () => { $('tip').style.opacity = 0; };
const delayColour = m => (m < 5 ? css('--green') : m < 15 ? css('--amber') : css('--red'));
const STN = { DDU: 'DDU Jn', SEB: 'Sonnagar', GAYA: 'Gaya', ARA: 'Arrah', DNR: 'Danapur', PNBE: 'Patna Jn', BKP: 'Bakhtiyarpur', JAJ: 'Jhajha', PTRU: 'Patratu', GMO: 'Gomoh', DHN: 'Dhanbad' };
const CORNAME = { A: 'DDU – Sonnagar – Gaya', B: 'DDU – Patna – Jhajha', C: 'Sonnagar – Patratu – Gomoh – Dhanbad' };
function drawMap() {
  const svg = $('map'), W = svg.clientWidth || 800, H = svg.clientHeight || 600;
  svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const n = state.network; if (!n) return;
  const cors = [...new Set(n.sections.map(s => s.corridor))], padL = 250, padR = 50, rowH = Math.min(170, (H - 120) / cors.length), top = Math.max(60, (H - rowH * cors.length) / 2 - 20);
  const pos = {}, show = { util: $('lyUtil').checked, trains: $('lyTrains').checked, dep: $('lyDepots').checked, lab: $('lyLabels').checked };
  const depIds = new Set(((state.depot && state.depot.depots) || []).map(d => d.depot_id));
  cors.forEach((c, ci) => {
    const secs = n.sections.filter(s => s.corridor === c), tot = secs.reduce((a, s) => a + (s.km || 1), 0), y = top + ci * rowH + rowH / 2;
    svg.append(h('svg:text', { x: padL, y: y - 46, class: 'cor' }, 'Corridor ' + c), h('svg:text', { x: padL + 68, y: y - 46, class: 'corsub' }, CORNAME[c] || ''));
    let acc = 0; const xs = [padL];
    secs.forEach(s => { acc += s.km || 1; xs.push(padL + (acc / tot) * (W - padL - padR)); });
    secs.forEach((s, i) => {
      const x1 = xs[i], x2 = xs[i + 1], col = css(BANDS.find(b => b[0] === s.band)[1]);
      pos[s.section_id] = { x1, x2, y };
      svg.append(h('svg:rect', { x: x1, y: y + 9, width: x2 - x1, height: 6, class: 'load' + (show.util ? '' : ' off'), fill: show.util ? col : null, onmousemove: e => tip(e, s.section_id, `Loading ${s.utilisation_pct}% (${s.band}), headway ${s.headway_min} min. Simulated.`), onmouseleave: untip }));
      if (show.util) svg.append(h('svg:text', { x: (x1 + x2) / 2, y: y + 30, 'text-anchor': 'middle', class: 'pct' }, Math.round(s.utilisation_pct) + '%'));
      svg.append(h('svg:line', { x1, x2, y1: y - 2, y2: y - 2, class: 'rail' }), h('svg:line', { x1, x2, y1: y + 3, y2: y + 3, class: 'rail' }));
    });
    [secs[0].from, ...secs.map(s => s.to)].forEach((code, i) => {
      svg.append(h('svg:line', { x1: xs[i], x2: xs[i], y1: y - 11, y2: y + 17, class: 'tick' }));
      if (show.lab) svg.append(h('svg:text', { x: xs[i], y: y - 18 - (i > 0 && xs[i] - xs[i - 1] < 90 && i % 2 ? 14 : 0), 'text-anchor': i === 0 ? 'start' : i === xs.length - 1 ? 'end' : 'middle', class: 'stn' }, STN[code] || code));
      if (show.dep && depIds.has(code)) svg.append(h('svg:rect', { x: xs[i] - 7, y: y + 38, width: 14, height: 12, class: 'dep', onmousemove: e => tip(e, code + ' coaching depot', 'Position from config seed, unverified'), onmouseleave: untip }), h('svg:text', { x: xs[i], y: y + 47.5, 'text-anchor': 'middle', class: 'depl' }, 'D'));
    });
  });
  if (show.trains) n.trains.forEach(t => {
    const p = pos[t.section_id]; if (!p) return; const x = p.x1 + (p.x2 - p.x1) * t.progress, y = p.y + 0.5;
    svg.append(h('svg:circle', { cx: x, cy: y, r: 5, class: 'tr', fill: delayColour(t.delay_min), onmousemove: e => tip(e, t.train_id, `${t.category}, delay ${t.delay_min} min (p90 ${t.p90}). Position is ${t.position_method}.`), onmouseleave: untip }));
  });
}
function legends() {
  $('legend').replaceChildren(...BANDS.map(b => h('div', { class: 'lg' }, h('i', { style: `background:${css(b[1])}` }), b[2])));
  $('legend2').replaceChildren(...[['--green', 'under 5 min'], ['--amber', '5 to 15 min'], ['--red', 'over 15 min']].map(b => h('div', { class: 'lg' }, h('i', { class: 'dot2', style: `background:${css(b[0])}` }), b[1])));
}
function insets() {
  const n = state.network, m = state.mech; if (!n || !m) return;
  const f = (v, l) => h('span', null, h('b', null, v), l);
  $('insets').replaceChildren(f(n.kpis.trains_active, 'trains'), f(fmt(n.kpis.avg_delay_min, 1) + ' min', 'mean delay'), f(n.kpis.sections_over_100, 'sections at or above 100%'), f(fmt(m.kpis.rake_availability_pct, 0) + '%', 'rake availability'));
}

/* ---------- tabs ---------- */
const hd = (title, sub) => h('div', { class: 'hd' }, h('div', { class: 'ttl' }, title), sub && h('div', { class: 'lyl' }, sub));
const row = (l, v, extra) => h('tr', null, h('td', { class: 'k' }, l), h('td', { class: 'r' }, v), extra && h('td', { class: 'mut' }, extra));
const cap = (t, warn) => h('p', { class: 'cap' + (warn ? ' warn' : '') }, t);
function barTable(rows, max, unit) {
  return h('table', { class: 'dt' }, rows.map(([l, v, strong, extra]) => h('tr', null, h('td', { class: 'k', style: 'width:42%' }, l), h('td', null, h('div', { class: 'bw' }, h('i', { class: strong ? 'm' : '', style: `width:${Math.max(2, 100 * v / max) * 0.6}%` }), h('span', null, fmt(v, 0) + (unit || '')))), extra != null && h('td', { class: 'r mut' }, extra))));
}
function tabOver() {
  const n = state.network, m = state.mech, k = m.kpis, d = m.delay_by_department, tot = d.reduce((a, x) => a + x.minutes, 0) || 1, mx = Math.max(...d.map(x => x.minutes), 1);
  return [hd('Overview', 'Latest snapshot, ' + n.generated_at.replace('T', ' ').replace('Z', ' UTC')),
    h('h4', null, 'Network'), h('table', { class: 'dt' }, row('Trains active', n.kpis.trains_active), row('Mean delay, min', fmt(n.kpis.avg_delay_min, 1)), row('Sections at or above 100% loading', n.kpis.sections_over_100)),
    h('h4', null, 'Rolling stock'), h('table', { class: 'dt' }, row('Rake availability', fmt(k.rake_availability_pct, 0) + '%'), row('Rakes with a schedule overdue', fmt(k.overdue_schedules_pct, 0) + '%'), row('En-route stop time, mechanical, 24 h (min)', fmt(k.en_route_failure_delay_min, 0))),
    h('h4', null, 'Delay minutes by department, last 24 h'), barTable(d.map(x => [DEPT[x.dept] || x.dept, x.minutes, x.dept.startsWith('mech'), Math.round(100 * x.minutes / tot) + '%']), mx),
    h('h4', null, 'Most heavily loaded sections'), h('table', { class: 'dt' }, h('tr', null, h('th', null, 'Section'), h('th', { class: 'r' }, 'Loading')), n.bottlenecks.map(b => h('tr', null, h('td', { class: 'k' }, b.section_id), h('td', { class: 'r' }, fmt(b.utilisation_pct, 0) + '%')))),
    cap('All figures come from the agent’s simulator. Delay attribution, forecasts and optimisation are not built yet.')];
}
const RK = [['brake_binding', 'Brake'], ['wheel_flat', 'Flat'], ['wsp_fault', 'WSP'], ['hot_axle', 'Axle'], ['suspension', 'Susp']];
function heat(v) { if (!v) return h('td', { class: 'h mut' }, '–'); const a = Math.min(0.55, v * 1.6); return h('td', { class: 'h', style: `background:color-mix(in srgb,var(--amber) ${Math.round(a * 100)}%,transparent)`, title: v.toFixed(3) }, Math.round(v * 100)); }
function tabStock() {
  const m = state.mech, f = state.filter, depots = [...new Set(m.rakes.map(r => r.primary_depot))], types = [...new Set(m.rakes.map(r => r.type))];
  const key = state.sort || 'risk', sc = r => (key === 'risk' ? Math.max(...Object.values(r.risk)) : r.risk[key]);
  const rows = m.rakes.filter(r => (f.depot === 'all' || r.primary_depot === f.depot) && (f.type === 'all' || r.type === f.type)).sort((a, b) => sc(b) - sc(a));
  const sel = (k, opts) => h('select', { class: 'sel', 'aria-label': k, onchange: e => { f[k] = e.target.value; renderTab(); } }, h('option', { value: 'all' }, 'All ' + k + 's'), opts.map(o => h('option', { value: o, selected: f[k] === o }, o)));
  return [hd('Rolling stock', `${rows.length} of ${m.rakes.length} synthetic rakes`), h('div', { style: 'margin-top:8px' }, sel('depot', depots), sel('type', types)),
    h('table', { class: 'dt' }, h('tr', null, h('th', null, 'Rake'), h('th', null, 'Type'), h('th', null, 'Status'), h('th', null, 'Next'), RK.map(([k, l]) => h('th', { class: 's r', title: 'Sort by ' + l, onclick: () => { state.sort = k; renderTab(); } }, l))),
      rows.map(r => { const ns = r.next_schedule, od = ns.overdue_days > 0; return h('tr', null, h('td', { class: 'k', title: r.top_risk_driver }, r.rake_id.slice(2, 8), h('span', { class: 'mut' }, ' ' + r.primary_depot)), h('td', null, r.type), h('td', { class: 'mut' }, r.status.replace('_', ' ')),
        h('td', { style: od ? 'color:var(--red);font-weight:600' : '' }, ns.type + (od ? ` +${ns.overdue_days}d` : '')), RK.map(([k]) => heat(r.risk[k]))); })),
    cap('Risk columns are synthetic scores ×100 (shading grows with the score). Hover a rake for its main driver. Schedule intervals are unverified config.')];
}
function gantt(d) {
  const jobs = d.plan || []; if (!jobs.length) return null;
  const rows = [...d.pits.map(p => p.pit_id), 'WASH'], T = Math.max(...jobs.map(j => j.end)), W = 470, L = 46, rh = 20, H = rows.length * rh + 22, sx = m => L + (m / T) * (W - L - 6);
  const svg = h('svg:svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'Depot plan Gantt chart', style: 'display:block;margin:6px 0' });
  rows.forEach((r, i) => svg.append(h('svg:text', { x: 0, y: i * rh + 14, style: 'font:600 10px Inter,sans-serif;fill:var(--tx2)' }, r), h('svg:line', { x1: L, x2: W - 6, y1: (i + 1) * rh, y2: (i + 1) * rh, stroke: 'var(--line2)' })));
  for (let t = 0; t <= T; t += 360) svg.append(h('svg:text', { x: sx(t), y: H - 4, 'text-anchor': 'middle', style: 'font:500 9px Inter,sans-serif;fill:var(--tx3)' }, '+' + t / 60 + 'h'));
  jobs.forEach(j => { const i = rows.indexOf(j.resource); if (i < 0) return; svg.append(h('svg:rect', { x: sx(j.start), y: i * rh + 3, width: Math.max(2, sx(j.end) - sx(j.start)), height: rh - 7, fill: j.kind === 'wash' ? css('--amber') : css('--blue-mid'), opacity: 0.9, onmousemove: e => tip(e, j.rake_id.slice(2, 8) + ' ' + j.kind, `+${j.start} to +${j.end} min on ${j.resource}`), onmouseleave: untip }),
    j.kind === 'exam' && sx(j.end) - sx(j.start) > 34 && h('svg:text', { x: sx(j.start) + 3, y: i * rh + 14, style: 'font:500 9px Inter,sans-serif;fill:#fff;pointer-events:none' }, j.rake_id.slice(2, 8))); });
  return svg;
}
function tabDepots() {
  return [hd('Coaching depots', 'Plans are simulated (placeholder durations); pit lengths are from the published ECR depot list'),
    ...state.depot.depots.map(d => { const k = d.kpis || {}; return h('div', null, h('h4', null, d.name + (d.verified ? '' : '  (unverified)')),
      d.pits.length ? h('table', { class: 'dt' }, h('tr', null, h('th', null, 'Pit'), h('th', { class: 'r' }, 'ICF'), h('th', { class: 'r' }, 'LHB')), d.pits.map(p => h('tr', null, h('td', { class: 'k' }, p.pit_id), h('td', { class: 'r' }, p.capacity_icf ?? '–'), h('td', { class: 'r' }, p.capacity_lhb ?? '–')))) : cap('No pit data in config yet.'),
      gantt(d), k.rakes_planned != null && h('table', { class: 'dt' }, row('Solver', k.planner), row('Weighted lateness, FIFO (min)', k.weighted_lateness_fifo_min), row('Weighted lateness, planner (min)', k.weighted_lateness_planner_min), row('Departures at risk (p90)', k.late_ready_departures_p90 + ' of ' + k.rakes_planned), row('Pit utilisation', k.pit_utilisation_pct + '%')),
      (d.rake_readiness || []).length > 0 && h('table', { class: 'dt', style: 'margin-top:6px' }, h('tr', null, h('th', null, 'Rake'), h('th', { class: 'r' }, 'Departs'), h('th', { class: 'r' }, 'Ready p50'), h('th', { class: 'r' }, 'Ready p90')),
        d.rake_readiness.map(r => h('tr', null, h('td', { class: 'k' }, r.rake_id.slice(2, 8)), h('td', { class: 'r' }, '+' + r.departure_min), h('td', { class: 'r' }, '+' + r.ready_p50_min), h('td', { class: 'r', style: r.at_risk ? 'color:var(--red);font-weight:600' : '' }, '+' + r.ready_p90_min)))),
      (d.unplanned || []).map(u => cap(u.rake_id.slice(2, 8) + ' not planned: ' + u.reason, true)),
      cap(`Sick line: ${d.sick_line.occupants} rake(s). Detention norm: ${d.sick_line.detention_norm_h ?? 'not set (no norm assumed)'}.`)); }),
    cap('Times are minutes from plan start. Ready p50/p90 come from a Monte Carlo replay with duration noise.'), h('a', { href: '../depot/index.html', class: 'lnk' }, 'Open the Depot Portal')];
}
function tabWheels() {
  const w = state.mech.wheels;
  return [hd('Wheels and hunting', 'Remaining life to limit'), h('table', { class: 'dt', style: 'margin-top:8px' }, row('Wheelsets (synthetic)', w.wheelsets), row('Near limit', 'n/a'), row('Open flats', 'n/a'), row('Limits loaded', w.limits_available ? 'yes' : 'no')),
    cap(w.note || '', true), h('p', { class: 'plain' }, 'Remaining life is computed only against sourced limits. Fill agent/config/limits.yaml from IR manuals or the RDSO profile drawing and mark it verified.'),
    h('p', { class: 'unv' }, 'Model: ' + w.model_status), h('p', { class: 'plain' }, 'Theory: ', h('a', { href: '../learn/m05-wheelset-hunting.html' }, 'wheelset hunting'), ', ', h('a', { href: '../learn/m09-wheel-rail-impact.html' }, 'wheel-rail impact'), '.')];
}
function tabDyn() {
  const d = state.mech.dynamics;
  if (!d) return [hd('Dynamics', 'Adhesion, braking and ride'), h('p', { class: 'plain' }, 'This snapshot has no dynamics block.')];
  const w = d.weather, conds = ['dry', 'damp', 'dew_or_fog', 'leaf_or_oil'], cl = c => c.replace(/_/g, ' ');
  const em = d.braking.filter(b => b.mode === 'emergency');
  return [hd('Adhesion, braking and ride', 'Model: ' + d.model_status + '. Parameters are placeholders.'),
    h('h4', null, 'Rail condition now'), h('table', { class: 'dt' }, h('tr', null, ...['Station', 'Condition', 'Temp °C', 'RH %', 'Fog risk', 'Adhesion ×'].map(t => h('th', null, t))),
      w.stations.map(s => h('tr', null, h('td', { class: 'k' }, s.station), h('td', null, cl(s.condition)), h('td', { class: 'r' }, s.temp_c), h('td', { class: 'r' }, s.rh_pct), h('td', { class: 'r' }, s.fog_risk), h('td', { class: 'r' }, s.mu_ratio)))),
    cap(`Weather source: ${w.provenance}. ${w.description}`),
    h('h4', null, 'Emergency stopping distance by rail condition (m)'), h('table', { class: 'dt' }, h('tr', null, h('th', null, 'Class @ km/h'), ...conds.map(c => h('th', { class: 'r' }, cl(c)))),
      em.map(b => h('tr', null, h('td', { class: 'k' }, `${b.vehicle} @ ${b.speed_kmh}`), ...conds.map(c => h('td', { class: 'r' }, b.by_condition[c]))))),
    cap('Read the change between columns, not the absolute metres: braking rates and build-up times are placeholders until taken from brake-power certificates. Adhesion-limited stops lengthen sharply.'),
    h('h4', null, 'Slide risk now (service / emergency)'), h('table', { class: 'dt' }, d.braking.filter(b => b.mode === 'service').map((b, i) => h('tr', null, h('td', { class: 'k' }, b.vehicle), h('td', { class: 'r' }, (100 * b.slide_prob).toFixed(1) + '%'), h('td', { class: 'r' }, (100 * em[i].slide_prob).toFixed(1) + '%')))),
    h('h4', null, 'Lowest hunting margin'), h('table', { class: 'dt' }, h('tr', null, ...['Rake', 'Wear mm', 'Critical km/h', 'Max km/h', 'Margin'].map(t => h('th', null, t))),
      d.ride.slice(0, 6).map(r => h('tr', null, h('td', { class: 'k' }, r.rake_id.slice(2, 8)), h('td', { class: 'r' }, r.wear_mm), h('td', { class: 'r' }, r.critical_kmh), h('td', { class: 'r' }, r.max_kmh), h('td', { class: 'r' }, (100 * r.margin).toFixed(0) + '%')))),
    cap('Wear is simulated; hunting uses a simplified Klingel estimate. ' + d.notes.join(' ')),
    h('p', { class: 'plain' }, 'Theory: ', h('a', { href: '../learn/m05-wheelset-hunting.html' }, 'hunting'), ', ', h('a', { href: '../learn/m09-wheel-rail-impact.html' }, 'wheel-rail impact'), '.')];
}
function tabDepts() {
  const d = state.mech.delay_by_department, mx = Math.max(...d.map(x => x.minutes), 1), byc = {}, tot = d.reduce((a, x) => a + x.minutes, 0) || 1;
  state.mech.failures_recent.forEach(f => { byc[f.cause_code] = (byc[f.cause_code] || 0) + f.stop_duration_min + f.downstream_delay_min; });
  const rows = Object.entries(byc).sort((a, b) => b[1] - a[1]).slice(0, 10);
  return [hd('Delay by department and cause', 'Stop time plus downstream delay, last 24 h, simulated'), h('h4', null, 'Department'), barTable(d.map(x => [DEPT[x.dept] || x.dept, x.minutes, x.dept.startsWith('mech'), Math.round(100 * x.minutes / tot) + '%']), mx),
    h('h4', null, 'Cause'), barTable(rows.map(([c, v]) => [c.replace(/_/g, ' ').toLowerCase(), v, false]), rows[0] ? rows[0][1] : 1), cap('Downstream delay uses a placeholder factor, not the bottleneck engine. Primary and secondary attribution is Phase 5.')];
}
function tabRecs() {
  const recs = state.mech.mech_recommendations, vote = (id, v) => { state.votes[id] = v; localStorage.setItem('ecr.votes', JSON.stringify(state.votes)); renderTab(); };
  return [hd('Suggested actions', `${recs.length} proposed. Advisory only; your choice is kept in this browser.`),
    h('div', { style: 'margin-top:6px' }, recs.map(r => h('div', { class: 'item ' + (state.votes[r.id] === 'a' ? 'acc' : state.votes[r.id] === 'r' ? 'rej' : '') }, h('div', { class: 't1' }, r.type.replace(/_/g, ' ') + ' · ' + r.target.slice(2, 8)), h('div', { class: 't2' }, r.action_text), h('div', { class: 't3' }, r.rationale + ' Confidence ' + r.confidence + '. Benefit not quantified.'),
      h('div', { style: 'margin-top:4px' }, h('button', { class: 'lnk', onclick: () => vote(r.id, 'a') }, 'Accept'), h('button', { class: 'lnk', onclick: () => vote(r.id, 'r') }, 'Reject')))), !recs.length && h('p', { class: 'plain' }, 'None right now.'))];
}
function tabMethod() {
  const planned = [['Detectors', 5], ['Scenario lab', 6], ['Replay and health', 7]];
  return [hd('Method and data', 'What this is and is not'), h('h4', null, 'Read this first'),
    h('ul', { class: 'bl' }, ['Asset data is synthetic. Public sources give norms and schedules, not the condition of individual assets.', 'Physics models are simplified and not validated against measured wheel profiles.', 'Any gain shown is simulated, never a real-world result.', 'Line order and spacing are placeholders. Detector sites, wheel limits and schedule intervals are unverified until sourced.', 'IDs are salted hashes. Real internal data stays blocked until written permission is recorded.'].map(t => h('li', null, t))),
    h('h4', null, 'Built'), h('p', { class: 'plain' }, 'Signed data feed, synthetic fleet, schedule engine, redaction gate, wheel wear and remaining-life code (gated on limits), physics port checked against the lab’s JavaScript, adhesion from weather, stopping distance and hunting margin (all unvalidated).'),
    h('h4', null, 'Not built yet'), h('table', { class: 'dt' }, planned.map(([n, p]) => h('tr', null, h('td', { class: 'k' }, n), h('td', { class: 'r mut' }, 'Phase ' + p)))),
    cap(`Agent ${state.network.agent.id} v${state.network.agent.version}, schema ${state.network.schema_version}.`)];
}
const TABS = { over: tabOver, stock: tabStock, depots: tabDepots, wheels: tabWheels, dyn: tabDyn, depts: tabDepts, recs: tabRecs, method: tabMethod };
function renderTab() { const b = $('body'), top = b.scrollTop; if (!state.network) { b.replaceChildren(h('p', { class: 'cap' }, 'Loading…')); return; } b.replaceChildren(...TABS[state.tab]().filter(Boolean)); b.scrollTop = top; }
function render() { banner(); drawMap(); insets(); renderTab(); }

/* ---------- wiring ---------- */
$('tabs').addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; state.tab = t.dataset.tab; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b === t)); renderTab(); });
['lyUtil', 'lyTrains', 'lyDepots', 'lyLabels'].forEach(i => $(i).addEventListener('change', drawMap));
$('tTheme').checked = localStorage.getItem('ecr.dark') === '1'; document.body.classList.toggle('dark', $('tTheme').checked);
$('tTheme').addEventListener('change', e => { document.body.classList.toggle('dark', e.target.checked); localStorage.setItem('ecr.dark', e.target.checked ? '1' : '0'); legends(); drawMap(); });
addEventListener('resize', drawMap);
/* deep links: #stock, #depots ... ; add &dark for dark theme */
const hs = location.hash.slice(1).split('&');
if (TABS[hs[0]]) { state.tab = hs[0]; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === hs[0])); }
if (hs.includes('dark')) { $('tTheme').checked = true; document.body.classList.add('dark'); }
legends(); load(); setInterval(load, 10000);
