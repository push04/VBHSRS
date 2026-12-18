/* Depot maintenance portal UI. Roles: staff (enter + view), officer (monitor everything), admin (all + setup). */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const DAY = 86400000, CFG = window.DEPOT_CONFIG || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const fD = t => { const d = new Date(t); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2); };
  const fN = (p, v) => (v == null || isNaN(v)) ? '–' : Number(v).toFixed(p ? p.decimals : 1);
  const SL = { ok: 'Normal', warn: 'Watch', crit: 'Critical', na: 'No data' };
  const COL = { ok: '#00875A', warn: '#E8920A', crit: '#B91C1C', blue: '#003FA5', mut: '#6B849E' };
  const pill = s => `<span class="pill ${s}">${SL[s]}</span>`;
  const ICON = {
    home: '<path d="M3 11l9-8 9 8M5 10v10h14V10"/>', enter: '<path d="M12 5v14M5 12h14"/>', monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>', predict: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>', setup: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>' };
  let ME, D, X, USERS = [], view = 'home', charts = [], lastFocus = null, ocrState = null, enterState = { phase: 'before', coach: null, job: null };
  if (window.Chart) { const d = Chart.defaults; d.font.family = 'Inter, "Segoe UI", sans-serif'; d.font.size = 11; d.color = '#3F5068'; d.borderColor = '#E6EBF2'; d.plugins.legend.labels.boxWidth = 10; d.plugins.legend.labels.boxHeight = 10; d.elements.bar.borderRadius = 0; }
  const MAINT_TYPES = ['Trip inspection', 'D1', 'D2', 'D3', 'SS-I', 'SS-II', 'SS-III', 'IOH', 'POH', 'Breakdown', 'Special check'];   // edit this list to match the depot's schedule codes
  /* Depot schedules (LHB practice, per the RSKR schedule notes supplied by the depot). Time-based only; the shop schedules are
     "whichever comes first" with kilometres, so check the odometer too. A higher D schedule also covers the lower ones. */
  const SCHED = { D1: { days: 7, tol: 0, label: 'Trip / weekly' }, D2: { days: 30, tol: 3, label: 'Monthly, ±3 days' }, D3: { days: 182, tol: 15, label: 'Half-yearly, ±15 days' },
    'SS-I': { days: 548, tol: 0, label: '18 months / 6 lakh km' }, 'SS-II': { days: 1095, tol: 0, label: '36 months / 12 lakh km' }, 'SS-III': { days: 2190, tol: 0, label: '72 months / 24 lakh km' } };
  const SORDER = ['D1', 'D2', 'D3'];
  const pad2 = n => String(n).padStart(2, '0'), todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
  const whenIso = ds => { const d = new Date(), t = ds || todayStr(); return new Date(t + 'T' + (t === todayStr() ? pad2(d.getHours()) + ':' + pad2(d.getMinutes()) : '12:00') + ':00').toISOString(); };   // chosen day, with the current time if it is today
  const ui = { coachId: null, rakeId: null, rake: 'all', back: 'home', an: { mode: 'trend', coach: null, param: null, job: null } };

  /* ------------------------------------------------------------ data ---- */
  function build() {
    D.rakes = D.rakes || []; D.complaints = D.complaints || [];
    X = { P: {}, C: {}, J: {}, S: {}, RK: {} }; D.rakes.forEach(r => X.RK[r.id] = r);
    D.parameters.forEach(p => X.P[p.id] = p); D.coaches.forEach(c => X.C[c.id] = c); D.jobs.forEach(j => X.J[j.id] = j);
    D.measurements.forEach(m => { const k = m.coach_id + '|' + m.parameter_id; (X.S[k] = X.S[k] || []).push({ t: new Date(m.recorded_at).getTime(), v: +m.value, phase: m.phase, job: m.job_id, src: m.source }); });
    Object.values(X.S).forEach(a => a.sort((x, y) => x.t - y.t || (x.phase === 'before' ? -1 : 1)));
  }
  const applies = (p, c) => !p.applies || !p.applies.length || p.applies.includes(c.ctype);
  const series = (c, p) => X.S[c.id + '|' + p.id] || [];
  const latest = (c, p) => { const s = series(c, p); return s.length ? s[s.length - 1] : null; };
  function rows() {                                    // one row per coach x applicable parameter, with status and forecast
    const out = [];
    D.coaches.filter(c => c.active !== false).forEach(c => D.parameters.filter(p => applies(p, c)).forEach(p => {
      const s = series(c, p), l = s.length ? s[s.length - 1] : null;
      const st = l ? DA.status(p, l.v) : 'na', f = DA.cycleForecast(p, s);
      out.push({ c, p, l, st, f, an: DA.anomaly(s.filter(q => q.phase === 'before'), p) });
    }));
    return out;
  }
  function urgency(r) {                                 // 0 = act now ... 4 = fine
    if (r.st === 'crit') return 0;
    const f = r.f; if (!f.ok) return r.st === 'warn' ? 2 : 4;
    if (f.critDays != null && f.critDays <= 30) return 1;
    if (r.st === 'warn' || (f.critDays != null && f.critDays <= 90) || (f.warnDays != null && f.warnDays <= 30)) return 2;
    if (f.warnDays != null && f.warnDays <= 90) return 3;
    return 4;
  }
  const ULAB = ['Act now', 'High', 'Medium', 'Low', 'OK'], UCLS = ['crit', 'crit', 'warn', 'warn', 'ok'];
  function action(r) {
    if (r.st === 'crit') return 'Out of limit: withdraw / rectify before service';
    const f = r.f;
    if (f.ok && f.critDays != null && f.critDays <= 30) return `Schedule rectification within ${Math.max(1, Math.floor(f.critDays * 0.6))} days`;
    if (r.st === 'warn') return 'Plan rectification at next visit';
    if (f.ok && f.warnDays != null && f.warnDays <= 90) return 'Include in next scheduled maintenance';
    return 'No action';
  }
  const dTxt = d => d == null ? '–' : d <= 0 ? 'now' : d > 720 ? '>2 yr' : Math.round(d) + ' d';
  function schedDue(cid) {
    const js = D.jobs.filter(j => j.coach_id === cid), out = {};
    Object.keys(SCHED).forEach(k => {
      const S = SCHED[k], cover = SORDER.includes(k) ? SORDER.slice(SORDER.indexOf(k)) : [k];
      const ts = js.filter(j => cover.includes(j.job_type)).map(j => +new Date(j.created_at)), last = ts.length ? Math.max(...ts) : null;
      const left = last == null ? null : (last + S.days * DAY - Date.now()) / DAY;
      out[k] = { last, left, S, st: last == null ? 'none' : left < -S.tol ? 'over' : left < 0 ? 'due' : left <= Math.max(2, S.days * 0.1) ? 'soon' : 'ok' };
    });
    return out;
  }
  const schedCell = x => !x.last ? '<span class="pill na">No record</span>' : (x.st === 'over' ? `<span class="pill crit">Overdue ${Math.ceil(-x.left)} d</span>` : x.st === 'due' ? '<span class="pill warn">Due now</span>' : `<span class="pill ${x.st === 'soon' ? 'warn' : 'ok'}">In ${Math.ceil(x.left)} d</span>`) + `<br><small>last ${fD(x.last)}</small>`;
  /* coach health score 0-100: out-of-limit values and forecast breaches pull it down */
  function health(c, R) {
    let s = 100, crit = 0, warn = 0, worst = null;
    R.filter(r => r.c.id === c.id && r.l).forEach(r => {
      const u = urgency(r);
      if (r.st === 'crit') { s -= 25; crit++; } else if (r.st === 'warn') { s -= 8; warn++; }
      if (r.st !== 'crit' && u === 1) s -= 10; else if (r.st === 'ok' && u === 2) s -= 4;
      if (!worst || u < urgency(worst)) worst = r;
    });
    return { score: Math.max(0, s), crit, warn, worst };
  }
  const hCls = s => s >= 85 ? 'ok' : s >= 60 ? 'warn' : 'crit';
  const healthBars = (R, list) => (list || D.coaches).filter(c => c.active !== false).map(c => ({ c, h: health(c, R) })).sort((a, b) => a.h.score - b.h.score)
    .map(({ c, h }) => `<div class="hrow click" data-coach="${c.id}"><span class="hn">${esc(c.coach_no)}</span><div class="bar"><i class="${hCls(h.score)}" style="width:${h.score}%"></i></div><b class="hs ${hCls(h.score)}">${h.score}</b><small>${h.crit ? h.crit + ' critical · ' : ''}${h.warn ? h.warn + ' watch' : (h.crit ? '' : 'all normal')}</small></div>`).join('');

  /* ------------------------------------------------------------ chrome ---- */
  const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = 'none', 3200); };
  function killCharts() { charts.forEach(c => c.destroy()); charts = []; }
  const mk = (id, cfg) => { const el = $('#' + id); if (!el) return; cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false, animation: false }, cfg.options || {}); charts.push(new Chart(el, cfg)); };
  const canEnter = () => ME.role === 'staff' || ME.role === 'admin';
  function tabs() {
    const t = [['home', 'Home', 'home']];
    if (canEnter()) t.push(['enter', 'Enter readings', 'enter']);
    if (ME.role !== 'staff') t.push(['monitor', 'All coaches', 'monitor']);
    t.push(['analyze', 'Charts', 'chart'], ['predict', 'Forecast', 'predict']);
    if (ME.role === 'admin') t.push(['setup', 'Settings', 'setup']);
    return t;
  }
  function nav() {
    $('#nav').innerHTML = tabs().map(([k, l, i]) => `<button data-v="${k}" class="${(view === 'coach' || view === 'rake' ? (ui.back && tabs().some(t => t[0] === ui.back) ? ui.back : 'home') : view) === k ? 'on' : ''}" aria-label="${l}"><svg viewBox="0 0 24 24">${ICON[i]}</svg>${l}</button>`).join('');
  }
  async function go(v) { view = v; nav(); killCharts(); render(); window.scrollTo(0, 0); }
  function render() {
    const m = $('#shell');
    try {
      ({ home, enter, monitor, analyze, predict, setup, coach: coachView, rake: rakeView }[view])(m);
    } catch (e) { console.error(e); m.innerHTML = `<div class="card"><div class="note crit">Something went wrong: ${esc(e.message)}</div></div>`; }
  }
  async function reload() { D = await Store.all(); build(); }

  /* ------------------------------------------------------------ HOME ---- */
  function home(m) {
    const R = rows(), cnt = { ok: 0, warn: 0, crit: 0 };
    R.forEach(r => { if (cnt[r.st] != null) cnt[r.st]++; });
    const alerts = R.filter(r => urgency(r) <= 2).sort((a, b) => urgency(a) - urgency(b)).slice(0, 8);
    const now = new Date(), h = now.getHours(), greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const first = ((ME.full_name || ME.email || '').split(/[ @]/)[0]) || '';
    const msg = cnt.crit ? `<div class="say bad"><b>${cnt.crit} reading${cnt.crit > 1 ? 's are' : ' is'} outside the safe limit.</b> Please look at ${cnt.crit > 1 ? 'them' : 'it'} first.</div>`
      : alerts.length ? `<div class="say mid"><b>${alerts.length} item${alerts.length > 1 ? 's' : ''} to keep an eye on.</b> Nothing is outside its limit right now.</div>`
      : `<div class="say good"><b>All coaches are within limits.</b> Nothing needs attention.</div>`;
    m.innerHTML = `<div class="ph"><div><h1>${greet}${first ? ', ' + esc(first) : ''}</h1><p class="sub">${now.getDate()} ${MON[now.getMonth()]} ${now.getFullYear()} · ${D.coaches.length} coaches in the depot <span id="wx"></span></p></div></div>
      ${!Store.live ? '<div class="note warn"><b>Demo data.</b> These records are stored in this browser only.</div>' : ''}
      ${msg}
      <div class="tasks">
        ${canEnter() ? '<button class="task main" data-v="enter"><b>Enter readings</b><span>Before or after maintenance</span></button>' : ''}
        ${ME.role !== 'staff' ? '<button class="task" data-v="monitor"><b>All coaches</b><span>Latest reading of everything</span></button>' : ''}
        <button class="task" data-v="analyze"><b>Charts</b><span>Trend of any reading</span></button>
        <button class="task" data-v="predict"><b>Forecast</b><span>What will need work soon</span></button></div>
      <div class="grid g21">
        <div class="card"><h2>Needs attention</h2>${alerts.length ? `<div class="tw"><table><tr><th>Coach</th><th>Reading</th><th class="n">Latest</th><th>What to do</th></tr>${alerts.map(r =>
          `<tr class="click" data-an="${r.c.id}|${r.p.id}"><td><b class="lnk" data-coach="${r.c.id}">${esc(r.c.coach_no)}</b></td><td>${esc(r.p.name)}${r.st === 'crit' ? ' <span class="pill crit">Critical</span>' : ''}</td><td class="n">${fN(r.p, r.l && r.l.v)} ${esc(r.p.unit)}</td><td>${esc(action(r))}</td></tr>`).join('')}</table></div>` : '<div class="empty">Nothing right now.</div>'}</div>
        <div class="card"><h2>Coach health <small>out of 100, lowest first</small></h2>${healthBars(R) || '<div class="empty">No coaches yet. An admin can add them in Settings.</div>'}</div></div>`;
    weather().then(w => { const el = $('#wx'); if (el && w) el.textContent = '· Patna ' + w.t + ' °C'; });
  }
  async function weather() {
    try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${CFG.LAT}&longitude=${CFG.LON}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`); const j = await r.json(); return { t: j.current.temperature_2m, h: j.current.relative_humidity_2m, w: j.current.wind_speed_10m }; } catch (e) { return null; }
  }

  /* ------------------------------------------------------------ ENTER ---- */
  function enter(m) {
    if (!canEnter()) { m.innerHTML = '<div class="card empty">Your role cannot enter data.</div>'; return; }
    const es = enterState; if (!es.coach || !X.C[es.coach]) es.coach = D.coaches[0] && D.coaches[0].id;
    const coach = X.C[es.coach]; if (!coach) { m.innerHTML = '<div class="card empty">No coaches yet. An admin must add coaches in Setup.</div>'; return; }
    const ps = D.parameters.filter(p => applies(p, coach)).sort((a, b) => a.sort - b.sort);
    const jobs = D.jobs.filter(j => j.coach_id === coach.id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const hasAfter = id => D.measurements.some(x => x.job_id === id && x.phase === 'after');
    const open = jobs.filter(j => !hasAfter(j.id)).slice(0, 15);
    if (es.phase === 'after' && !open.find(j => j.id === es.job)) es.job = open[0] && open[0].id;
    const cats = [...new Set(ps.map(p => p.category))];
    m.innerHTML = `<div class="ph"><div><h1>Enter readings</h1><p class="sub">Step 1: save the <b>before</b> readings. Step 2: after the work, save the <b>after</b> readings.</p></div></div>
      <div class="card"><div class="seg" id="phase"><button data-p="before" class="${es.phase === 'before' ? 'on' : ''}">Before maintenance</button><button data-p="after" class="${es.phase === 'after' ? 'on' : ''}">After maintenance</button></div>
        <div class="row"><div><label>Coach</label><select id="coach">${D.coaches.filter(c => c.active !== false).map(c => `<option value="${c.id}" ${c.id === coach.id ? 'selected' : ''}>${esc(c.coach_no)} (${c.ctype})</option>`).join('')}</select></div>
        <div><label>Date of maintenance</label><input type="date" id="mdate" value="${es.date || todayStr()}" max="${todayStr()}"></div>
        ${es.phase === 'before' ? `<div><label>Maintenance type</label><select id="jtype">${MAINT_TYPES.map(t => `<option value="${t}">${t}${SCHED[t] ? " – " + SCHED[t].label : ""}</option>`).join('')}<option value="__other">Other (type below)</option></select><input id="jother" maxlength="40" placeholder="Maintenance type" style="display:none;margin-top:6px"></div>
          <div><label>Work order / job card no.</label><input id="wo" maxlength="40"></div>
          <div><label>Odometer (km)</label><input id="odo" type="number" inputmode="decimal" min="0"></div>
          <div><label>Ambient °C <small id="wxn"></small></label><input id="amb" type="number" inputmode="decimal"></div>` :
          `<div><label>Job to complete</label><select id="jobsel">${open.length ? open.map(j => `<option value="${j.id}" ${j.id === es.job ? 'selected' : ''}>${fD(j.created_at)} · ${esc(j.job_type)}${j.work_order ? ' · ' + esc(j.work_order) : ''}</option>`).join('') : '<option value="">No open job: enter Before values first</option>'}</select></div>`}</div></div>
      <details class="card noprint"><summary>Read values from a photo</summary><p class="sub" style="margin:8px 0">Photograph a gauge display, job card or logbook line. Text is read on this device with Tesseract.js (open source). Always check the numbers before saving.</p>
        <input type="file" id="ocrf" accept="image/*" capture="environment"><div id="ocrout"></div></details>
      <details class="card noprint"><summary>Import many readings from a CSV / Excel file</summary>
        <p class="sub" style="margin:8px 0">Columns: <code>coach_no, parameter_code, phase, value, date</code> (date optional, YYYY-MM-DD; phase = before or after). One job is created per coach per date. In Excel use Save As &gt; CSV.</p>
        <div class="row"><button type="button" class="btn sec sm" id="tpl">Download template</button><input type="file" id="csvf" accept=".csv,text/csv"></div><div id="csvout"></div></details>
      <form id="ef">${cats.map(cat => `<h3>${esc(cat)}</h3>${ps.filter(p => p.category === cat).map(p => {
        const prev = latest(coach, p); return `<div class="field" data-p="${p.id}"><div class="top"><span class="nm">${esc(p.name)} <small>(${esc(p.unit)})</small></span><span class="bl">Baseline ${fN(p, p.baseline)}</span></div>
        <input type="number" step="any" inputmode="decimal" name="p${p.id}" placeholder="${prev ? 'last: ' + fN(p, prev.v) : 'value'}" aria-label="${esc(p.name)}"><div class="hint"></div></div>`; }).join('')}`).join('')}
        <label>Remarks</label><textarea id="rem" rows="2" maxlength="500"></textarea>
        <div class="savebar"><div class="cnt"><b id="cn0">0</b> of ${ps.length} values entered</div><button class="btn" id="save">Save ${es.phase} values</button></div></form>`;
    weather().then(w => { if ($('#amb') && w) { $('#amb').value = w.t; $('#wxn').textContent = '(live)'; } });
    const cnt = () => { const n = [...document.querySelectorAll('#ef input[type=number]')].filter(i => i.value !== '').length; const el = $('#cn0'); if (el) el.textContent = n; };
    const upd = inp => {
      cnt();
      const f = inp.closest('.field'), p = X.P[f.dataset.p], v = parseFloat(inp.value), h = $('.hint', f);
      f.classList.remove('ok', 'warn', 'crit');
      if (isNaN(v)) { h.textContent = ''; return; }
      const st = DA.status(p, v), d = DA.deviation(p, v);
      f.classList.add(st); h.style.color = COL[st]; h.textContent = `${SL[st]} · ${d.abs >= 0 ? '+' : ''}${d.abs.toFixed(p.decimals)} ${p.unit} vs baseline` + (d.pct != null ? ` (${d.pct.toFixed(1)}%)` : '');
    };
    $('#ef').addEventListener('input', e => { if (e.target.matches('input[type=number]')) upd(e.target); });
    $('#ef').addEventListener('focusin', e => { if (e.target.matches('input[type=number]')) lastFocus = e.target; });
    $('#ocrf').onchange = ev => runOcr(ev.target.files[0], ps, coach, upd);
    $('#tpl').onclick = () => download('depot-import-template.csv', 'coach_no,parameter_code,phase,value,date\n' + (D.coaches[0] ? D.coaches[0].coach_no : 'COACH-1') + ',wheel_dia,before,905.4,' + new Date().toISOString().slice(0, 10) + '\n' + (D.coaches[0] ? D.coaches[0].coach_no : 'COACH-1') + ',wheel_dia,after,904.8,' + new Date().toISOString().slice(0, 10) + '\n', 'text/csv');
    $('#csvf').onchange = ev => importCsv(ev.target.files[0]);
    if ($('#jtype')) $('#jtype').onchange = e => { $('#jother').style.display = e.target.value === '__other' ? '' : 'none'; };
    $('#phase').onclick = e => { const b = e.target.closest('button'); if (b) { es.phase = b.dataset.p; render(); } };
    $('#coach').onchange = e => { es.coach = +e.target.value; render(); };
    if ($('#jobsel')) $('#jobsel').onchange = e => es.job = +e.target.value;
    $('#ef').onsubmit = async ev => {
      ev.preventDefault();
      const vals = ps.map(p => ({ p, v: parseFloat($(`[name=p${p.id}]`).value) })).filter(x => !isNaN(x.v));
      if (!vals.length) return toast('Enter at least one value.');
      const odd = vals.filter(x => x.p.baseline && Math.abs(x.v - x.p.baseline) / Math.abs(x.p.baseline) > 0.5);
      if (odd.length && !confirm('These differ from baseline by more than 50%. Possible typing slip:\n\n' + odd.map(x => `${x.p.name}: ${x.v}`).join('\n') + '\n\nSave anyway?')) return;
      if (es.phase === 'after' && !es.job) return toast('No open job to attach to. Enter Before values first.');
      const src = id => (ocrState && ocrState.filled && ocrState.filled.has(id)) ? 'ocr' : 'manual';
      const mrows = vals.map(x => ({ parameter_id: x.p.id, phase: es.phase, value: x.v, source: src(x.p.id), remarks: $('#rem').value.trim() || null }));
      let when = whenIso($('#mdate').value); es.date = $('#mdate').value;
      if (es.phase === 'after') { const jb = X.J[es.job]; if (jb && new Date(when) < new Date(jb.created_at)) when = new Date(+new Date(jb.created_at) + 60000).toISOString(); }
      mrows.forEach(r => { r.recorded_at = when; });
      const b = $('#save'); b.disabled = true;
      try {
        if (es.phase === 'before') {
          const jt = $('#jtype').value === '__other' ? $('#jother').value.trim() : $('#jtype').value; if (!jt) { toast('Enter the maintenance type.'); b.disabled = false; return; }
          const job = { coach_id: coach.id, job_type: jt, created_at: when, work_order: $('#wo').value.trim() || null, odometer_km: $('#odo').value ? +$('#odo').value : null, ambient_c: $('#amb').value ? +$('#amb').value : null };
          const j = await Store.addJob(job, mrows); es.job = j.id; es.phase = 'after';
          toast('Before values saved. Now enter the after values when work is done.');
        } else { await Store.addMeasurements(es.job, coach.id, mrows); toast('After values saved.'); es.phase = 'before'; es.date = null; }
        ocrState = null; await reload(); render();
      } catch (e) { toast('Save failed: ' + (e.message || e)); b.disabled = false; }
    };
  }
  function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' })); a.download = name; a.click(); }
  async function importCsv(file) {
    if (!file) return; const out = $('#csvout');
    const text = (await file.text()).replace(/^\uFEFF/, '');
    const lines = text.split(/\r?\n/).filter(l => l.trim()); const err = [], groups = {}; let ok = 0;
    const cell = s => (s || '').trim().replace(/^"|"$/g, '');
    lines.forEach((ln, i) => {
      const c = ln.split(',').map(cell); if (i === 0 && /coach/i.test(c[0])) return;
      const coach = D.coaches.find(x => x.coach_no.toLowerCase() === (c[0] || '').toLowerCase()), p = D.parameters.find(x => x.code === (c[1] || '').toLowerCase());
      const ph = (c[2] || '').toLowerCase(), v = parseFloat(c[3]), d = c[4] ? new Date(c[4] + 'T09:00:00') : new Date();
      if (!coach) return err.push(`Line ${i + 1}: unknown coach "${c[0]}"`);
      if (!p) return err.push(`Line ${i + 1}: unknown parameter code "${c[1]}"`);
      if (!applies(p, coach)) return err.push(`Line ${i + 1}: ${p.code} does not apply to ${coach.ctype}`);
      if (ph !== 'before' && ph !== 'after') return err.push(`Line ${i + 1}: phase must be before or after`);
      if (isNaN(v)) return err.push(`Line ${i + 1}: value is not a number`);
      if (isNaN(d)) return err.push(`Line ${i + 1}: bad date "${c[4]}"`);
      const k = coach.id + '|' + d.toISOString().slice(0, 10); (groups[k] = groups[k] || { coach, at: d.toISOString(), rows: [] }).rows.push({ parameter_id: p.id, phase: ph, value: v, source: 'manual', recorded_at: d.toISOString() }); ok++;
    });
    const G = Object.values(groups);
    out.innerHTML = `<div class="note ${err.length ? 'warn' : ''}"><b>${ok}</b> valid readings in <b>${G.length}</b> job(s).${err.length ? ` <b>${err.length}</b> line(s) skipped:<br>${err.slice(0, 8).map(esc).join('<br>')}${err.length > 8 ? '<br>…' : ''}` : ''}</div>${ok ? '<button class="btn" id="csvgo" type="button">Import now</button>' : ''}`;
    if (ok) $('#csvgo').onclick = async e => { e.target.disabled = true; try { for (const g of G) await Store.addJob({ coach_id: g.coach.id, job_type: 'Bulk import', created_at: g.at }, g.rows); await reload(); toast('Imported ' + ok + ' readings'); render(); } catch (x) { toast('Import failed: ' + x.message); e.target.disabled = false; } };
  }
  function account() {
    const o = document.createElement('div'); o.className = 'modal';
    o.innerHTML = `<div class="mc"><h2>${esc(ME.full_name || 'Account')}</h2><p class="sub">${esc(ME.email || '')} · role: <b>${esc(ME.role)}</b></p>
      <h3>Change password</h3><label>New password</label><input id="np" type="password" minlength="8" autocomplete="new-password"><label>Repeat</label><input id="np2" type="password" autocomplete="new-password">
      <div class="err" id="npe"></div><div class="row" style="margin-top:10px"><button class="btn" id="npg">Update password</button><button class="btn sec" id="npc">Close</button></div></div>`;
    document.body.appendChild(o);
    $('#npc', o).onclick = () => o.remove(); o.addEventListener('click', e => { if (e.target === o) o.remove(); });
    $('#npg', o).onclick = async () => {
      const a = $('#np', o).value, b = $('#np2', o).value, er = $('#npe', o);
      if (a.length < 8) return er.textContent = 'Use at least 8 characters.';
      if (a !== b) return er.textContent = 'Passwords do not match.';
      try { await Store.updatePassword(a); toast('Password updated'); o.remove(); } catch (x) { er.textContent = x.message; }
    };
  }
  async function runOcr(file, ps, coach, upd) {
    if (!file) return; const out = $('#ocrout');
    out.innerHTML = '<div class="note">Reading image… <b id="pr">0%</b></div>';
    try {
      const r = await DOCR.run(file, ps, D.coaches, p => { const e = $('#pr'); if (e) e.textContent = Math.round(p * 100) + '%'; });
      ocrState = { filled: new Set() };
      r.matches.forEach(mt => { const p = ps.find(x => x.code === mt.code), inp = p && $(`[name=p${p.id}]`); if (inp) { inp.value = mt.value; ocrState.filled.add(p.id); upd(inp); } });
      if (r.coachNo) { const c = D.coaches.find(c => c.coach_no === r.coachNo); if (c && c.id !== coach.id) toast('Photo mentions coach ' + c.coach_no + ' (selected: ' + coach.coach_no + ')'); }
      out.innerHTML = `<div class="note ${r.matches.length ? '' : 'warn'}">${r.matches.length ? `Filled <b>${r.matches.length}</b> field(s) from the photo. Verify each one.` : 'No labelled values recognised.'} Confidence ${Math.round(r.confidence)}%.</div>
        ${r.loose.length ? `<p class="sub" style="margin:4px 0">Other numbers found. Tap a field, then tap a number to copy it in:</p><div class="chips">${r.loose.slice(0, 24).map(v => `<button type="button" data-chip="${v}">${v}</button>`).join('')}</div>` : ''}
        <details style="margin-top:8px"><summary class="sub">Raw recognised text</summary><pre style="white-space:pre-wrap;font-size:12px">${esc(r.text)}</pre></details>`;
      out.querySelectorAll('[data-chip]').forEach(b => b.onclick = () => { if (lastFocus && document.body.contains(lastFocus)) { lastFocus.value = b.dataset.chip; ocrState.filled.add(+lastFocus.closest('.field').dataset.p); upd(lastFocus); } else toast('Tap a value field first.'); });
    } catch (e) { out.innerHTML = `<div class="note crit">${esc(e.message || e)}</div>`; }
  }

  /* ------------------------------------------------------------ MONITOR (officer) ---- */
  function monitor(m) {
    const R = rows(), ps = D.parameters.slice().sort((a, b) => a.sort - b.sort);
    const sel = ui.rake, cl = D.coaches.filter(c => sel === 'all' ? true : sel === 'none' ? !c.rake_id : c.rake_id === sel), clIds = new Set(cl.map(c => c.id));
    const act = D.jobs.filter(j => clIds.has(j.coach_id)).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 20);
    const nm = id => { const u = USERS.find(u => u.id === id); return u ? (u.full_name || u.email || 'user') : (id === 'demo' ? 'Demo data' : id ? String(id).slice(0, 8) : '–'); };
    m.innerHTML = `<div class="ph"><div><h1>All coaches</h1><p class="sub">Latest reading of every item on every coach. Tap a number to see its trend.</p></div>
      <div class="acts noprint"><button class="btn sec sm" id="csv">Export CSV</button><button class="btn sec sm" id="prt">Print</button></div></div>
      <div class="card"><div class="ch"><h2>Vande Bharat rakes <small>${D.rakes.length} in this depot · tap a rake for its route, coaches, maintenance and complaints</small></h2>${ME.role === 'admin' && Store.v2 ? '<div class="acts noprint"><button class="btn sm" id="rkaddb">+ Add rake</button></div>' : ''}</div>
        <div id="rkbox"></div>
        ${!Store.v2 ? v2note() : D.rakes.length ? `<div class="chips noprint" style="margin-bottom:12px"><button data-rsel="all" class="${sel === 'all' ? 'on' : ''}">All coaches</button>${D.rakes.map(rk => `<button data-rsel="${rk.id}" class="${sel === rk.id ? 'on' : ''}">${esc(rk.rake_no)}</button>`).join('')}${D.coaches.some(c => !c.rake_id) ? `<button data-rsel="none" class="${sel === 'none' ? 'on' : ''}">Unassigned</button>` : ''}</div>
        <div class="grid g3 rks">${D.rakes.map(rk => { const S = rakeStats(rk, R); return `<div class="rkc ${sel === rk.id ? 'sel' : ''}" data-rake="${rk.id}"><div class="rkh"><b>${esc(rk.rake_no)}</b>${ME.role === 'admin' ? `<button class="btn dng sm noprint" data-rdel="${rk.id}">Remove</button>` : ''}</div>
          <div class="rkt">${esc(rk.train_nos || '')}</div><div class="rkr">${esc(rk.from_station || '?')} &rarr; ${esc(rk.to_station || '?')}${rk.via ? '<small> via ' + esc(rk.via) + '</small>' : ''}</div>
          <div class="rkm"><span>${S.cs.length}${rk.formation ? '/' + rk.formation : ''} coaches</span>${S.avg == null ? '' : `<span class="pill ${hCls(S.avg)}">health ${S.avg}</span>`}${S.open ? `<span class="pill warn">${S.open} open complaint${S.open > 1 ? 's' : ''}</span>` : ''}</div></div>`; }).join('')}</div>` : `<div class="empty">No rakes yet.${ME.role === 'admin' ? ' Use "+ Add rake" to create one, then assign coaches to it.' : ''}</div>`}</div>
      <div class="card"><h2>Coach health <small>${sel === 'all' ? 'all coaches' : sel === 'none' ? 'unassigned coaches' : esc((X.RK[sel] || {}).rake_no || '')}</small></h2>${healthBars(R, cl) || '<div class="empty">No coaches here.</div>'}</div>
      <div class="card"><div class="tw"><table class="stk"><tr><th>Coach</th>${ps.map(p => `<th class="n" title="${esc(p.name)}">${esc(p.code.replace(/_/g, ' '))}</th>`).join('')}</tr>
      ${cl.map(c => `<tr><td><b class="lnk" data-coach="${c.id}">${esc(c.coach_no)}</b><br><small>${c.ctype}</small></td>${ps.map(p => { if (!applies(p, c)) return '<td class="n" style="color:#bbb">·</td>'; const r = R.find(x => x.c.id === c.id && x.p.id === p.id); if (!r) return '<td></td>'; const u = urgency(r);
        const bg = r.st === 'crit' ? '#F6C4BE' : (r.st === 'warn' || u <= 2) ? '#FFE7B0' : r.st === 'ok' ? '#E2F1E8' : '#fff';
        return `<td class="n click" data-an="${c.id}|${p.id}" style="background:${bg};cursor:pointer" title="${esc(p.name)} · ${SL[r.st]}">${fN(p, r.l && r.l.v)}</td>`; }).join('')}</tr>`).join('')}</table></div>
      <div class="legend"><span><i style="background:#C9E6D4"></i>Normal</span><span><i style="background:#FFE7B0"></i>Watch, or forecast to cross a limit within 90 days</span><span><i style="background:#F6C4BE"></i>Outside critical limit</span><span>Column heads are parameter codes. Tap a value for its trend.</span></div></div>
      <div class="card"><h2>Recent jobs and who recorded them</h2><div class="tw"><table><tr><th>Date</th><th>Coach</th><th>Type</th><th>Work order</th><th>Recorded by</th><th>Values</th></tr>
      ${act.map(j => { const c = X.C[j.coach_id]; const n = D.measurements.filter(x => x.job_id === j.id); return `<tr><td>${fD(j.created_at)}</td><td>${esc(c ? c.coach_no : j.coach_id)}</td><td>${esc(j.job_type)}</td><td>${esc(j.work_order || '–')}</td><td>${esc(nm(j.created_by))}</td><td>${n.filter(x => x.phase === 'before').length} before / ${n.filter(x => x.phase === 'after').length} after${n.some(x => x.source === 'ocr') ? ' · OCR' : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">No jobs yet.</td></tr>'}</table></div></div>`;
    $('#prt').onclick = () => window.print();
    if ($('#rkaddb')) $('#rkaddb').onclick = () => rakeForm(null, $('#rkbox'));
    m.querySelectorAll('[data-rsel]').forEach(b => b.onclick = () => { const v = b.dataset.rsel; ui.rake = v === 'all' || v === 'none' ? v : +v; render(); });
    $('#csv').onclick = () => {
      const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      const lines = [['recorded_at', 'coach', 'type', 'job_type', 'work_order', 'parameter', 'unit', 'phase', 'value', 'baseline', 'status', 'source', 'recorded_by'].join(',')];
      D.measurements.forEach(x => { const c = X.C[x.coach_id], p = X.P[x.parameter_id], j = X.J[x.job_id]; if (!c || !p) return; lines.push([x.recorded_at, c.coach_no, c.ctype, j && j.job_type, j && j.work_order, p.name, p.unit, x.phase, x.value, p.baseline, DA.status(p, +x.value), x.source, nm(x.recorded_by)].map(q).join(',')); });
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })); a.download = 'depot-measurements-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
    };
  }

  /* ------------------------------------------------------------ ANALYZE (charts, baseline compare) ---- */
  function analyze(m) {
    const a = ui.an; if (!a.coach || !X.C[a.coach]) a.coach = D.coaches[0] && D.coaches[0].id;
    const coach = X.C[a.coach]; if (!coach) { m.innerHTML = '<div class="card empty">No coaches yet.</div>'; return; }
    const ps = D.parameters.filter(p => applies(p, coach)).sort((a, b) => a.sort - b.sort);
    if (a.mode !== 'fleet' && (!a.param || !ps.find(p => p.id === a.param))) a.param = ps[0] && ps[0].id;
    if (!a.param || !X.P[a.param]) a.param = D.parameters[0] && D.parameters[0].id;
    const jobs = D.jobs.filter(j => j.coach_id === coach.id).sort((x, y) => new Date(y.created_at) - new Date(x.created_at));
    if (!a.job || !jobs.find(j => j.id === a.job)) a.job = jobs[0] && jobs[0].id;
    const p = X.P[a.param];
    m.innerHTML = `<div class="ph"><div><h1>Charts</h1><p class="sub">Trend against limits, before vs after a job, and coach-to-coach comparison.</p></div></div>
      <div class="card"><div class="seg" id="amode">${[['trend', 'Trend'], ['job', 'Before / After'], ['fleet', 'Compare coaches']].map(([k, l]) => `<button data-k="${k}" class="${a.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="row">${a.mode !== 'fleet' ? `<div><label>Coach</label><select id="ac">${D.coaches.map(c => `<option value="${c.id}" ${c.id === a.coach ? 'selected' : ''}>${esc(c.coach_no)}</option>`).join('')}</select></div>` : ''}
      ${a.mode !== 'job' ? `<div><label>Parameter</label><select id="ap">${(a.mode === 'fleet' ? D.parameters : ps).map(q => `<option value="${q.id}" ${q.id === a.param ? 'selected' : ''}>${esc(q.name)}</option>`).join('')}</select></div>` :
        `<div><label>Job</label><select id="aj">${jobs.map(j => `<option value="${j.id}" ${j.id === a.job ? 'selected' : ''}>${fD(j.created_at)} · ${esc(j.job_type)}</option>`).join('')}</select></div>`}</div></div>
      <div id="abody"></div>`;
    $('#amode').onclick = e => { const b = e.target.closest('button'); if (b) { a.mode = b.dataset.k; killCharts(); analyze(m); } };
    if ($('#ac')) $('#ac').onchange = e => { a.coach = +e.target.value; killCharts(); analyze(m); };
    if ($('#ap')) $('#ap').onchange = e => { a.param = +e.target.value; killCharts(); analyze(m); };
    if ($('#aj')) $('#aj').onchange = e => { a.job = +e.target.value; killCharts(); analyze(m); };
    const body = $('#abody');
    if (a.mode === 'trend') trend(body, coach, p); else if (a.mode === 'job') jobCmp(body, coach, ps, a.job); else fleetCmp(body, p);
  }
  const limLine = (label, y, color, dash, x0, x1) => ({ label, data: [{ x: x0, y }, { x: x1, y }], borderColor: color, borderDash: dash, borderWidth: 1.5, pointRadius: 0, showLine: true, fill: false });
  function trend(body, coach, p) {
    if (!p || !applies(p, coach)) { body.innerHTML = '<div class="card empty">This parameter does not apply to this coach type.</div>'; return; }
    const s = series(coach, p), f = DA.cycleForecast(p, s), st = s.length ? DA.status(p, s[s.length - 1].v) : 'na';
    body.innerHTML = `<div class="card"><div class="ch"><h2>${esc(p.name)} <small>${esc(p.unit)}</small></h2><div class="acts">${pill(st)}</div></div>
      ${s.length ? `<div class="cv tall"><canvas id="tc"></canvas></div>` : '<div class="empty">No readings for this coach yet.</div>'}
      <div class="note">${f.ok ? `Between visits this value is <b>${f.dir}</b> by about <b>${Math.abs(f.rate30).toFixed(p.decimals + 1)} ${esc(p.unit)} per 30 days</b> (${f.cycles} cycles, ${f.conf} confidence). Expected today: ${fN(p, f.nowV)}.
        ${f.warnDays != null ? `Watch limit in ${dTxt(f.warnDays)}.` : ''} ${f.critDays != null ? `Critical limit in ${dTxt(f.critDays)}.` : ''}` : 'At least 3 visits are needed to estimate a degradation rate.'}</div></div>
      <div class="card"><h2>Readings</h2><div class="tw"><table><tr><th>Date</th><th>Phase</th><th class="n">Value</th><th class="n">vs baseline</th><th>Status</th></tr>${s.slice().reverse().slice(0, 30).map(q => `<tr><td>${fD(q.t)}</td><td>${q.phase}${q.src === 'ocr' ? ' · OCR' : ''}</td><td class="n">${fN(p, q.v)}</td><td class="n">${(q.v - p.baseline >= 0 ? '+' : '') + (q.v - p.baseline).toFixed(p.decimals)}</td><td>${pill(DA.status(p, q.v))}</td></tr>`).join('')}</table></div></div>`;
    if (!s.length) return;
    const x0 = s[0].t, x1 = Math.max(Date.now(), s[s.length - 1].t) + (f.ok ? 90 * DAY : 14 * DAY);
    const pt = ph => s.filter(q => q.phase === ph).map(q => ({ x: q.t, y: q.v }));
    const ds = [{ label: 'Before (as found)', data: pt('before'), borderColor: COL.warn, backgroundColor: COL.warn, showLine: false, pointRadius: 4 },
      { label: 'After maintenance', data: pt('after'), borderColor: COL.ok, backgroundColor: COL.ok, showLine: false, pointRadius: 4, pointStyle: 'triangle' },
      { label: 'Sequence', data: s.map(q => ({ x: q.t, y: q.v })), borderColor: 'rgba(0,63,165,.35)', borderWidth: 1.5, pointRadius: 0, showLine: true, fill: false },
      limLine('Baseline', p.baseline, COL.blue, [], x0, x1)];
    [['Watch limit', p.warn_min, COL.warn], ['Watch limit ', p.warn_max, COL.warn], ['Critical limit', p.crit_min, COL.crit], ['Critical limit ', p.crit_max, COL.crit]].forEach(([l, v, c]) => { if (v != null) ds.push(limLine(l, v, c, [6, 4], x0, x1)); });
    if (f.ok) { const last = s[s.length - 1]; ds.push({ label: 'Forecast', data: [{ x: last.t, y: last.v }, { x: x1, y: last.v + f.rate * (x1 - last.t) / DAY }], borderColor: '#7C3AED', borderDash: [2, 3], borderWidth: 2, pointRadius: 0, showLine: true, fill: false }); }
    const vals = ds.flatMap(d => d.data.map(q => q.y)); const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * .08 || 1;
    mk('tc', { type: 'scatter', data: { datasets: ds }, options: { scales: { x: { type: 'linear', min: x0 - 3 * DAY, max: x1, ticks: { maxTicksLimit: 6, callback: v => fD(v) } }, y: { min: lo - pad, max: hi + pad, title: { display: true, text: p.unit } } }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, filter: it => !/ $/.test(it.text) && it.text !== 'Sequence' } }, tooltip: { callbacks: { title: i => fD(i[0].parsed.x) } } } } });
  }
  function jobCmp(body, coach, ps, jobId) {
    const j = X.J[jobId]; if (!j) { body.innerHTML = '<div class="card empty">No jobs for this coach yet.</div>'; return; }
    const get = (p, ph) => { const x = D.measurements.find(m => m.job_id === j.id && m.parameter_id === p.id && m.phase === ph); return x ? +x.value : null; };
    const R = ps.map(p => ({ p, b: get(p, 'before'), a: get(p, 'after') })).filter(r => r.b != null || r.a != null);
    const used = (p, v) => v == null ? null : DA.deviation(p, v).used * 100;
    const meta = D.measurements.filter(x => x.job_id === j.id), by = (USERS.find(u => u.id === j.created_by) || {}).full_name || '';
    body.innerHTML = `<div class="card"><div class="ch"><h2>${esc(coach.coach_no)} · ${esc(j.job_type)} · ${fD(j.created_at)}</h2>
      <div class="acts noprint"><button class="btn sec sm" id="jrep">Print job report</button>${ME.role === 'admin' ? '<button class="btn dng sm" id="jdel">Delete job</button>' : ''}</div></div>
      ${R.length ? `<div class="cv tall"><canvas id="jc"></canvas></div><p class="sub" style="margin:6px 0 0">Bars show how far each value has moved from its baseline toward the critical limit (0% = at baseline, 100% = at critical limit). Shorter after-bars mean maintenance restored the value.</p>` : '<div class="empty">No values on this job.</div>'}</div>
      <div class="card"><div class="tw"><table><tr><th>Parameter</th><th class="n">Baseline</th><th class="n">Before</th><th class="n">After</th><th class="n">Recovery</th><th>Result</th></tr>${R.map(({ p, b, a }) => {
        const rec = (b != null && a != null && b !== p.baseline) ? (1 - Math.abs(a - p.baseline) / Math.abs(b - p.baseline)) * 100 : null;
        const sa = a != null ? DA.status(p, a) : 'na';
        const res = a == null ? 'After values missing' : sa !== 'ok' ? 'Still outside limits: re-check' : (rec != null && rec < 30 && b != null && DA.status(p, b) !== 'ok') ? 'Little improvement' : 'Restored';
        return `<tr><td>${esc(p.name)}</td><td class="n">${fN(p, p.baseline)}</td><td class="n">${fN(p, b)}</td><td class="n">${fN(p, a)}</td><td class="n">${rec == null ? '–' : Math.round(rec) + '%'}</td><td>${a == null ? '<span class="pill na">Pending</span>' : pill(sa)} <small>${res}</small></td></tr>`; }).join('')}</table></div></div>
      <div class="rep"><h2 style="text-align:center">Rajendra Nagar Coaching Complex, Patna · Danapur Division, East Central Railways</h2><h2 style="text-align:center">Coach Maintenance Job Report</h2>
        <table><tr><td>Coach</td><td><b>${esc(coach.coach_no)}</b> (${esc(coach.ctype)})</td><td>Job type</td><td>${esc(j.job_type)}</td></tr>
        <tr><td>Date</td><td>${fD(j.created_at)}</td><td>Work order</td><td>${esc(j.work_order || '–')}</td></tr>
        <tr><td>Odometer</td><td>${j.odometer_km != null ? esc(j.odometer_km) + ' km' : '–'}</td><td>Ambient</td><td>${j.ambient_c != null ? esc(j.ambient_c) + ' °C' : '–'}</td></tr>
        <tr><td>Recorded by</td><td>${esc(by || '–')}</td><td>Remarks</td><td>${esc((meta.find(x => x.remarks) || {}).remarks || '–')}</td></tr></table>
        <table style="margin-top:10px"><tr><th>Parameter</th><th>Unit</th><th>Baseline</th><th>Limits (watch / critical)</th><th>Before</th><th>After</th><th>Status after</th></tr>${R.map(({ p, b, a }) => `<tr><td>${esc(p.name)}</td><td>${esc(p.unit)}</td><td>${fN(p, p.baseline)}</td><td>${[p.warn_min, p.warn_max].map(v => fN(p, v)).join(' / ')} · ${[p.crit_min, p.crit_max].map(v => fN(p, v)).join(' / ')}</td><td>${fN(p, b)}</td><td>${fN(p, a)}</td><td>${a != null ? SL[DA.status(p, a)] : 'Pending'}</td></tr>`).join('')}</table>
        <div class="sig"><div>Technician</div><div>Supervisor (JE / SSE)</div><div>Sr. CDO, RNCC</div></div>
        <p style="font-size:11px;margin-top:10px">Limits shown are those configured in the portal at the time of printing.</p></div>`;
    $('#jrep').onclick = () => { document.body.classList.add('print-job'); window.print(); };
    if ($('#jdel')) $('#jdel').onclick = async () => { if (!confirm('Delete this job and all its readings? This cannot be undone.')) return; try { await Store.deleteJob(j.id); await reload(); killCharts(); toast('Job deleted'); analyze($('#shell')); } catch (e) { toast('Delete failed: ' + e.message); } };
    if (R.length) mk('jc', { type: 'bar', data: { labels: R.map(r => r.p.name.length > 22 ? r.p.name.slice(0, 21) + '…' : r.p.name), datasets: [{ label: 'Before', data: R.map(r => used(r.p, r.b)), backgroundColor: COL.warn }, { label: 'After', data: R.map(r => used(r.p, r.a)), backgroundColor: COL.ok }] }, options: { indexAxis: 'y', scales: { x: { min: 0, title: { display: true, text: '% of distance from baseline to critical limit' } } }, plugins: { legend: { position: 'bottom' } } } });
  }
  function fleetCmp(body, p) {
    const cs = D.coaches.filter(c => applies(p, c)), vals = cs.map(c => { const l = latest(c, p); return l ? l.v : null; });
    body.innerHTML = `<div class="card"><h2>${esc(p.name)} (${esc(p.unit)}) across coaches</h2>${cs.length ? '<div class="cv tall"><canvas id="fc"></canvas></div>' : '<div class="empty">No coaches of an applicable type.</div>'}</div>`;
    if (!cs.length) return;
    const line = (l, v, c, d) => ({ type: 'line', label: l, data: cs.map(() => v), borderColor: c, borderDash: d, pointRadius: 0, borderWidth: 1.5, fill: false });
    const ds = [{ type: 'bar', label: 'Latest value', data: vals, backgroundColor: cs.map((c, i) => vals[i] == null ? '#ccc' : COL[DA.status(p, vals[i])] || COL.blue) }, line('Baseline', p.baseline, COL.blue, [])];
    [['Watch', p.warn_min], ['Watch ', p.warn_max], ['Critical', p.crit_min], ['Critical ', p.crit_max]].forEach(([l, v]) => { if (v != null) ds.push(line(l.trim() + ' limit' + (l.endsWith(' ') ? ' ' : ''), v, l.startsWith('Watch') ? COL.warn : COL.crit, [6, 4])); });
    mk('fc', { data: { labels: cs.map(c => c.coach_no.replace('DEMO-', '')), datasets: ds }, options: { plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, filter: it => !/ $/.test(it.text) } } }, scales: { y: { title: { display: true, text: p.unit } } } } });
  }

  /* ------------------------------------------------------------ PREDICT ---- */
  function predict(m) {
    const R = rows().filter(r => r.l).sort((a, b) => urgency(a) - urgency(b) || ((a.f.critDays == null ? 1e9 : a.f.critDays) - (b.f.critDays == null ? 1e9 : b.f.critDays)));
    const flagged = R.filter(r => urgency(r) <= 3), unusual = R.filter(r => r.an);
    const due = D.coaches.filter(c => c.active !== false).map(c => { const sd = schedDue(c.id); const lefts = SORDER.map(k => sd[k].left).filter(v => v != null); return { c, sd, worst: lefts.length ? Math.min(...lefts) : -1e6 }; }).sort((a, b) => a.worst - b.worst);
    m.innerHTML = `<div class="ph"><div><h1>Forecast</h1><p class="sub">Forecasts use the rate each value degrades <i>between maintenance visits</i> (recent visits weigh more), projected from the latest reading to the watch and critical limits.</p></div></div>
      <div class="card"><h2>Preventive schedule <small>D1 trip/weekly · D2 monthly ±3 d · D3 half-yearly ±15 d. A higher D schedule also counts for the lower ones. Worst first.</small></h2>
      <div class="tw"><table><tr><th>Coach</th><th>D1</th><th>D2</th><th>D3</th></tr>${due.map(d => `<tr><td><b class="lnk" data-coach="${d.c.id}">${esc(d.c.coach_no)}</b><br><small>${esc(d.c.ctype)}</small></td>${SORDER.map(k => `<td>${schedCell(d.sd[k])}</td>`).join('')}</tr>`).join('') || '<tr><td colspan="4" class="empty">No coaches yet.</td></tr>'}</table></div>
      <p class="sub" style="margin:8px 0 0">Shop schedules (SS-I 18 months / 6 lakh km, SS-II 36 months / 12 lakh km, SS-III 72 months / 24 lakh km) are shown on each coach's page. Tap a coach name.</p></div>
      <div class="card"><h2>Condition-based forecast (${flagged.length} flagged)</h2>${flagged.length ? `<div class="tw"><table><tr><th>Priority</th><th>Coach</th><th>Parameter</th><th class="n">Latest</th><th class="n">Trend / 30 d</th><th class="n">To watch</th><th class="n">To critical</th><th>Conf.</th><th>Recommended action</th></tr>${flagged.map(r => { const u = urgency(r), f = r.f; return `<tr class="click" data-an="${r.c.id}|${r.p.id}"><td><span class="pill ${UCLS[u]}">${ULAB[u]}</span></td><td><b class="lnk" data-coach="${r.c.id}">${esc(r.c.coach_no)}</b></td><td>${esc(r.p.name)}</td><td class="n">${fN(r.p, r.l.v)} ${esc(r.p.unit)}</td><td class="n">${f.ok ? (f.rate30 >= 0 ? '+' : '') + f.rate30.toFixed(r.p.decimals + 1) : '–'}</td><td class="n">${f.ok ? dTxt(f.warnDays) : '–'}</td><td class="n">${f.ok ? dTxt(f.critDays) : '–'}</td><td>${f.ok ? f.conf : 'n/a'}</td><td>${esc(action(r))}</td></tr>`; }).join('')}</table></div>` : '<div class="empty">No parameter is forecast to cross a limit within 90 days.</div>'}
      <p class="sub" style="margin:8px 0 0">Forecasts are statistical estimates from recorded readings. They support, but do not replace, the maintenance schedule and limits in the approved manuals.</p></div>
      ${unusual.length ? `<div class="card"><h2>Unusual latest readings</h2><p class="sub">Latest as-found value is far off that coach's own trend. Possible sudden fault or a mis-keyed value.</p><div class="tw"><table><tr><th>Coach</th><th>Parameter</th><th class="n">Latest</th></tr>${unusual.map(r => `<tr class="click" data-an="${r.c.id}|${r.p.id}"><td>${esc(r.c.coach_no)}</td><td>${esc(r.p.name)}</td><td class="n">${fN(r.p, r.l.v)} ${esc(r.p.unit)}</td></tr>`).join('')}</table></div></div>` : ''}`;
  }

  /* ------------------------------------------------------------ RAKES & COMPLAINTS ---- */
  const CMP_CATS = ['Air conditioning', 'Door / gangway', 'Toilet / water', 'Lighting / electrical', 'Ride / bogie', 'Brakes', 'Pantograph / traction', 'Interior / seats', 'Cleanliness', 'Other'];
  const CST = { open: ['Open', 'warn'], in_progress: ['In progress', 'blue'], closed: ['Closed', 'ok'] };
  const rakeOf = c => (c && c.rake_id && X.RK[c.rake_id]) || null;
  const rakeCoaches = rid => D.coaches.filter(c => c.rake_id === rid).sort((a, b) => (a.position || 0) - (b.position || 0));
  const sevPill = s => `<span class="pill ${s === 'high' ? 'crit' : s === 'medium' ? 'warn' : 'na'}">${esc(s)}</span>`;
  const cstPill = s => `<span class="pill ${(CST[s] || ['', 'na'])[1]}">${esc((CST[s] || [s])[0])}</span>`;
  const openCmp = list => list.filter(x => x.status !== 'closed');
  function rakeStats(rk, R) {
    const cs = rakeCoaches(rk.id), hs = cs.map(c => health(c, R).score);
    const ids = new Set(cs.map(c => c.id)), js = D.jobs.filter(j => ids.has(j.coach_id)).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return { cs, avg: hs.length ? Math.round(hs.reduce((a, b) => a + b, 0) / hs.length) : null, min: hs.length ? Math.min(...hs) : null, last: js[0] || null, jobs: js,
      open: openCmp(D.complaints.filter(x => x.rake_id === rk.id || ids.has(x.coach_id))).length };
  }
  function complaintsHtml(list, showCoach) {
    if (!list.length) return '<div class="empty">No complaints recorded.</div>';
    return `<div class="tw"><table><tr><th>Reported</th>${showCoach ? '<th>Coach</th>' : ''}<th>Category</th><th>Complaint</th><th>Severity</th><th>Status</th><th></th></tr>${list.map(x => {
      const c = X.C[x.coach_id], by = userName(x.reported_by);
      const acts = x.status === 'open' ? `<button class="btn sec sm" data-cact="progress" data-cid="${x.id}">Start</button> <button class="btn sm" data-cact="close" data-cid="${x.id}">Close</button>`
        : x.status === 'in_progress' ? `<button class="btn sm" data-cact="close" data-cid="${x.id}">Close</button>` : `<button class="btn sec sm" data-cact="reopen" data-cid="${x.id}">Reopen</button>`;
      return `<tr><td>${fD(x.reported_at)}<br><small>${esc(by)}</small></td>${showCoach ? `<td>${c ? `<b class="lnk" data-coach="${c.id}">${esc(c.coach_no)}</b>` : '<small>Whole rake</small>'}</td>` : ''}<td>${esc(x.category)}</td>
        <td style="white-space:normal;min-width:180px">${esc(x.description)}${x.status === 'closed' ? `<br><small>Closed ${x.closed_at ? fD(x.closed_at) : ''}${x.resolution ? ': ' + esc(x.resolution) : ''}</small>` : ''}</td><td>${sevPill(x.severity)}</td><td>${cstPill(x.status)}</td>
        <td style="white-space:nowrap">${acts}${ME.role === 'admin' ? ` <button class="btn dng sm" data-cact="del" data-cid="${x.id}">Delete</button>` : ''}</td></tr>`; }).join('')}</table></div>`;
  }
  function complaintForm(coachOpts, fixedCoach) {
    return `<form id="cmf" class="noprint" style="margin-top:12px;border-top:1px solid var(--line2);padding-top:10px"><h3 style="margin-top:0">Log a complaint</h3>
      <div class="row">${fixedCoach ? '' : `<div><label>Coach</label><select id="cmc"><option value="">Whole rake</option>${coachOpts.map(c => `<option value="${c.id}">${esc(c.coach_no)} (${esc(c.ctype)})</option>`).join('')}</select></div>`}
        <div><label>Category</label><select id="cmk">${CMP_CATS.map(t => `<option>${t}</option>`).join('')}</select></div>
        <div><label>Severity</label><select id="cms"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></div></div>
      <label>Description</label><textarea id="cmd" rows="2" maxlength="500" required></textarea><button class="btn" style="margin-top:8px" id="cmg">Add complaint</button></form>`;
  }
  function bindComplaintForm(root, rakeId, fixedCoach) {
    const f = root.querySelector('#cmf'); if (!f) return;
    f.onsubmit = async e => {
      e.preventDefault(); const d = $('#cmd', f).value.trim(); if (!d) return toast('Describe the complaint.');
      const coachId = fixedCoach || ($('#cmc', f) && $('#cmc', f).value ? +$('#cmc', f).value : null);
      try { await Store.addComplaint({ rake_id: rakeId || (coachId && X.C[coachId] ? X.C[coachId].rake_id : null) || null, coach_id: coachId, category: $('#cmk', f).value, severity: $('#cms', f).value, description: d }); await reload(); toast('Complaint logged'); render(); } catch (er) { toast('Failed: ' + er.message); }
    };
  }
  async function complaintAction(act, id) {
    try {
      if (act === 'progress') await Store.updateComplaint(id, { status: 'in_progress' });
      else if (act === 'reopen') await Store.updateComplaint(id, { status: 'open', closed_at: null, resolution: null });
      else if (act === 'close') { const r = prompt('What was done to resolve it? (optional)'); if (r === null) return; await Store.updateComplaint(id, { status: 'closed', closed_at: new Date().toISOString(), resolution: r.trim() || null }); }
      else if (act === 'del') { if (!confirm('Delete this complaint permanently?')) return; await Store.deleteComplaint(id); }
      await reload(); render();
    } catch (er) { toast('Failed: ' + er.message); }
  }
  const v2note = () => `<div class="note warn"><b>Rakes and complaints are not set up yet.</b> ${ME.role === 'admin' ? 'Run <code>depot/schema_v2.sql</code> in the Supabase SQL Editor, then reload this page.' : 'Ask your admin to enable them.'}</div>`;

  /* add or edit a rake (admin) */
  function rakeForm(id, box) {
    const r = id ? X.RK[id] : { rake_no: '', train_nos: '', service: '', from_station: '', to_station: '', via: '', formation: '', built: '', inducted_on: '', notes: '' };
    const f = (k, l, ph, type) => `<div><label>${l}</label><input data-r="${k}" ${type ? `type="${type}"` : ''} maxlength="120" value="${esc(r[k] == null ? '' : r[k])}" placeholder="${ph || ''}"></div>`;
    box.innerHTML = `<div class="note" style="margin-top:12px"><b>${id ? 'Edit rake' : 'New rake'}</b>
      <div class="row">${f('rake_no', 'Rake name / number *', 'e.g. Rake #84')}${f('train_nos', 'Train number(s)', '22347/22348')}${f('service', 'Service', 'Patna - Howrah Vande Bharat Express')}</div>
      <div class="row">${f('from_station', 'From', 'Patna Jn')}${f('to_station', 'To', 'Howrah Jn')}${f('via', 'Via', 'Varanasi')}</div>
      <div class="row">${f('formation', 'Number of cars', '8', 'number')}${f('built', 'Built', 'ICF Perambur, Feb 2025')}${f('inducted_on', 'Inducted on', '', 'date')}</div>
      <label>Notes</label><textarea data-r="notes" rows="2" maxlength="400">${esc(r.notes || '')}</textarea>
      <div class="row" style="margin-top:10px"><button class="btn" id="rks">${id ? 'Save rake' : 'Add rake'}</button><button class="btn sec" id="rkc">Cancel</button></div></div>`;
    $('#rkc', box).onclick = () => box.innerHTML = '';
    $('#rks', box).onclick = async () => {
      const row = {}; box.querySelectorAll('[data-r]').forEach(i => { const v = i.value.trim(); row[i.dataset.r] = v === '' ? null : v; });
      if (!row.rake_no) return toast('Enter a rake name or number.');
      if (D.rakes.some(x => x.id !== id && x.rake_no.toLowerCase() === row.rake_no.toLowerCase())) return toast('A rake with that name already exists.');
      if (row.formation != null) row.formation = +row.formation;
      if (id) row.id = id;
      try { await Store.saveRake(row); await reload(); toast(id ? 'Rake saved' : 'Rake added'); render(); } catch (er) { toast('Save failed: ' + er.message); }
    };
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  async function removeRake(id) {
    const r = X.RK[id]; if (!r) return;
    const n = D.coaches.filter(c => c.rake_id === id).length;
    if (!confirm(`Remove rake "${r.rake_no}"?\n\nIts ${n} coach(es) are kept but become unassigned. Complaints stay on record.\n\nContinue?`)) return;
    try { await Store.deleteRake(id); if (ui.rake === id) ui.rake = 'all'; await reload(); toast('Rake removed'); if (view === 'rake') go(ui.back && ui.back !== 'rake' ? ui.back : 'monitor'); else render(); } catch (er) { toast('Remove failed: ' + er.message); }
  }

  /* rake page: route, consist, schedules, maintenance and complaints */
  function rakeView(m) {
    const rk = X.RK[ui.rakeId];
    if (!rk) { m.innerHTML = '<div class="card empty">Rake not found. It may have been removed.</div>'; return; }
    const R = rows(), S = rakeStats(rk, R), cs = S.cs, ids = new Set(cs.map(c => c.id));
    const cmps = D.complaints.filter(x => x.rake_id === rk.id || ids.has(x.coach_id)).sort((a, b) => (a.status === 'closed') - (b.status === 'closed') || new Date(b.reported_at) - new Date(a.reported_at));
    const back = ui.back && ui.back !== 'rake' ? ui.back : 'monitor';
    const stops = [rk.from_station, rk.via, rk.to_station].filter(Boolean);
    const attn = R.filter(r => ids.has(r.c.id) && r.l && urgency(r) <= 2).sort((a, b) => urgency(a) - urgency(b)).slice(0, 12);
    const spare = D.coaches.filter(c => !c.rake_id && c.active !== false);
    const ac = n => n.rake_id === rk.id;
    m.innerHTML = `<div class="ph"><div><h1>${esc(rk.rake_no)}</h1><p class="sub">${esc([rk.train_nos, rk.service].filter(Boolean).join(' · ') || 'Vande Bharat rake')}</p></div>
      <div class="acts noprint"><button class="btn sec sm" data-back="${back}">&larr; Back</button>${ME.role === 'admin' ? '<button class="btn sec sm" id="rkedit">Edit rake</button><button class="btn dng sm" data-rdel="' + rk.id + '">Remove</button>' : ''}<button class="btn sec sm" id="rkprint">Print</button></div></div>
      <div id="rkbox"></div>
      <div class="strip">
        <div class="sc ${S.avg == null ? '' : hCls(S.avg)}"><b>${S.avg == null ? '–' : S.avg}</b><span>Average health${S.min != null && S.min < S.avg ? ' · worst coach ' + S.min : ''}</span></div>
        <div class="sc"><b>${cs.length}${rk.formation ? '<small style="font-size:15px;color:var(--mut)"> / ' + rk.formation + '</small>' : ''}</b><span>Coaches assigned</span></div>
        <div class="sc ${S.open ? 'warn' : 'ok'}"><b>${S.open}</b><span>Open complaints</span></div>
        <div class="sc"><b style="font-size:19px;line-height:1.5">${S.last ? fD(S.last.created_at) : 'None'}</b><span>${S.last ? 'Last maintenance · ' + esc(S.last.job_type) : 'No maintenance recorded'}</span></div></div>
      <div class="card"><h2>Route and service</h2>
        ${stops.length ? `<div class="route">${stops.map((s, i) => `<span class="stop ${i === 0 || i === stops.length - 1 ? 'end' : ''}">${esc(s)}</span>${i < stops.length - 1 ? '<span class="leg"></span>' : ''}`).join('')}</div>` : '<p class="sub">No route entered yet.</p>'}
        <table><tbody><tr><td>From &rarr; To</td><td>${esc(rk.from_station || '–')} &rarr; ${esc(rk.to_station || '–')}${rk.via ? ' via ' + esc(rk.via) : ''}</td></tr>
          <tr><td>Train number(s)</td><td>${esc(rk.train_nos || '–')}</td></tr><tr><td>Formation</td><td>${rk.formation ? rk.formation + '-car' : '–'}</td></tr>
          <tr><td>Built</td><td>${esc(rk.built || '–')}</td></tr><tr><td>Inducted on</td><td>${rk.inducted_on ? fD(rk.inducted_on) : '–'}</td></tr>
          <tr><td>Notes</td><td style="white-space:normal">${esc(rk.notes || '–')}</td></tr></tbody></table></div>
      <div class="card"><div class="ch"><h2>Coaches in this rake <small>${cs.length} assigned, in running order</small></h2>${ME.role === 'admin' && spare.length ? `<div class="acts noprint"><select id="rkadd" style="min-height:34px;width:auto"><option value="">Add coach…</option>${spare.map(c => `<option value="${c.id}">${esc(c.coach_no)} (${esc(c.ctype)})</option>`).join('')}</select></div>` : ''}</div>
        ${cs.length ? `<div class="tw"><table class="stk"><tr><th>Coach no.</th><th>Pos.</th><th>Type</th><th class="n">Health</th><th>Last maintenance</th><th class="n">Attention</th><th class="n">Complaints</th>${ME.role === 'admin' ? '<th></th>' : ''}</tr>${cs.map(c => {
          const h = health(c, R), js = D.jobs.filter(j => j.coach_id === c.id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)), oc = openCmp(D.complaints.filter(x => x.coach_id === c.id)).length;
          return `<tr><td><b class="lnk" data-coach="${c.id}">${esc(c.coach_no)}</b></td><td>${c.position || '–'}${c.rake && c.rake_id ? '<br><small>' + esc(c.rake) + '</small>' : ''}</td><td>${esc(c.ctype)}</td><td class="n"><span class="hs ${hCls(h.score)}">${h.score}</span></td><td>${js[0] ? fD(js[0].created_at) + '<br><small>' + esc(js[0].job_type) + '</small>' : '<small>none</small>'}</td><td class="n">${R.filter(r => r.c.id === c.id && r.l && urgency(r) <= 2).length}</td><td class="n">${oc}</td>${ME.role === 'admin' ? `<td><button class="btn sec sm" data-unrake="${c.id}">Remove from rake</button></td>` : ''}</tr>`; }).join('')}</table></div>` : '<div class="empty">No coaches assigned yet. An admin can add coaches here, or choose a rake when adding or editing a coach in Setup.</div>'}</div>
      ${cs.length ? `<div class="card"><h2>Maintenance schedule status <small>D1 trip/weekly · D2 monthly ±3 d · D3 half-yearly ±15 d</small></h2><div class="tw"><table class="stk"><tr><th>Coach</th><th>D1</th><th>D2</th><th>D3</th></tr>${cs.map(c => { const sd = schedDue(c.id); return `<tr><td><b class="lnk" data-coach="${c.id}">${esc(c.coach_no)}</b></td>${SORDER.map(k => `<td>${schedCell(sd[k])}</td>`).join('')}</tr>`; }).join('')}</table></div></div>` : ''}
      <div class="grid g2">
        <div class="card"><h2>Parameters needing attention</h2>${attn.length ? `<div class="tw"><table><tr><th>Coach</th><th>Parameter</th><th class="n">Latest</th><th>Status</th></tr>${attn.map(r => `<tr class="click" data-an="${r.c.id}|${r.p.id}"><td><b>${esc(r.c.coach_no)}</b></td><td>${esc(r.p.name)}</td><td class="n">${fN(r.p, r.l.v)} ${esc(r.p.unit)}</td><td>${r.st === 'ok' ? '<span class="pill warn">Forecast</span>' : pill(r.st)}</td></tr>`).join('')}</table></div>` : '<div class="empty">Every parameter on this rake is within limits and none is forecast to cross one within 90 days.</div>'}</div>
        <div class="card"><h2>Recent maintenance on this rake</h2>${S.jobs.length ? `<div class="tw"><table><tr><th>Date</th><th>Coach</th><th>Type</th><th>By</th></tr>${S.jobs.slice(0, 12).map(j => `<tr><td>${fD(j.created_at)}</td><td><b class="lnk" data-coach="${j.coach_id}">${esc((X.C[j.coach_id] || {}).coach_no || j.coach_id)}</b></td><td>${esc(j.job_type)}</td><td>${esc(userName(j.created_by))}</td></tr>`).join('')}</table></div>` : '<div class="empty">No maintenance recorded on this rake yet.</div>'}</div></div>
      <div class="card"><h2>Complaints <small>${openCmp(cmps).length} open · ${cmps.length} total</small></h2>${complaintsHtml(cmps, true)}${complaintForm(cs, false)}</div>`;
    const bk = $('[data-back]'); if (bk) bk.onclick = () => go(bk.dataset.back);
    $('#rkprint').onclick = () => window.print();
    if ($('#rkedit')) $('#rkedit').onclick = () => rakeForm(rk.id, $('#rkbox'));
    if ($('#rkadd')) $('#rkadd').onchange = async e => { if (!e.target.value) return; try { await Store.setCoachRake(+e.target.value, rk.id); await reload(); toast('Coach added to rake'); render(); } catch (er) { toast('Failed: ' + er.message); } };
    m.querySelectorAll('[data-unrake]').forEach(b => b.onclick = async () => { try { await Store.setCoachRake(+b.dataset.unrake, null); await reload(); toast('Coach removed from rake'); render(); } catch (er) { toast('Failed: ' + er.message); } });
    bindComplaintForm(m, rk.id, null);
  }

  /* ------------------------------------------------------------ COACH PROFILE ---- */
  const TYPE_DESC = { DTC: 'Driving trailer coach (driver cab)', MC: 'Motor coach (traction)', TC: 'Trailer coach (pantograph)', NDTC: 'Non-driving trailer coach' };
  const userName = id => { const u = USERS.find(u => u.id === id); return u ? (u.full_name || u.email || 'user') : (id === 'demo' ? 'Demo data' : id ? 'User ' + String(id).slice(0, 6) : '–'); };
  const ago = t => { const d = Math.floor((Date.now() - t) / DAY); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; };
  function coachView(m) {
    const c = X.C[ui.coachId];
    if (!c) { m.innerHTML = '<div class="card empty">Coach not found.</div>'; return; }
    const R = rows().filter(r => r.c.id === c.id), H = health(c, R.map(r => r));
    const jobs = D.jobs.filter(j => j.coach_id === c.id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const last = jobs[0], first = jobs[jobs.length - 1], meas = D.measurements.filter(x => x.coach_id === c.id);
    const lastT = last ? +new Date(last.created_at) : null;
    const odo = (jobs.find(j => j.odometer_km != null) || {}).odometer_km;
    const attn = R.filter(r => r.l && urgency(r) <= 2).sort((a, b) => urgency(a) - urgency(b));
    const sd = schedDue(c.id), nx = SORDER.map(k => Object.assign({ k }, sd[k])).filter(x => x.last != null).sort((a, b) => a.left - b.left)[0];
    // schedule summary: every maintenance type done on this coach
    const types = {}; jobs.forEach(j => { const t = types[j.job_type] = types[j.job_type] || { n: 0, last: 0 }; t.n++; t.last = Math.max(t.last, +new Date(j.created_at)); });
    const order = MAINT_TYPES.concat(Object.keys(types).filter(t => !MAINT_TYPES.includes(t)));
    const jobStat = j => { const ms = meas.filter(x => x.job_id === j.id); const w = ms.filter(x => x.phase === 'after').reduce((s, x) => DA.worst(s, DA.status(X.P[x.parameter_id] || {}, +x.value)), 'na'); return { b: ms.filter(x => x.phase === 'before').length, a: ms.filter(x => x.phase === 'after').length, w, oc: ms.some(x => x.source === 'ocr') }; };
    const back = ui.back && ui.back !== 'coach' ? ui.back : 'home';
    m.innerHTML = `<div class="ph"><div><h1>${esc(c.coach_no)} <span class="pill ${hCls(H.score)}" style="vertical-align:3px">${H.score >= 85 ? 'Good' : H.score >= 60 ? 'Watch' : 'Attention'}</span></h1>
        <p class="sub">${esc(c.ctype)} · ${esc(TYPE_DESC[c.ctype] || '')}${rakeOf(c) ? ' · Rake <b class="lnk" data-rake="' + c.rake_id + '">' + esc(rakeOf(c).rake_no) + '</b>' : ''}${c.rake ? ' · ' + esc(c.rake) : ''}${c.active === false ? ' · <b>inactive</b>' : ''}</p></div>
      <div class="acts noprint"><button class="btn sec sm" data-back="${back}">&larr; Back</button>${canEnter() ? '<button class="btn sm" id="center">Enter values</button>' : ''}<button class="btn sec sm" id="cprint">Print</button></div></div>
      <div class="strip">
        <div class="sc ${hCls(H.score)}"><b>${H.score}</b><span>Health score / 100</span></div>
        <div class="sc"><b style="font-size:19px;line-height:1.5">${last ? fD(lastT) : 'None'}</b><span>${last ? esc(last.job_type) + ' · ' + ago(lastT) : 'No maintenance recorded'}</span></div>
        <div class="sc ${attn.length ? 'warn' : 'ok'}"><b>${attn.length}</b><span>Items needing attention</span></div>
        <div class="sc ${nx && nx.left < -nx.S.tol ? 'crit' : ''}"><b style="font-size:19px;line-height:1.5">${!nx ? 'No D1/D2/D3 record' : nx.left < -nx.S.tol ? 'Overdue ' + Math.ceil(-nx.left) + ' d' : nx.left < 0 ? 'Due now' : 'In ' + Math.ceil(nx.left) + ' d'}</b><span>${nx ? 'Next ' + nx.k + ' · ' + fD(nx.last + nx.S.days * DAY) : 'Next scheduled maintenance'}</span></div></div>
      <div class="grid g2">
        <div class="card"><h2>Coach details</h2><table><tbody>
          <tr><td>Coach number</td><td><b>${esc(c.coach_no)}</b></td></tr><tr><td>Type</td><td>${esc(c.ctype)} · ${esc(TYPE_DESC[c.ctype] || '')}</td></tr>
          <tr><td>Rake / position</td><td>${esc(c.rake || '–')}${c.position ? ' · position ' + c.position : ''}</td></tr>
          <tr><td>Status</td><td>${c.active === false ? 'Inactive' : 'In service'}</td></tr>
          <tr><td>Latest odometer</td><td>${odo != null ? Number(odo).toLocaleString('en-IN') + ' km' : '–'}</td></tr>
          <tr><td>Maintenance jobs on record</td><td>${jobs.length}${first ? ' · since ' + fD(first.created_at) : ''}</td></tr>
          <tr><td>Readings on record</td><td>${meas.length} across ${R.filter(r => r.l).length} of ${R.length} parameters</td></tr>
          <tr><td>Last recorded by</td><td>${last ? esc(userName(last.created_by)) : '–'}</td></tr></tbody></table></div>
        <div class="card"><h2>Needs attention</h2>${attn.length ? `<div class="tw"><table><tr><th>Parameter</th><th class="n">Latest</th><th>Status</th><th>Advice</th></tr>${attn.map(r => `<tr class="click" data-an="${c.id}|${r.p.id}"><td>${esc(r.p.name)}</td><td class="n">${fN(r.p, r.l.v)} ${esc(r.p.unit)}</td><td>${r.st === 'ok' ? '<span class="pill warn">Forecast</span>' : pill(r.st)}</td><td>${esc(action(r))}</td></tr>`).join('')}</table></div>` : '<div class="empty">All parameters are within limits and none is forecast to cross a limit within 90 days.</div>'}</div></div>
      <div class="card"><h2>All parameters <small>latest reading against baseline and limits; tap a row for its trend</small></h2><div class="tw"><table><tr><th>Parameter</th><th class="n">Latest</th><th>Measured</th><th class="n">Baseline</th><th class="n">Change</th><th>Status</th><th class="n">Trend / 30 d</th><th class="n">To watch</th><th class="n">To critical</th><th class="n">Readings</th></tr>
        ${R.sort((a, b) => (a.p.sort || 0) - (b.p.sort || 0)).map(r => { const p = r.p, f = r.f, n = series(c, p).length; return `<tr class="click" data-an="${c.id}|${p.id}"><td>${esc(p.name)}<br><small>${esc(p.category)}</small></td><td class="n">${r.l ? fN(p, r.l.v) + ' ' + esc(p.unit) : '–'}</td><td>${r.l ? fD(r.l.t) + '<br><small>' + r.l.phase + '</small>' : '–'}</td><td class="n">${fN(p, p.baseline)}</td><td class="n">${r.l ? (r.l.v - p.baseline >= 0 ? '+' : '') + (r.l.v - p.baseline).toFixed(p.decimals) : '–'}</td><td>${pill(r.st)}</td><td class="n">${f.ok ? (f.rate30 >= 0 ? '+' : '') + f.rate30.toFixed(p.decimals + 1) : '–'}</td><td class="n">${f.ok ? dTxt(f.warnDays) : '–'}</td><td class="n">${f.ok ? dTxt(f.critDays) : '–'}</td><td class="n">${n}</td></tr>`; }).join('')}</table></div></div>
      <div class="grid g2">
        <div class="card"><h2>Maintenance schedule done <small>by type</small></h2><div class="tw"><table><tr><th>Type</th><th>Interval</th><th class="n">Times done</th><th>Last done</th><th>Since</th><th>Next due</th></tr>
          ${order.map(t => { const x = types[t]; return `<tr><td><b>${esc(t)}</b></td><td>${SCHED[t] ? esc(SCHED[t].label) : '<small>no fixed interval</small>'}</td><td class="n">${x ? x.n : 0}</td><td>${x ? fD(x.last) : '<span style="color:var(--mut)">never</span>'}</td><td>${x ? ago(x.last) : '–'}</td><td>${SCHED[t] ? schedCell(sd[t]).split('<br>')[0] : '–'}</td></tr>`; }).join('')}</table></div></div>
        <div class="card"><h2>Out-of-limit readings per visit</h2>${jobs.length ? '<div class="cv"><canvas id="cvc"></canvas></div><p class="sub" style="margin:6px 0 0">As found vs after maintenance, last 12 visits.</p>' : '<div class="empty">No visits yet.</div>'}</div></div>
      <div class="card"><h2>Maintenance history <small>${jobs.length} job(s), newest first</small></h2>${jobs.length ? `<div class="tw"><table><tr><th>Date</th><th>Type</th><th>Work order</th><th class="n">Odometer</th><th class="n">Ambient</th><th>Recorded by</th><th>Readings</th><th>Result</th><th></th></tr>
        ${jobs.map(j => { const s = jobStat(j); return `<tr><td>${fD(j.created_at)}</td><td><b>${esc(j.job_type)}</b></td><td>${esc(j.work_order || '–')}</td><td class="n">${j.odometer_km != null ? Number(j.odometer_km).toLocaleString('en-IN') : '–'}</td><td class="n">${j.ambient_c != null ? esc(j.ambient_c) + ' °C' : '–'}</td><td>${esc(userName(j.created_by))}</td><td>${s.b} before / ${s.a} after${s.oc ? ' · OCR' : ''}</td><td>${s.a ? pill(s.w) : '<span class="pill na">After pending</span>'}</td><td><button class="btn sec sm" data-job="${j.id}">Report</button></td></tr>`; }).join('')}</table></div>` : '<div class="empty">No maintenance has been recorded for this coach yet.</div>'}</div>
      <div class="card"><h2>Complaints <small>${openCmp(D.complaints.filter(x => x.coach_id === c.id)).length} open</small></h2>${complaintsHtml(D.complaints.filter(x => x.coach_id === c.id).sort((a, b) => (a.status === 'closed') - (b.status === 'closed') || new Date(b.reported_at) - new Date(a.reported_at)), false)}${Store.v2 ? complaintForm([], c.id) : v2note()}</div>`;
    bindComplaintForm(m, c.rake_id, c.id);
    const bk = $('[data-back]'); if (bk) bk.onclick = () => go(bk.dataset.back);
    if ($('#center')) $('#center').onclick = () => { enterState.coach = c.id; enterState.phase = 'before'; go('enter'); };
    $('#cprint').onclick = () => window.print();
    m.querySelectorAll('[data-job]').forEach(b => b.onclick = () => { Object.assign(ui.an, { mode: 'job', coach: c.id, job: +b.dataset.job }); go('analyze'); });
    if (jobs.length) {
      const js = jobs.slice(0, 12).reverse(), cntBad = (j, ph) => meas.filter(x => x.job_id === j.id && x.phase === ph && DA.status(X.P[x.parameter_id] || {}, +x.value) !== 'ok').length;
      mk('cvc', { type: 'bar', data: { labels: js.map(j => fD(j.created_at)), datasets: [{ label: 'As found', data: js.map(j => cntBad(j, 'before')), backgroundColor: COL.warn }, { label: 'After maintenance', data: js.map(j => cntBad(j, 'after')), backgroundColor: COL.ok }] }, options: { plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: 'readings outside limits' } } } } });
    }
  }

  /* ------------------------------------------------------------ SETUP (admin) ---- */
  function aiPill(m, on) { const p = m.querySelector('#aipill'); if (p) { p.textContent = on ? 'ON' : 'OFF'; p.className = 'pill ' + (on ? 'blue' : 'warn'); } }
  async function aiFlagInit(m) {
    const cb = m.querySelector('#aiflag'); if (!cb) return; const r = await Store.getSetting('coach_ai');
    if (!r.ok) { const p = m.querySelector('#aipill'); p.textContent = 'setup needed'; p.className = 'pill warn'; m.querySelector('#ainote').innerHTML = '<small>Run <b>depot/schema_v3.sql</b> once in the Supabase SQL Editor, then reload this page.</small>'; return; }
    const on = !(r.value && r.value.enabled === false); cb.checked = on; cb.disabled = false; aiPill(m, on);
  }
  function setup(m) {
    if (ME.role !== 'admin') { m.innerHTML = '<div class="card empty">Admins only.</div>'; return; }
    const pend = USERS.filter(u => !u.approved);
    m.innerHTML = `<div class="ph"><div><h1>Settings</h1><p class="sub">Users, coaches and the baseline/limit values used everywhere in the portal.</p></div></div>
      <div class="card"><h2>Users ${pend.length ? `<span class="pill warn">${pend.length} awaiting approval</span>` : ''}</h2><div class="tw"><table><tr><th>Name</th><th>Emp. ID</th><th>Role</th><th>Approved</th></tr>${USERS.map(u => `<tr><td>${esc(u.full_name || '(no name)')}<br><small>${esc(u.email || '')}</small></td><td>${esc(u.employee_id || '')}</td>
        <td><select data-u="${esc(u.id)}" data-f="role" ${u.id === ME.id ? 'disabled' : ''}>${['staff', 'officer', 'admin'].map(r => `<option ${u.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></td>
        <td><input type="checkbox" style="width:22px;min-height:22px" data-u="${esc(u.id)}" data-f="approved" ${u.approved ? 'checked' : ''} ${u.id === ME.id ? 'disabled' : ''}></td></tr>`).join('')}</table></div></div>
      <div class="card"><h2>Coach 3D assistant <span class="pill" id="aipill">…</span></h2><p class="sub">The Hindi language switch, AI tutor, deep dive, listen, quiz and guided tour on the Coach 3D page. When it is off they are hidden from visitors and the AI service refuses requests, so no Sarvam credits are used (the change can take up to 30 seconds to reach the AI service). The collapsible panels on the Coach 3D page stay.</p>
        <label style="display:flex;gap:8px;align-items:center;font-size:13px;font-weight:600"><input type="checkbox" id="aiflag" style="width:22px;min-height:22px" disabled> Show the assistant on Coach 3D</label><div id="ainote" style="margin-top:6px"></div></div>
      <div class="card"><h2>Coaches</h2><div class="tw"><table><tr><th>Coach no.</th><th>Type</th><th>Rake</th><th>Active</th><th></th></tr>${D.coaches.map(c => `<tr class="click" data-ce="${c.id}"><td>${esc(c.coach_no)}</td><td>${c.ctype}</td><td>${rakeOf(c) ? '<b>' + esc(rakeOf(c).rake_no) + '</b>' + (c.rake ? '<br><small>' + esc(c.rake) + '</small>' : '') : esc(c.rake || '')}</td><td><input type="checkbox" style="width:22px;min-height:22px" data-cid="${c.id}" ${c.active !== false ? 'checked' : ''}></td><td><button class="btn dng sm" data-del="${c.id}">Remove</button></td></tr>`).join('')}</table></div>
        <div id="ce"></div>
        <form id="cf" class="row" style="align-items:flex-end;margin-top:8px"><div><label>New coach number</label><input id="cn" required maxlength="30"></div><div><label>Type</label><select id="ct"><option>DTC</option><option>MC</option><option>TC</option><option>NDTC</option></select></div>${Store.v2 ? `<div><label>Rake</label><select id="crk"><option value="">No rake</option>${D.rakes.map(r => `<option value="${r.id}">${esc(r.rake_no)}</option>`).join('')}</select></div>` : ''}<div><label>Position label</label><input id="cr" maxlength="40" placeholder="e.g. C3"></div><button class="btn">Add coach</button></form></div>
      <div class="card"><div class="ch"><h2>Parameters, baselines and limits</h2><div class="acts"><button class="btn sm" id="padd">+ Add parameter</button></div></div><p class="sub">Tap a row to edit. Values shipped as defaults are illustrative; set them from your approved maintenance manuals.</p><div id="pe"></div><div class="tw"><table><tr><th>Parameter</th><th class="n">Baseline</th><th class="n">Watch min</th><th class="n">Watch max</th><th class="n">Crit min</th><th class="n">Crit max</th></tr>${D.parameters.slice().sort((a, b) => a.sort - b.sort).map(p => `<tr class="click" data-pe="${p.id}"><td>${esc(p.name)} <small>(${esc(p.unit)} · ${(p.applies || []).join('/')})</small></td><td class="n">${fN(p, p.baseline)}</td><td class="n">${fN(p, p.warn_min)}</td><td class="n">${fN(p, p.warn_max)}</td><td class="n">${fN(p, p.crit_min)}</td><td class="n">${fN(p, p.crit_max)}</td></tr>`).join('')}</table></div></div>
      ${!Store.live ? '<div class="card"><button class="btn sec" id="rst">Reset demo data</button></div>' : ''}`;
    aiFlagInit(m);
    m.onchange = async e => {
      const t = e.target;
      try {
        if (t.id === 'aiflag') { await Store.setSetting('coach_ai', { enabled: t.checked }); aiPill(m, t.checked); toast(t.checked ? 'Assistant turned ON' : 'Assistant turned OFF: hidden on Coach 3D'); return; }
        if (t.dataset.u) { await Store.setUser(t.dataset.u, { [t.dataset.f]: t.dataset.f === 'approved' ? t.checked : t.value }); USERS = await Store.users(); toast('Saved'); }
        else if (t.dataset.cid) { await Store.saveCoach({ id: +t.dataset.cid, active: t.checked }); await reload(); toast('Saved'); }
      } catch (er) { toast('Failed: ' + er.message); }
    };
    m.onclick = async e => {
      const ed = e.target.closest('[data-ce]'); if (ed && !e.target.closest('input,button')) { editCoach(+ed.dataset.ce); return; }
      const b = e.target.closest('[data-del]'); if (!b) return;
      const c = X.C[+b.dataset.del]; if (!c) return;
      const nj = D.jobs.filter(j => j.coach_id === c.id).length, nm = D.measurements.filter(x => x.coach_id === c.id).length;
      if (!confirm(`Remove coach ${c.coach_no}?\n\nThis also permanently deletes its ${nj} job(s) and ${nm} reading(s).\n` + (nj ? 'To keep the history, untick "Active" instead.\n' : '') + '\nContinue?')) return;
      try { await Store.deleteCoach(c.id); await reload(); toast('Coach removed'); setup(m); } catch (er) { toast('Remove failed: ' + er.message); }
    };
    $('#cf').onsubmit = async e => { e.preventDefault(); try { await Store.saveCoach({ coach_no: $('#cn').value.trim(), ctype: $('#ct').value, rake: $('#cr').value.trim() || null, position: D.coaches.length + 1, ...(Store.v2 && $('#crk') && $('#crk').value ? { rake_id: +$('#crk').value } : {}) }); await reload(); toast('Coach added'); setup(m); } catch (er) { toast('Failed: ' + er.message); } };
    $('#padd').onclick = () => editParam(null);
    if ($('#rst')) $('#rst').onclick = async () => { if (confirm('Reset demo data?')) { Store.resetDemo(); await reload(); setup(m); } };
  }
  function editCoach(id) {
    const c = X.C[id], box = $('#ce'); if (!c || !box) return;
    box.innerHTML = `<div class="note" style="margin-top:10px"><b>Edit coach ${esc(c.coach_no)}</b>
      <div class="row"><div><label>Coach number</label><input data-c="coach_no" maxlength="30" value="${esc(c.coach_no)}"></div>
        <div><label>Type</label><select data-c="ctype">${['DTC', 'MC', 'TC', 'NDTC'].map(t => `<option ${c.ctype === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        ${Store.v2 ? `<div><label>Rake</label><select data-c="rake_id"><option value="">No rake</option>${D.rakes.map(r => `<option value="${r.id}" ${c.rake_id === r.id ? 'selected' : ''}>${esc(r.rake_no)}</option>`).join('')}</select></div>` : ''}
        <div><label>Position label</label><input data-c="rake" maxlength="60" value="${esc(c.rake || '')}" placeholder="e.g. C3"></div></div>
      <p class="sub" style="margin:6px 0 0">Readings stay with the coach when you rename it. Changing the type hides parameters that do not apply to the new type.</p>
      <div class="row" style="margin-top:10px"><button class="btn" id="csv2">Save changes</button><button class="btn sec" id="ccl">Cancel</button></div></div>`;
    $('#ccl').onclick = () => box.innerHTML = '';
    $('#csv2').onclick = async () => {
      const row = { id: c.id }; box.querySelectorAll('[data-c]').forEach(i => row[i.dataset.c] = i.value.trim());
      if (!row.coach_no) return toast('Enter the coach number.');
      if (D.coaches.some(x => x.id !== c.id && x.coach_no.toLowerCase() === row.coach_no.toLowerCase())) return toast('Another coach already has that number.');
      row.rake = row.rake || null; if ('rake_id' in row) row.rake_id = row.rake_id ? +row.rake_id : null;
      try { await Store.saveCoach(row); await reload(); toast('Coach updated'); setup($('#shell')); } catch (er) { toast('Save failed: ' + er.message); }
    };
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  /* add (id = null) or edit a parameter: name, unit, category, coach types, baseline and all four limits */
  function editParam(id) {
    const box = $('#pe'); if (!box) return;
    const isNew = id == null, p = isNew ? { name: '', code: '', unit: '', category: '', applies: ['DTC', 'MC', 'TC', 'NDTC'], baseline: '', warn_min: null, warn_max: null, crit_min: null, crit_max: null, decimals: 1, sort: (D.parameters.reduce((a, q) => Math.max(a, q.sort || 0), 0) + 10) } : X.P[id];
    if (!p) return;
    const num = (k, l, extra) => `<div><label>${l}</label><input data-k="${k}" type="number" step="any" inputmode="decimal" value="${p[k] == null ? '' : esc(p[k])}" ${extra || ''}></div>`;
    const cats = [...new Set(D.parameters.map(q => q.category))];
    box.innerHTML = `<div class="note" style="margin-top:12px"><b>${isNew ? 'New parameter' : 'Edit: ' + esc(p.name)}</b>
      <div class="row"><div><label>Name</label><input data-t="name" maxlength="80" value="${esc(p.name)}" placeholder="e.g. Brake disc thickness"></div>
        <div><label>Code ${isNew ? '(a-z, 0-9, _)' : '(fixed)'}</label><input data-t="code" maxlength="30" value="${esc(p.code)}" ${isNew ? 'placeholder="brake_disc"' : 'disabled'}></div>
        <div><label>Unit</label><input data-t="unit" maxlength="12" value="${esc(p.unit)}" placeholder="mm"></div>
        <div><label>Category</label><input data-t="category" list="catl" maxlength="40" value="${esc(p.category)}" placeholder="Brakes"><datalist id="catl">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div></div>
      <label>Applies to coach types</label><div class="chips" id="pap">${['DTC', 'MC', 'TC', 'NDTC'].map(t => `<label style="display:flex;align-items:center;gap:6px;margin:0;font-weight:500"><input type="checkbox" style="width:20px;min-height:20px" data-ap="${t}" ${(p.applies || []).includes(t) ? 'checked' : ''}>${t}</label>`).join('')}</div>
      <div class="row">${num('baseline', 'Baseline (new / ideal value)')}${num('warn_min', 'Watch below')}${num('warn_max', 'Watch above')}${num('crit_min', 'Critical below')}${num('crit_max', 'Critical above')}${num('decimals', 'Decimals', 'min="0" max="4" step="1"')}</div>
      <p class="sub" style="margin:6px 0 0">Leave a limit empty if it does not apply. Example: wheel diameter only has "below" limits.</p>
      <div class="row" style="margin-top:10px"><button class="btn" id="psv">${isNew ? 'Add parameter' : 'Save changes'}</button>${isNew ? '' : '<button class="btn dng" id="pdl">Delete parameter</button>'}<button class="btn sec" id="pcl">Cancel</button></div></div>`;
    $('#pcl').onclick = () => box.innerHTML = '';
    if ($('#pdl')) $('#pdl').onclick = async () => {
      const n = D.measurements.filter(x => x.parameter_id === p.id).length;
      if (!confirm(`Delete "${p.name}"?\n\nThis also permanently deletes its ${n} reading(s) on all coaches.\n\nContinue?`)) return;
      try { await Store.deleteParam(p.id); await reload(); toast('Parameter deleted'); setup($('#shell')); } catch (er) { toast('Delete failed: ' + er.message); }
    };
    $('#psv').onclick = async () => {
      const row = { }; box.querySelectorAll('[data-k]').forEach(i => row[i.dataset.k] = i.value === '' ? null : +i.value);
      box.querySelectorAll('[data-t]').forEach(i => { if (!i.disabled) row[i.dataset.t] = i.value.trim(); });
      row.applies = [...box.querySelectorAll('[data-ap]')].filter(i => i.checked).map(i => i.dataset.ap);
      const name = row.name != null ? row.name : p.name, code = isNew ? row.code : p.code;
      if (!name) return toast('Enter a name.');
      if (isNew) { if (!/^[a-z][a-z0-9_]{1,29}$/.test(code)) return toast('Code: lowercase letters, digits and _, starting with a letter.'); if (D.parameters.some(q => q.code === code)) return toast('That code already exists.'); }
      if (!(row.category || p.category)) return toast('Enter a category.');
      if (!row.applies.length) return toast('Pick at least one coach type.');
      if (row.baseline == null) return toast('Baseline is required.');
      const b = row.baseline, wmin = row.warn_min, wmax = row.warn_max, cmin = row.crit_min, cmax = row.crit_max;
      if ([wmin, cmin].some(v => v != null && v > b) || [wmax, cmax].some(v => v != null && v < b)) return toast('"Below" limits must not exceed the baseline, and "above" limits must not be under it.');
      if ((wmin != null && cmin != null && cmin > wmin) || (wmax != null && cmax != null && cmax < wmax)) return toast('Critical limits must lie beyond the watch limits.');
      if (wmin == null && wmax == null && cmin == null && cmax == null) return toast('Set at least one limit.');
      if (row.decimals == null) row.decimals = 1;
      if (isNew) row.sort = p.sort; else row.id = p.id;
      try { await Store.saveParam(row); await reload(); toast(isNew ? 'Parameter added' : 'Saved'); setup($('#shell')); } catch (er) { toast('Save failed: ' + er.message); }
    };
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ------------------------------------------------------------ boot ---- */
  document.addEventListener('click', e => {
    const n = e.target.closest('#nav button, .task[data-v]'); if (n) return go(n.dataset.v);
    const rd = e.target.closest('[data-rdel]'); if (rd) { removeRake(+rd.dataset.rdel); return; }
    const ca = e.target.closest('[data-cact]'); if (ca) { complaintAction(ca.dataset.cact, +ca.dataset.cid); return; }
    const co = e.target.closest('[data-coach]'); if (co) { ui.coachId = +co.dataset.coach; if (view !== 'coach') ui.back = view; return go('coach'); }
    const rkl = e.target.closest('[data-rake]'); if (rkl) { ui.rakeId = +rkl.dataset.rake; if (view !== 'rake') ui.back = view; return go('rake'); }
    const an = e.target.closest('[data-an]'); if (an) { const [c, p] = an.dataset.an.split('|').map(Number); Object.assign(ui.an, { mode: 'trend', coach: c, param: p }); return go('analyze'); }
    const pe = e.target.closest('[data-pe]'); if (pe) editParam(+pe.dataset.pe);
  });
  $('#who').style.cursor = 'pointer'; $('#who').onclick = account; window.addEventListener('afterprint', () => document.body.classList.remove('print-job'));
  $('#out').onclick = async () => { await Store.signOut(); location.href = 'index.html'; };
  (async function () {
    try {
      ME = await Store.profile();
      if (!ME) return location.replace('index.html');
      $('#who').innerHTML = esc(ME.full_name || ME.email || 'User') + ' · ' + esc(ME.role) + (Store.live ? '' : ' · DEMO');
      if (!Store.live) $('#who').classList.add('demo');
      if (!ME.approved) { $('#nav').style.display = 'none'; $('#shell').style.padding = '80px 12px'; $('#shell').innerHTML = '<div class="card"><h1>Awaiting approval</h1><p class="sub">Your account is created but an admin has not approved it yet. Ask your depot admin, then refresh this page.</p></div>'; return; }
      await reload();
      if (ME.role !== 'staff') { try { USERS = await Store.users(); } catch (e) { USERS = []; } }
      nav(); render();
    } catch (e) { console.error(e); $('#shell').innerHTML = `<div class="card"><div class="note crit"><b>Could not load data.</b> ${esc(e.message || e)}<br>If this says a table was not found, run <code>depot/schema.sql</code> in the Supabase SQL Editor.</div><a class="btn sec" href="index.html">Back to login</a></div>`; }
  })();
})();
