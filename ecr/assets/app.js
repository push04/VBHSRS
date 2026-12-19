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

/* ---------- banner ---------- */
function banner() {
  const mode = (state.network && state.network.mode) || 'simulated';
  $('modeBadge').textContent = mode.toUpperCase();
  $('demoBadge').hidden = !state.demo;
  const a = $('ageBadge');
  if (state.demo) { a.textContent = 'API not reachable: showing bundled demo'; a.className = 'pill warn'; return; }
  const s = state.age;
  a.textContent = s == null ? 'no data' : s > 600 ? `agent offline (${Math.round(s / 60)} min)` : `updated ${s}s ago`;
  a.className = 'pill ' + (s == null ? '' : s > 600 ? 'bad' : s > 120 ? 'warn' : 'ok');
}

/* ---------- map ---------- */
const tip = (ev, code, text) => { const t = $('tip'); t.querySelector('.tc').textContent = code; t.querySelector('.tn').textContent = text; const r = $('stage').getBoundingClientRect(); t.style.left = ev.clientX - r.left + 12 + 'px'; t.style.top = ev.clientY - r.top + 12 + 'px'; t.style.opacity = 1; };
const untip = () => { $('tip').style.opacity = 0; };
function delayColour(m) { return m < 5 ? css('--green') : m < 15 ? css('--amber') : css('--red'); }
function drawMap() {
  const svg = $('map'), W = svg.clientWidth || 800, H = svg.clientHeight || 600;
  svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const n = state.network; if (!n) return;
  const cors = [...new Set(n.sections.map(s => s.corridor))], padL = 270, padR = 60, rowH = Math.min(150, (H - 120) / cors.length);
  const pos = {}, show = { util: $('lyUtil').checked, trains: $('lyTrains').checked, dep: $('lyDepots').checked, lab: $('lyLabels').checked };
  const depIds = new Set(((state.depot && state.depot.depots) || []).map(d => d.depot_id));
  cors.forEach((c, ci) => {
    const secs = n.sections.filter(s => s.corridor === c), tot = secs.reduce((a, s) => a + (s.km || 1), 0), y = 90 + ci * rowH;
    svg.append(h('svg:text', { x: padL, y: y - 34, class: 'cor' }, `Corridor ${c}`));
    let acc = 0; const xs = [padL];
    secs.forEach(s => { acc += s.km || 1; xs.push(padL + (acc / tot) * (W - padL - padR)); });
    secs.forEach((s, i) => {
      const col = BANDS.find(b => b[0] === s.band), x1 = xs[i], x2 = xs[i + 1];
      pos[s.section_id] = { x1, x2, y };
      svg.append(h('svg:line', { x1, x2, y1: y, y2: y, class: 'sec' + (show.util ? '' : ' off'), stroke: show.util ? css(col[1]) : null, onmousemove: e => tip(e, s.section_id, `${s.utilisation_pct}% utilisation (${s.band}), headway ${s.headway_min} min. Simulated.`), onmouseleave: untip }));
    });
    const names = [secs[0].from, ...secs.map(s => s.to)];
    names.forEach((code, i) => {
      svg.append(h('svg:circle', { cx: xs[i], cy: y, r: 6, class: 'st' }));
      if (show.lab) svg.append(h('svg:text', { x: xs[i], y: y + 24, 'text-anchor': 'middle' }, code));
      if (show.dep && depIds.has(code)) svg.append(h('svg:rect', { x: xs[i] - 6, y: y - 26, width: 12, height: 12, class: 'dep', onmousemove: e => tip(e, code, 'Coaching depot (config seed, unverified)'), onmouseleave: untip }));
    });
  });
  if (show.trains) n.trains.forEach(t => {
    const p = pos[t.section_id]; if (!p) return;
    svg.append(h('svg:circle', { cx: p.x1 + (p.x2 - p.x1) * t.progress, cy: p.y - 15, r: 6, class: 'tr', fill: delayColour(t.delay_min), onmousemove: e => tip(e, t.train_id, `${t.category}, delay ${t.delay_min} min (p90 ${t.p90}). Position: ${t.position_method}.`), onmouseleave: untip }));
  });
}
function legends() {
  $('legend').replaceChildren(...BANDS.map(b => h('div', { class: 'lg' }, h('i', { style: `background:${css(b[1])}` }), b[2])));
  $('legend2').replaceChildren(...[['--green', 'under 5 min'], ['--amber', '5 to 15 min'], ['--red', 'over 15 min']].map(b => h('div', { class: 'lg' }, h('i', { class: 'dot', style: `background:${css(b[0])}` }), b[1])));
}
function insets() {
  const n = state.network, m = state.mech; if (!n || !m) return;
  const box = (v, l) => h('div', { class: 'inset' }, h('b', null, v), h('span', null, l));
  $('insets').replaceChildren(box(n.kpis.trains_active, 'trains (simulated)'), box(n.kpis.sections_over_100, 'sections ≥ 100%'), box(fmt(m.kpis.rake_availability_pct, 0) + '%', 'rake availability'));
}

/* ---------- tabs ---------- */
const kpi = (v, l) => h('div', { class: 'kpi' + (v === 'n/a' ? ' na' : '') }, h('b', null, v), h('span', null, l));
const hd = (title, sub) => h('div', { class: 'hd' }, h('span', { class: 'conf G' }, 'simulated'), h('div', { class: 'ttl' }, title), sub && h('div', { class: 'lyl' }, sub));
function bars(rows, max) { return rows.map(([l, v, extra]) => h('div', { class: 'bar d' }, h('span', null, l), h('i', { style: `width:${Math.max(2, 100 * v / max)}%`, class: extra || '' }), h('b', null, fmt(v, 0)))); }
const riskChip = (k, v) => h('span', { class: 'chip' + (v > 0.25 ? ' hi' : v > 0.12 ? ' mid' : ''), title: k + ' ' + v.toFixed(2) }, k.replace('_', ' ') + ' ' + v.toFixed(2));

function tabOver() {
  const n = state.network, m = state.mech, k = m.kpis;
  const d = m.delay_by_department, mx = Math.max(...d.map(x => x.minutes), 1);
  return [hd('Overview', 'Network and mechanical KPIs from the latest snapshot'),
    h('div', { class: 'kpis' }, kpi(n.kpis.trains_active, 'Active trains'), kpi(fmt(n.kpis.avg_delay_min, 1), 'Avg delay min'), kpi(n.kpis.sections_over_100, 'Sections ≥100%'),
      kpi(fmt(k.rake_availability_pct, 0) + '%', 'Rake availability'), kpi(fmt(k.overdue_schedules_pct, 0) + '%', 'Overdue schedules'), kpi(fmt(k.en_route_failure_delay_min, 0), 'En-route mech stop min')),
    h('h4', null, 'Delay minutes by department (last 24 h, simulated)'), ...bars(d.map(x => [DEPT[x.dept] || x.dept, x.minutes, x.dept.startsWith('mech') ? 'm' : '']), mx),
    h('h4', null, 'Highest simulated utilisation'), h('ul', { class: 'pl' }, n.bottlenecks.map(b => h('li', null, `${b.section_id}: ${b.utilisation_pct}%`))),
    h('div', { class: 'note' }, h('b', null, 'Reading these numbers. '), 'Everything here is generated by the agent’s simulator. Primary and secondary delay attribution, forecasts and optimisation arrive in later phases.')];
}
function tabStock() {
  const m = state.mech, depots = [...new Set(m.rakes.map(r => r.primary_depot))], types = [...new Set(m.rakes.map(r => r.type))];
  const f = state.filter, rows = m.rakes.filter(r => (f.depot === 'all' || r.primary_depot === f.depot) && (f.type === 'all' || r.type === f.type));
  const sel = (key, opts) => h('select', { class: 'sel', 'aria-label': key, onchange: e => { f[key] = e.target.value; renderTab(); } }, h('option', { value: 'all' }, 'All ' + key + 's'), opts.map(o => h('option', { value: o, selected: f[key] === o }, o)));
  return [hd('Rolling stock health', `${rows.length} of ${m.rakes.length} synthetic rakes. IDs are salted hashes.`), h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:6px' }, sel('depot', depots), sel('type', types)),
    h('table', { class: 'st' }, h('tr', null, ['Rake', 'Type', 'Status', 'Next schedule', 'Risk'].map(t => h('th', null, t))),
      rows.sort((a, b) => Math.max(...Object.values(b.risk)) - Math.max(...Object.values(a.risk))).map(r => h('tr', null, h('td', { class: 'n' }, r.rake_id, h('br'), r.primary_depot), h('td', null, r.type), h('td', null, r.status.replace('_', ' ')),
        h('td', null, r.next_schedule.type, h('br'), r.next_schedule.overdue_days > 0 ? h('span', { class: 'chip hi' }, r.next_schedule.overdue_days + ' d overdue') : h('span', { class: 'chip' }, 'due ' + r.next_schedule.due)),
        h('td', null, Object.entries(r.risk).filter(([, v]) => v > 0).map(([k, v]) => riskChip(k, v)), h('div', { class: 'lyl' }, r.top_risk_driver))))),
    h('div', { class: 'note' }, h('b', null, 'Periodicities are unverified config. '), 'See agent/config/periodicity.yaml. Risk chips come from a simple synthetic score, not a validated model.')];
}
function tabDepots() {
  return [hd('Coaching depots', 'Pit capacity from the published ECR depot list; occupancy synthetic'),
    ...state.depot.depots.map(d => h('div', { style: 'margin-bottom:12px' }, h('div', { class: 'gh' }, d.name, !d.verified && h('span', { class: 'vbadge' }, 'verified: false')),
      d.pits.length ? d.pits.map(p => h('div', { class: 'pit' }, h('span', null, p.pit_id), h('i', { class: p.occupant ? 'busy' : '' }), h('span', null, `${p.capacity_icf ?? '?'} ICF / ${p.capacity_lhb ?? '?'} LHB`))) : h('p', { class: 't' }, 'No pit data in config yet (stub).'),
      h('p', { class: 't' }, `Sick line: ${d.sick_line.occupants} rake(s), detention norm: ${d.sick_line.detention_norm_h ?? 'not set (no official norm assumed)'}.`),
      d.kpis.pit_utilisation_pct != null && h('p', { class: 't' }, `Pit utilisation (simulated): ${d.kpis.pit_utilisation_pct}%`))),
    h('div', { class: 'note' }, h('b', null, 'Planner not built yet. '), 'The CP-SAT depot planner, Gantt and rake-readiness view are Phase 3. ', h('a', { href: '../depot/index.html' }, 'Open the existing Depot Portal')),];
}
function tabWheels() {
  const w = state.mech.wheels;
  return [hd('Wheels & hunting', 'Remaining-life forecast per wheelset group'), h('div', { class: 'kpis' }, kpi(w.wheelsets, 'Wheelsets (synthetic)'), kpi('n/a', 'Near limit'), kpi('n/a', 'Open flats')),
    h('div', { class: 'note' }, h('b', null, 'No forecast shown. '), w.note || 'Limits available.'), h('p', { class: 't', style: 'margin-top:8px' }, 'The agent refuses to compute remaining life against null limits. Fill agent/config/limits.yaml from IR manuals or RDSO drawings, mark verified, and the forecast appears.'),
    h('span', { class: 'vbadge' }, 'model: ' + w.model_status), h('p', { class: 't', style: 'margin-top:8px' }, 'Theory and live physics: ', h('a', { href: '../learn/m05-wheelset-hunting.html' }, 'Wheelset hunting module'), ', ', h('a', { href: '../learn/m09-wheel-rail-impact.html' }, 'Wheel-rail impact module'), '.')];
}
function tabDepts() {
  const d = state.mech.delay_by_department, mx = Math.max(...d.map(x => x.minutes), 1), fails = state.mech.failures_recent, byc = {};
  fails.forEach(f => { byc[f.cause_code] = (byc[f.cause_code] || 0) + f.stop_duration_min + f.downstream_delay_min; });
  const rows = Object.entries(byc).sort((a, b) => b[1] - a[1]).slice(0, 10);
  return [hd('Delay by department and cause', 'Stop time plus downstream delay, simulated, last 24 h'), ...bars(d.map(x => [DEPT[x.dept] || x.dept, x.minutes, x.dept.startsWith('mech') ? 'm' : '']), mx),
    h('h4', null, 'Top causes'), ...bars(rows.map(([c, v]) => [c.replace(/_/g, ' ').toLowerCase(), v, '']), rows[0] ? rows[0][1] : 1),
    h('div', { class: 'note' }, h('b', null, 'Downstream delay here is a random placeholder factor. '), 'Primary versus secondary attribution via the bottleneck engine is Phase 5.')];
}
function tabRecs() {
  const recs = state.mech.mech_recommendations;
  const vote = (id, v) => { state.votes[id] = v; localStorage.setItem('ecr.votes', JSON.stringify(state.votes)); renderTab(); };
  return [hd('Advice (advisory only)', `${recs.length} proposed. Accept/Reject is stored in this browser only.`),
    ...recs.map(r => h('div', { class: 'card ' + (state.votes[r.id] === 'a' ? 'acc' : state.votes[r.id] === 'r' ? 'rej' : '') }, h('b', null, r.type.replace(/_/g, ' ')), h('span', { class: 'tag', style: 'margin-left:6px' }, r.target),
      h('p', null, r.action_text), h('p', null, r.rationale), h('div', { class: 'row' }, h('span', { class: 'chip mid' }, 'confidence ' + r.confidence), h('span', { class: 'chip' }, 'benefit: not quantified'),
        h('button', { class: 'btn2', onclick: () => vote(r.id, 'a') }, 'Accept'), h('button', { class: 'btn2', onclick: () => vote(r.id, 'r') }, 'Reject')))),
    !recs.length && h('p', { class: 't' }, 'No recommendations.')];
}
function tabMethod() {
  const planned = [['WSP & adhesion', 4], ['Braking', 4], ['Suspension & ride', 4], ['Detectors', 5], ['Scenario Lab', 6], ['Replay & health', 7]];
  return [hd('Method & data', 'What this prototype is, and is not'),
    h('h4', null, 'Honesty rules'), h('ul', { class: 'pl' }, ['Asset-level data is synthetic. Public sources give norms and schedules, not asset health.', 'Physics models are simplified and not validated against measured profiles.', 'Gains shown (when they appear) are simulated, never real-world results.', 'Station order and spacing are schematic. Detectors, limits and periodicities are marked unverified until confirmed.', 'In public mode IDs are salted hashes; real internal data is blocked unless ECR_ALLOW_REAL_DATA is set after written permission.'].map(t => h('li', null, t))),
    h('h4', null, 'Built so far (Phase 1)'), h('ul', { class: 'pl' }, ['Three data contracts and a signed push pipeline', 'Synthetic fleet, periodicity engine, redaction gate', 'Overview, schematic map, stock, depots (static), wheels (gated), departments, advice'].map(t => h('li', null, t))),
    h('h4', null, 'Planned tabs'), h('table', { class: 'st' }, planned.map(([n, p]) => h('tr', null, h('td', null, n), h('td', null, 'Phase ' + p)))),
    h('p', { class: 't' }, 'Snapshot generated ' + state.network.generated_at + ' by agent ' + state.network.agent.id + ' v' + state.network.agent.version + '.')];
}
const TABS = { over: tabOver, stock: tabStock, depots: tabDepots, wheels: tabWheels, depts: tabDepts, recs: tabRecs, method: tabMethod };
function renderTab() { const b = $('body'), top = b.scrollTop; if (!state.network) { b.replaceChildren(h('p', { class: 't' }, 'Loading…')); return; } b.replaceChildren(...TABS[state.tab]().filter(Boolean)); b.scrollTop = top; }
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
