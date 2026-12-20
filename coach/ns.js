/* Neutral-section / 110 V DC viewer: core (state, time model, Diagram A, sidebar, shared widgets).
   Facts live in nsdata.js; component drawings in nsfig.js; Diagrams B-G in nsviews.js. */
(function (root) {
  'use strict';
  const D = root.NSD, FG = root.NSF;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f1 = n => (Math.round(n * 10) / 10).toFixed(1);
  const TAU = Math.PI * 2;

  const st = {
    open: false, mode: 'motoring', gen: 'gen1', view: 'schem', tab: 'overview', node: null,
    t: 0, playing: false, speed: D.TIMELINE.speedDef, dead: 'overlap', pair: '14', selBU: 0, brake: false, failVcb: false, ensSel: null,
    params: { lead: D.TIMELINE.openLead, lag: D.TIMELINE.closeLag, ramp: D.TIMELINE.rampSec, restart: D.TIMELINE.restartSec },
    auxNS: false, angle: 120, loadFilter: null, el: null
  };
  const reduced = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const NEUTRAL_VIEWS = ['timeline', 'wayside', 'ens'];

  /* ───────────── colour domain per node ───────────── */
  const DOM = {};
  ['OHE', 'NEUTRAL', 'PANTO', 'VCB', 'XFMR', 'TRACTION_WINDINGS', 'AUX_WINDING'].forEach(i => DOM[i] = 'hv');
  ['LINE_CONV', 'DC_LINK', 'INVERTER', 'MOTORS', 'ACU'].forEach(i => DOM[i] = 'conv');
  ['AC415_BUS', 'COOLING', 'RMPU', 'WATER_PUMP', 'MAIN_COMPRESSOR'].forEach(i => DOM[i] = 'ac415');
  ['DC110_BN', 'BATTERY', 'CHARGER', 'TCMS', 'AUX_COMPRESSOR', 'BRAKE_ECU', 'DOORS', 'LIGHTS', 'CCTV_PIS', 'VENT'].forEach(i => DOM[i] = 'dc');
  ['CHOPPER', 'CHOPPER_RES'].forEach(i => DOM[i] = 'brk');
  const SHORT = { XFMR: 'Transformer', TRACTION_WINDINGS: '4 traction windings', AUX_WINDING: '2 aux. windings', VCB: 'VCB + earth sw.', INVERTER: 'Traction inverter', ACU: 'Aux. converter', AC415_BUS: '415 V 3-ph bus', DC110_BN: '110 V DC BN bus', CHOPPER: 'Brake chopper', CHOPPER_RES: 'Chopper resistor', LINE_CONV: 'Line converter', MOTORS: 'Traction motors', DC_LINK: 'DC link 1800 V', NEUTRAL: 'Neutral section', OHE: '25 kV OHE', BATTERY: 'Battery', CHARGER: 'Battery charger', PANTO: 'Pantograph', COOLING: 'Cooling, oil pump', RMPU: 'RMPU, cab AC', WATER_PUMP: 'Toilet water pump', MAIN_COMPRESSOR: 'Main compressor', TCMS: 'TCMS control', AUX_COMPRESSOR: 'Aux. compressor', BRAKE_ECU: 'Brake ECU, anti-skid', DOORS: 'Doors', LIGHTS: 'Lights', CCTV_PIS: 'CCTV, PAPIS', VENT: 'Vent. blowers' };

  const TSHORT = { TCMS: 'TCMS', AUX_COMPRESSOR: 'Aux. comp.', BRAKE_ECU: 'Brake ECU', CCTV_PIS: 'CCTV, PAPIS', VENT: 'Vent. blowers', COOLING: 'Cooling, oil pump', WATER_PUMP: 'Toilet water pump' };
  /* ───────────── badges and fact lines ───────────── */
  const BCLS = { 'SSB': 'ssb', 'ACTM': 'actm', 'GENERAL': 'gen', 'T18-PROP': 'prop', 'T18-CM': 'prop' };
  function badge(t) {
    if (t.k === 'NF') return '<span class="nsb nsb-nf" tabindex="0" data-tip="nf">? Not found</span>';
    if (t.k === 'GENERAL') return '<span class="nsb nsb-gen" tabindex="0" data-tip="src:GENERAL">GENERAL</span>';
    const s = D.SOURCES[t.id]; const lab = (s ? s.short : t.id) + (t.loc ? ' ' + t.loc : '');
    return `<span class="nsb nsb-${BCLS[t.id] || 'oth'}" tabindex="0" data-tip="src:${esc(t.id)}" data-loc="${esc(t.loc || '')}">${esc(lab)}</span>`;
  }
  const badges = tags => tags.map(badge).join('');
  const factHtml = f => `<div class="nsf${f.tags.some(t => t.k === 'NF') ? ' nf' : ''}"><span class="nsft">${esc(f.text)}</span> ${badges(f.tags)}</div>`;
  const factsHtml = fs => fs.map(factHtml).join('');

  function tipHtml(key, loc) {
    if (key === 'nf') return '<b>Not found</b><br>No supplied source states this. It is shown as missing and is never guessed.';
    if (key.indexOf('src:') === 0) {
      const id = key.slice(4), s = D.SOURCES[id]; if (!s) return esc(id);
      return `<b>${esc(id)}${loc ? ' · ' + esc(loc) : ''}</b><br>${esc(s.name)}${s.url ? `<br><span class="u">${esc(s.url)}</span>` : ''}<br><i>${esc(s.note)}</i>`;
    }
    return '';
  }

  /* ───────────── time model (all numbers illustrative [GENERAL]) ───────────── */
  const cache = { k: '', m: null };
  function deadLen() { return D.TIMELINE.deadLen[st.dead === 'ptfe' ? 'ptfe' : 'overlap']; }
  function raisedBUs() { return st.pair === '14' ? [0, 3] : [1, 2]; }
  function M() {
    const P = st.params, k = [st.speed, st.pair, st.dead, P.lead, P.lag, P.ramp, P.restart].join('|');
    if (cache.k === k) return cache.m;
    const T = D.TIMELINE, v = st.speed / 3.6, L = deadLen(), raised = raisedBUs();
    const bu = [0, 1, 2, 3].map(i => {
      const tc = D.COACHES.find(c => c.bu === i && c.type === 'TC'), p = 24 * tc.i + 12;
      const enter = p / v, exit = (p + L) / v, open = (p - P.lead) / v, close = (p + L + P.lag) / v;
      return { i, raised: raised.includes(i), p, enter, exit, open, ramp: open - P.ramp, close, restartEnd: close + P.restart };
    });
    const tBoard = -T.boardM / v;
    const m = { v, L, bu, tBoard, t0: tBoard - 1.5, t1: Math.max.apply(null, bu.map(b => b.restartEnd)) + 2, transit: (T.trainLength + L) / v };
    cache.k = k; cache.m = m; return m;
  }
  function clampT() { const m = M(); st.t = Math.min(m.t1, Math.max(m.t0, st.t)); if (!M().bu[st.selBU].raised) st.selBU = raisedBUs()[0]; }
  /* phase of one BU at time t */
  function phaseOf(b, t) {
    if (!b.raised) return 'hatch';
    if (t < b.ramp) return 'normal';
    if (t < b.open) return 'ramp';
    if (t < b.enter) return 'lead';
    if (t < b.exit) return 'dead';
    if (t < b.close) return 'lag';
    if (t < b.restartEnd) return 'restart';
    return 'normal';
  }
  const PH_LABEL = { normal: 'Normal running, 25 kV present', ramp: 'Tractive effort ramping to zero', lead: 'VCB open, pantograph still on the live wire', dead: 'Pantograph inside the dead section', lag: 'Pantograph past the section, VCB still open', restart: 'Restart: DC link recharging, 415 V returning', hatch: 'Pantograph down in this pair' };
  function stepAt(b, t) {
    const m = M();
    if (t < m.tBoard) return 1; if (t < b.ramp) return 2; if (t < b.open) return 3; if (t < b.enter) return 4;
    if (t < b.exit) return 5; if (t < b.close) return 7; if (t < b.restartEnd) return 8; return 0;
  }
  function stepStart(stepId, b) {
    const m = M(); b = b || m.bu[st.selBU];
    return ({ 1: m.t0, 2: m.tBoard, 3: b.ramp, 4: b.open, 5: b.enter, 6: b.enter, 7: b.exit, 8: b.close })[stepId];
  }
  /* what the diagram should show now */
  function current() {
    const S = D.STATES, Fw = D.FLOW;
    if (st.mode !== 'neutral') return { key: st.mode, states: S[st.mode], flow: Fw[st.mode], open: false, label: D.MODES[st.mode].title, step: 0 };
    clampT();
    const m = M(), b = m.bu[st.selBU], ph = phaseOf(b, st.t);
    const map = { normal: 'motoring', ramp: 'ns_ramp', lead: 'ns_lead', dead: 'ns_dead', lag: 'ns_lag', restart: 'ns_restart' };
    let key = map[ph], open = ph === 'lead' || ph === 'dead' || ph === 'lag';
    let states = S[key], flow = Fw[key], label = PH_LABEL[ph];
    if (st.brake) {
      if (open) { states = Object.assign({}, states, D.BRAKE_OVERRIDE); flow = Object.assign({}, flow, Fw.brake_ns); label = 'Chopper (rheostatic) braking, no OHE connection'; }
      else { states = S.regenerating; flow = Fw.regenerating; label = 'Regenerating (VCB closed)'; }
    }
    if (open && st.gen === 'later') { states = Object.assign({}, states); D.LATER_NF.forEach(id => states[id] = 'nf'); }
    return { key, ph, states, flow, open, label, step: stepAt(b, st.t) };
  }

  /* ───────────── Diagram A: single-line power schematic of one basic unit ───────────── */
  const CW = 108, CH = 78;
  const POS = { OHE: [72, 8], PANTO: [218, 8], VCB: [364, 8], NEUTRAL: [510, 8], TRACTION_WINDINGS: [218, 104], XFMR: [364, 104], AUX_WINDING: [510, 104], ACU: [656, 104], AC415_BUS: [802, 104], DC110_BN: [802, 194], LINE_CONV: [218, 288], DC_LINK: [364, 288], INVERTER: [510, 288], MOTORS: [656, 288], CHOPPER: [364, 384], CHOPPER_RES: [510, 384], CHARGER: [510, 512], BATTERY: [656, 512] };
  const T415 = ['COOLING', 'RMPU', 'WATER_PUMP', 'MAIN_COMPRESSOR'], T110 = ['TCMS', 'AUX_COMPRESSOR', 'BRAKE_ECU', 'DOORS', 'LIGHTS', 'CCTV_PIS', 'VENT'];
  const ROUTE = {
    e1: [[180, 47], [218, 47]], e2: [[326, 47], [364, 47]], e3: [[418, 86], [418, 104]], e18: [[364, 143], [326, 143]], e19: [[472, 143], [510, 143]],
    e4: [[272, 182], [272, 288]], e5: [[326, 327], [364, 327]], e6: [[472, 327], [510, 327]], e7: [[618, 327], [656, 327]], e8: [[418, 366], [418, 384]], e9: [[472, 423], [510, 423]],
    e10: [[618, 143], [656, 143]], e11: [[764, 143], [802, 143]], e12: [[710, 182], [710, 233], [802, 233]],
    e13: [[856, 272], [856, 496], [564, 496], [564, 512]], e14: [[618, 551], [656, 551]], e16: [[710, 512], [710, 496], [856, 496], [856, 272]],
    e15: [[856, 496], [938, 496], [938, 502]], e17: [[910, 143], [944, 143]]
  };
  const KIND_OF = {}; D.EDGES.forEach(e => KIND_OF[e.id] = e.kind);

  function edgeSvg(id, flow, opt) {
    const f = flow[id] || 'n', pts = ROUTE[id]; if (!pts) return '';
    const kind = KIND_OF[id], d = 'M' + pts.map(p => p.join(' ')).join('L');
    if (f === 'n') return `<g class="ed dead"><path class="eb" d="${d}"/></g>`;
    const mk = f === 'f' ? `marker-end="url(#mk-${kind})"` : `marker-start="url(#mk-${kind})"`;
    return `<g class="ed k-${kind} ${f === 'r' ? 'rev' : 'fwd'}"><path class="eb" d="${d}" ${mk}/><path class="ef" d="${d}"/></g>`;
  }

  function card(id, states, o) {
    const n = D.NODE_BY_ID[id], s = states[id] || 'na', ns = D.NODE_STATES[s], p = POS[id];
    return `<g class="nd s-${s} d-${DOM[id]}${st.node === id ? ' sel' : ''}" data-node="${id}" tabindex="${o && o.mini ? -1 : 0}" role="button" aria-label="${esc(n.label)}: ${ns.label} in this mode" transform="translate(${p[0]},${p[1]})">
      <rect class="cb" width="${CW}" height="${CH}" rx="5"/><g class="fig" transform="translate(4,3) scale(.84)">${FG.fig(n.fig, s)}</g>
      <text class="lb" x="${CW / 2}" y="66" text-anchor="middle">${esc(SHORT[id] || n.label)}</text><text class="sl" x="${CW / 2}" y="75.5" text-anchor="middle">${ns.icon} ${ns.label}</text></g>`;
  }
  function tile(id, x, y, w, states, o) {
    const n = D.NODE_BY_ID[id], s = states[id] || 'na', ns = D.NODE_STATES[s];
    return `<g class="nd tl s-${s} d-${DOM[id]}${st.node === id ? ' sel' : ''}" data-node="${id}" tabindex="${o && o.mini ? -1 : 0}" role="button" aria-label="${esc(n.label)}: ${ns.label} in this mode" transform="translate(${x},${y})">
      <rect class="cb" width="${w}" height="34" rx="4"/><g class="fig" transform="translate(3,6) scale(.3)">${FG.fig(n.fig, s)}</g>
      <text class="lb sm" x="42" y="14">${esc(TSHORT[id] || SHORT[id] || n.label)}</text><text class="sl" x="42" y="26">${ns.icon} ${s === 'battery' ? 'battery' : s === 'restart' ? 'starting' : ns.label}</text></g>`;
  }

  function schematic(cur, o) {
    o = o || {}; const S = cur.states, F = cur.flow;
    const lane = (y, h, t, i) => `<rect class="lane l${i % 2}" x="0" y="${y}" width="1100" height="${h}"/><text class="lanelab" transform="translate(13 ${y + h / 2}) rotate(-90)" text-anchor="middle">${t}</text>`;
    let s = `<svg class="nssvg${o.mini ? ' mini' : ''}" viewBox="0 0 1100 644" role="img" aria-label="Single-line power schematic of one basic unit, ${esc(cur.label)}" preserveAspectRatio="xMidYMid meet">${FG.defs()}`;
    s += lane(0, 94, 'TC roof', 0) + lane(94, 190, 'TC underframe', 1) + lane(284, 186, 'MC ×2 per BU', 0) + lane(470, 174, 'DTC / NDTC', 1);
    /* LTC bracket: 2 LTC per MC, each drives the 2 motors of one bogie */
    s += `<rect class="ltc" x="206" y="278" width="434" height="196" rx="9"/><text class="ltct" x="660" y="408">LTC (dashed box): 2 per MC.</text><text class="ltct" x="660" y="421">Each LTC drives the 2 motors</text><text class="ltct" x="660" y="434">of one bogie; 4 motors per MC.</text><text class="ltct" x="660" y="447">Chopper + resistor sit with the LTC.</text>`;
    /* 415 V and 110 V load containers */
    s += `<rect class="cont" x="944" y="100" width="146" height="180" rx="6"/><text class="conttl" x="952" y="114">415 V loads</text>`;
    s += `<rect class="cont" x="786" y="500" width="304" height="140" rx="6"/><text class="conttl" x="794" y="514">110 V DC loads (control, safety, passenger)</text>`;
    /* edges under cards */
    s += Object.keys(ROUTE).map(id => edgeSvg(id, F, o)).join('');
    /* 415 V trunk and 110 V trunk visual rails */
    Object.keys(POS).forEach(id => s += card(id, S, o));
    T415.forEach((id, i) => s += tile(id, 952, 120 + i * 38, 130, S, o));
    T110.forEach((id, i) => s += tile(id, 794 + (i % 3) * 100, 520 + Math.floor(i / 3) * 38, 94, S, o));
    /* battery bidirectional cue */
    const bs = S.BATTERY; const bd = bs === 'battery' ? '▲ discharging' : bs === 'live' ? '▼ charging' : '';
    if (bd && !o.mini) s += `<text class="bat" x="710" y="604" text-anchor="middle">${bd}</text>`;
    if (!o.mini) {
      s += `<text class="note" x="72" y="620">${(st.gen === 'later' && cur.open) ? 'Later rakes: in-section behaviour only partly documented, shown as ? (Not found).' : 'Component figures are schematic illustrations of the kind of device, not scale drawings [GENERAL].'}</text>`;
      s += `<text class="note" x="72" y="634">The 110 V BN bus is fed from the TC auxiliary converter and the battery, never from the motor coach [T18-PROP, SSB].</text>`;
    }
    return s + '</svg>';
  }

  function legend() {
    const k = (cls, t) => `<span class="lg"><i class="sw ${cls}"></i>${t}</span>`;
    const ss = Object.keys(D.NODE_STATES).filter(x => x !== 'na').map(x => `<span class="lg"><b>${D.NODE_STATES[x].icon}</b> ${D.NODE_STATES[x].label}</span>`).join('');
    return `<div class="nsleg">${ss}<span class="sep"></span>${k('k-ac25kv', '25 kV')}${k('k-ac_secondary', 'secondary')}${k('k-dc_link', 'DC link / motor')}${k('k-ac415', '415 V')}${k('k-dc110', '110 V DC')}${k('k-braking', 'braking')}${k('dead', 'dead / no flow')}<span class="lg"><b>▶</b> arrowhead = direction of energy</span></div>`;
  }

  /* ───────────── swimlane (Diagram C core, also the mini version in the timebar) ───────────── */
  function swim(W, H, o) {
    o = o || {}; const m = M(), mini = !!o.mini;
    const x0 = mini ? 34 : 104, x1 = W - 10, top = mini ? 4 : 22, bot = mini ? 14 : 24, rh = (H - top - bot) / 4, gap = mini ? 3 : 8;
    const sx = t => x0 + (t - m.t0) / (m.t1 - m.t0) * (x1 - x0);
    let s = `<svg class="nsswim${mini ? ' mini' : ''}" viewBox="0 0 ${W} ${H}" data-x0="${x0}" data-x1="${x1}" data-w="${W}" role="img" aria-label="Per basic unit neutral-section timeline" preserveAspectRatio="xMidYMid meet">${FG.defs()}`;
    const stp = (m.t1 - m.t0) > 30 ? 5 : 2;
    for (let t = Math.ceil(m.t0 / stp) * stp; t <= m.t1; t += stp) s += `<line class="grid" x1="${sx(t)}" y1="${top}" x2="${sx(t)}" y2="${H - bot}"/><text class="axt" x="${sx(t)}" y="${H - (mini ? 3 : 8)}" text-anchor="middle">${t}${mini ? '' : ' s'}</text>`;
    m.bu.forEach((b, i) => {
      const y = top + i * rh, h = rh - gap, seg = (a, c, cls, lab) => { const xa = sx(Math.max(a, m.t0)), xc = sx(Math.min(c, m.t1)); if (xc <= xa) return ''; const w = xc - xa, L = !mini && lab ? [].concat(lab).find(q => q.length * 5.6 + 8 < w) : null; return `<rect class="bd ${cls}" x="${xa}" y="${y}" width="${w}" height="${h}"/>` + (L ? `<text class="bdt" x="${(xa + xc) / 2}" y="${y + h * (cls === 'dead' ? .38 : .5) + 4}" text-anchor="middle">${L}</text>` : ''); };
      s += `<text class="rowl${st.selBU === i ? ' sel' : ''}" data-bu="${i}" x="${mini ? 4 : 10}" y="${y + h / 2 + 4}">${mini ? 'B' + (i + 1) : 'BU' + (i + 1)}</text>`;
      if (!b.raised) {
        s += `<rect class="bd hatch" x="${x0}" y="${y}" width="${x1 - x0}" height="${h}"/>` + (mini ? '' : `<text class="bdt" x="${(x0 + x1) / 2}" y="${y + h / 2 + 4}" text-anchor="middle">pantograph down in this pair; how this BU is fed and sequenced: Not found</text>`);
        return;
      }
      s += seg(m.t0, b.ramp, 'ok', 'VCB closed, traction available') + seg(b.ramp, b.open, 'ramp', ['ramp to 0', 'ramp']) + seg(b.open, b.close, 'dead', ['VCB open · 25 kV isolated · 415 V off · 110 V on battery', 'VCB open · 25 kV isolated', 'VCB open']) + seg(b.close, b.restartEnd, 'rst', ['restart: DC link, ACU, 415 V', 'restart']) + seg(b.restartEnd, m.t1, 'ok', '');
      s += `<rect class="bd under" x="${sx(b.enter)}" y="${y + h * .62}" width="${Math.max(1, sx(b.exit) - sx(b.enter))}" height="${h * .38}"/>`;
      if (!mini) s += `<text class="mkr" x="${sx(b.open)}" y="${y - 1}" text-anchor="middle">▼</text><text class="mkr" x="${sx(b.close)}" y="${y + h + 9}" text-anchor="middle">▲</text>`;
    });
    if (!mini) s += `<line class="brd" x1="${sx(m.tBoard)}" y1="${top - 6}" x2="${sx(m.tBoard)}" y2="${H - bot}"/><text class="axt" x="${sx(m.tBoard)}" y="${top - 9}" text-anchor="middle">250 m board: press ENS</text>`;
    s += `<line class="tcur" x1="${sx(st.t)}" y1="${top - 2}" x2="${sx(st.t)}" y2="${H - bot + 2}"/><rect class="hit" x="${x0}" y="0" width="${x1 - x0}" height="${H}" data-swim="1"/>`;
    return s + '</svg>';
  }

  /* ───────────── shared timebar (neutral mode) ───────────── */
  function timebarHtml() {
    const m = M(), pairBtn = (v, t) => `<button data-pair="${v}" class="${st.pair === v ? 'on' : ''}" aria-pressed="${st.pair === v}">${t}</button>`;
    const buBtn = i => `<button data-bu="${i}" class="${st.selBU === i ? 'on' : ''}" ${m.bu[i].raised ? '' : 'disabled title="Pantograph down in this pair"'} aria-pressed="${st.selBU === i}">BU${i + 1}${m.bu[i].raised ? '' : ' ▨'}</button>`;
    return `<div class="tb1"><button id="nsPlay" aria-label="${st.playing ? 'Pause' : 'Play'}">${st.playing ? '❚❚ Pause' : '▶ Play'}</button><button id="nsRew" aria-label="Back to start">⏮</button>
      <input type="range" id="nsT" min="${m.t0.toFixed(2)}" max="${m.t1.toFixed(2)}" step="0.05" value="${st.t.toFixed(2)}" aria-label="Scrub through the neutral-section sequence"><b id="nsTv" class="mono"></b></div>
    <div class="tbrow"><div class="tb2"><div class="tbg"><span class="tbl">Show BU</span>${[0, 1, 2, 3].map(buBtn).join('')}</div>
      <div class="tbg"><span class="tbl">Pantographs up</span>${pairBtn('14', '1 &amp; 4')}${pairBtn('23', '2 &amp; 3')}</div>
      <div class="tbg"><span class="tbl">Section</span><button data-dead="overlap" class="${st.dead === 'overlap' ? 'on' : ''}">41 m overlap</button><button data-dead="ptfe" class="${st.dead === 'ptfe' ? 'on' : ''}">5.16 m PTFE</button></div>
      <label class="tbg chk"><input type="checkbox" id="nsBrake" ${st.brake ? 'checked' : ''}> Apply brake in section</label>
      <div class="tbg"><span class="tbl">Speed</span><input type="range" id="nsSp" min="${D.TIMELINE.speedMin}" max="${D.TIMELINE.speedMax}" value="${st.speed}" aria-label="Train speed, illustrative"><b id="nsSpv" class="mono">${st.speed} km/h</b></div>
      <div id="nsRead" class="read"></div></div>
    <div class="tb3"><div id="nsMini"></div></div></div>`;
  }
  function updateTb() {
    const m = M(), b = m.bu[st.selBU]; const g = id => st.el.box.querySelector(id);
    const sl = g('#nsT'); if (sl && document.activeElement !== sl) { sl.min = m.t0.toFixed(2); sl.max = m.t1.toFixed(2); sl.value = st.t.toFixed(2); }
    const stp = stepAt(b, st.t), sd = D.STEPS.find(x => x.id === (stp === 5 ? 5 : stp));
    const tv = g('#nsTv'); if (tv) tv.textContent = `t = ${f1(st.t)} s · ${stp ? 'Step ' + stp + (stp === 5 ? '+6' : '') + ': ' + sd.phase : 'Normal running'}`;
    const mi = g('#nsMini'); if (mi) mi.innerHTML = swim(520, 80, { mini: true });
    const rd = g('#nsRead'); if (rd) rd.innerHTML = `Whole-train transit ≈ (${D.TIMELINE.trainLength} + ${m.L}) / ${f1(m.v)} m/s = <b>${f1(m.transit)} s</b>`;
    const sp = g('#nsPlay'); if (sp) { sp.textContent = st.playing ? '❚❚ Pause' : '▶ Play'; }
  }

  /* ───────────── sidebar ───────────── */
  const TABS = [['overview', 'Overview'], ['steps', 'Step-by-step'], ['loads', 'Loads'], ['why', 'Why'], ['faults', 'Faults'], ['sources', 'Sources']];
  function nowBox() {
    if (st.mode !== 'neutral') return '';
    const c = current(), m = M(), b = m.bu[st.selBU];
    return `<div class="nsnow" id="nsNow"><b>Now · BU${st.selBU + 1}</b> ${esc(c.label)}${c.step ? ` <span class="mono">(step ${c.step}${c.step === 5 ? ' + 6' : ''})</span>` : ''}</div>`;
  }
  function notices(c) {
    let h = '';
    if (st.mode === 'regenerating') h += `<div class="nsnote warn">${esc(D.MODE_NOTICE.regenerating.text)} ${badges(D.MODE_NOTICE.regenerating.tags)}</div>`;
    if (st.mode === 'neutral' && st.brake && !c.open) h += `<div class="nsnote">Brake applied while the VCB is closed: regenerating, energy returns to the OHE. Move the scrubber into the section to see the chopper case.</div>`;
    if (st.mode === 'neutral' && st.brake && c.open) h += `<div class="nsnote warn"><b>Chopper (rheostatic) braking.</b> ${esc(D.MODE_NOTICE.chopper_ns.text)} ${badges(D.MODE_NOTICE.chopper_ns.tags)}<br>Whether electric braking is permitted inside the dead zone: <span class="nsb nsb-nf" tabindex="0" data-tip="nf">? Not found</span> This view shows what physics requires if it is used, not that it is permitted.</div>`;
    return h;
  }
  function paneOverview() {
    const c = current();
    let h = nowBox() + notices(c) + factsHtml(D.OVERVIEW[st.mode]);
    if (st.mode === 'motoring') h += `<details class="nsdet"><summary>In a neutral section, these 415 V loads would stop</summary>${D.LOADS_T18.filter(l => l.bus === '415V3ph').map(l => `<span class="pill off">${esc(l.name)}</span>`).join('')} ${badges([D.S('SSB', '46–48'), D.S('T18-PROP')])}</details>`;
    if (st.mode === 'neutral') h += `<div class="nsnote">Pantographs up: ${st.pair === '14' ? '1 and 4' : '2 and 3'}. TCMS raises pantograph pairs 1 &amp; 4 or 2 &amp; 3 at a time. ${badges([D.S('T18-PROP')])}</div>`;
    return h;
  }
  function paneSteps() {
    const c = current(), act = st.mode === 'neutral' ? c.step : -1;
    let h = `<div class="nsnote warn">${esc(D.STEP_NOTICE)}</div><table class="st nssteps"><thead><tr><th>#</th><th>Phase / where</th><th>Driver</th><th>TCMS / equipment</th><th>Power state</th></tr></thead><tbody>`;
    D.STEPS.forEach(s => {
      const on = act === s.id || (act === 5 && s.id === 6);
      h += `<tr class="nsstep${on ? ' active' : ''}" data-step="${s.id}" tabindex="0" role="button" aria-label="Jump to step ${s.id}, ${esc(s.phase)}"><td>${s.id}</td><td><b>${esc(s.phase)}</b><br><small>${esc(s.location)}</small></td><td>${esc(s.driver)}</td><td>${esc(s.tcms)}</td><td>${esc(s.power)}<br>${badges(s.tags)}</td></tr>`;
    });
    return h + `</tbody></table><div class="nsnote">${esc(D.VERIFY_NOTICE)} <span class="nsb nsb-nf" tabindex="0" data-tip="nf">? Not found</span></div><p class="nsh">Click a step to jump the scrubber to it for BU${st.selBU + 1}.</p>`;
  }
  function chip(l, cls) { const g = l.inferred ? '<sup title="Inferred from the bus; verify against the slide">*</sup>' : ''; return `<span class="pill ${cls}" title="${esc(l.why || '')}">${esc(l.name)}${g}</span>`; }
  function paneLoads() {
    const on = D.LOADS_T18.filter(l => l.stateInNeutral === 'on'), off = D.LOADS_T18.filter(l => l.stateInNeutral === 'off');
    let h = '';
    if (st.gen === 'later') h += `<div class="nsnote warn">${esc(D.GENERATIONS.later.banner)} In the load matrix the later-rake column shows ? where no source states the behaviour.</div>`;
    h += `<h4>Stays on (110 V DC) ${badges([D.S('SSB', '46–48')])}</h4><div>${on.filter(l => !l.inferred).map(l => chip(l, 'on')).join('')}</div>`;
    h += `<h4>Also on the 110 V DC bus, not individually named on the slide*</h4><div>${on.filter(l => l.inferred).map(l => chip(l, 'on')).join('')}</div><p class="nsh">* ${badges([D.S('T18-PROP'), D.G])} Inferred from the bus. Verify against the slide.</p>`;
    h += `<h4>Switches off ${badges([D.S('SSB', '46–48')])}</h4><div>${off.map(l => chip(l, 'off')).join('')}</div>`;
    h += `<div class="nsnote pax"><b>Passenger effect</b>${factsHtml(D.PASSENGER)}</div>`;
    h += `<details class="nsdet"><summary>LHB comparison (separate rake type, not Train-18)</summary><div class="nsnote">${esc(D.LHB_NOTE.text)} ${badges(D.LHB_NOTE.tags)}</div><div>${D.LOADS_LHB.map(l => `<span class="pill">${esc(l.name)}</span>`).join('')}</div></details>`;
    return h;
  }
  const paneWhy = () => D.WHY.map(w => `<h4>${esc(w.head)}</h4>${factsHtml(w.facts)}`).join('');
  const paneFaults = () => `<div class="nsnote warn nsstick"><b>${esc(D.STEP_NOTICE)}</b></div>` + D.FAULTS.map(f => `<details class="nsdet"><summary>${esc(f.head)}</summary>${factsHtml(f.facts)}${f.verify ? '<div class="nsnote">Verify against the rake manual. ' + esc(D.VERIFY_NOTICE) + '</div>' : ''}</details>`).join('');
  const paneSources = () => `<h4>Not found (left open)</h4><ul class="pl">${D.NOT_FOUND_LIST.map(x => `<li><span class="nsb nsb-nf">? Not found</span> ${esc(x)}</li>`).join('')}</ul><h4>Source registry</h4>` +
    Object.keys(D.SOURCES).map(id => { const s = D.SOURCES[id]; return `<div class="nssrc">${badge(D.SOURCES[id] && id === 'GENERAL' ? D.G : D.S(id))}<div><b>${esc(s.name)}</b><br><small>${esc(s.note)}</small>${s.url ? `<br><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a>` : ''}</div></div>`; }).join('');

  function nodePane() {
    const n = D.NODE_BY_ID[st.node], c = current(), s = c.states[st.node] || 'na', ns = D.NODE_STATES[s];
    const stNote = (st.gen === 'later' && s === 'nf') ? '<br><small>Later-rake behaviour in the dead zone: Not found.</small>' : '';
    return `<button class="nsback" data-back="1">← Back</button><div class="nsfigbig d-${DOM[st.node]} s-${s}"><svg viewBox="0 0 120 64" role="img" aria-label="Schematic figure of ${esc(n.label)}">${FG.defs()}${FG.fig(n.fig, s)}</svg><small>Schematic illustration of the kind of device, not a scale drawing ${badge(D.G)}</small></div>
      <div class="ttl">${esc(n.label)}</div><div class="nsstate s-${s}"><b>${ns.icon} ${ns.label}</b> in “${esc(c.label)}”${stNote}</div>${n.rating ? `<div class="nsrate mono">${esc(n.rating)}</div>` : ''}<div class="lyl">${esc(n.lane === 'wayside' ? 'Wayside' : n.lane === 'TC-roof' ? 'TC roof' : n.lane === 'TC' ? 'TC underframe' : n.lane === 'MC' ? 'MC underframe' : 'DTC / NDTC')}</div><h4>Facts</h4>${factsHtml(n.facts)}`;
  }
  function paneHtml() {
    if (st.node) return nodePane();
    return ({ overview: paneOverview, steps: paneSteps, loads: paneLoads, why: paneWhy, faults: paneFaults, sources: paneSources })[st.tab]();
  }
  function renderSide() {
    const m = D.MODES[st.mode];
    const gen = st.gen === 'later' ? `<div class="nsnote warn">${esc(D.GENERATIONS.later.banner)}<details class="nsdet"><summary>Documented changes in later rakes</summary>${factsHtml(D.LATER_CHANGES)}</details></div>` : '';
    st.el.info.innerHTML = `<div class="nsside"><div class="hd"><span class="tag">${st.mode === 'neutral' ? 'SSB SLIDES 46–48' : 'T-18 PROPULSION'}</span><div class="ttl">${esc(m.head)}</div></div>${gen}
      <div class="nstabs" role="tablist">${TABS.map(t => `<button role="tab" data-tab="${t[0]}" aria-selected="${!st.node && st.tab === t[0]}" class="${!st.node && st.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
      <div class="nspane" id="nsPane">${paneHtml()}</div></div>`;
  }
  function updateSideLive() {
    const now = st.el.info.querySelector('#nsNow'); if (now) now.outerHTML = nowBox();
    if (!st.node && st.tab === 'steps') { const c = current(); st.el.info.querySelectorAll('.nsstep').forEach(r => { const id = +r.dataset.step; r.classList.toggle('active', st.mode === 'neutral' && (c.step === id || (c.step === 5 && id === 6))); }); }
    if (st.node) { const p = st.el.info.querySelector('#nsPane'); if (p) { const sc = p.scrollTop; p.innerHTML = nodePane(); p.scrollTop = sc; } }
  }

  /* ───────────── views registry (nsviews.js adds B..G) ───────────── */
  const VIEWS = {
    schem: { label: 'A · Power schematic', html() { const c = current(); return `<div class="nsnotes">${st.mode === 'neutral' && st.brake && c.open ? '<div class="nsnote warn">Regeneration unavailable: no OHE connection. Chopper (rheostatic) braking shown. Electric braking inside the dead zone permitted? <span class="nsb nsb-nf" tabindex="0" data-tip="nf">? Not found</span></div>' : ''}</div><div class="svgwrap">${schematic(c)}</div>${legend()}`; }, live: true, neutralBar: true }
  };

  /* ───────────── shell ───────────── */
  function viewTabs() { return Object.keys(VIEWS).map(k => `<button role="tab" data-view="${k}" aria-selected="${st.view === k}" class="${st.view === k ? 'on' : ''}">${VIEWS[k].label}</button>`).join(''); }
  function paintStage() {
    const v = VIEWS[st.view], stage = st.el.stage;
    stage.innerHTML = v.html();
    st.el.views.innerHTML = viewTabs();
    const bar = st.el.bar, show = st.mode === 'neutral' && v.neutralBar;
    if (show) { if (!bar.dataset.on) { bar.innerHTML = timebarHtml(); bar.dataset.on = '1'; } bar.hidden = false; updateTb(); } else { bar.hidden = true; bar.dataset.on = ''; bar.innerHTML = ''; }
    if (v.after) v.after(stage);
  }
  function paintLive() {
    const v = VIEWS[st.view];
    if (v.live && (st.mode === 'neutral' || v.alwaysLive)) {
      /* swap only parts that hold no inputs, so a slider being dragged or a number being typed keeps focus */
      const tmp = document.createElement('div'); tmp.innerHTML = v.html(); const stage = st.el.stage, a = Array.from(stage.children), b = Array.from(tmp.children);
      if (a.length !== b.length) stage.innerHTML = tmp.innerHTML; else a.forEach((el, i) => { if (!el.querySelector('input,select')) el.replaceWith(b[i]); });
    }
    if (!st.el.bar.hidden) updateTb();
    updateSideLive();
  }
  function renderAll() { clampT(); paintStage(); renderSide(); paintCtl(); }
  function paintCtl() {
    st.el.ctl.querySelectorAll('[data-pm]').forEach(b => { const on = b.dataset.pm === st.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    st.el.ctl.querySelectorAll('[data-gen]').forEach(b => { const on = b.dataset.gen === st.gen; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  function setMode(m) {
    if (m === st.mode) return;
    st.mode = m; st.node = null; st.playing = false;
    if (m !== 'neutral') { st.brake = false; if (NEUTRAL_VIEWS.indexOf(st.view) >= 0) st.view = 'schem'; } else { clampT(); }
    if (m === 'neutral' && st.t >= M().t1 - 0.01) st.t = M().t0;
    renderAll();
  }
  function setView(v) {
    st.view = v; st.node = null;
    if (NEUTRAL_VIEWS.indexOf(v) >= 0 && st.mode !== 'neutral') { st.mode = 'neutral'; st.brake = false; renderAll(); return; }
    renderAll();
  }
  function jumpStep(id) {
    if (st.mode !== 'neutral') { st.mode = 'neutral'; }
    const b = M().bu[st.selBU], t = stepStart(id, b); st.t = t == null ? st.t : t + 0.01; st.playing = false; st.ensSel = id; renderAll();
  }

  /* ───────────── events ───────────── */
  let raf = 0, last = 0, tipEl = null;
  function tick(ts) {
    raf = requestAnimationFrame(tick); const dt = Math.min(.1, (ts - last) / 1000); last = ts;
    if (!st.open || !st.playing) return;
    const m = M();
    if (reduced()) { /* reduced motion: step highlights instead of continuous motion */
      st._acc = (st._acc || 0) + dt; if (st._acc < 1.4) return; st._acc = 0;
      const b = m.bu[st.selBU], order = [m.t0, m.tBoard, b.ramp, b.open, b.enter, b.exit, b.close, b.restartEnd], nxt = order.find(x => x > st.t + 0.02);
      if (nxt == null) { st.playing = false; } else st.t = nxt + 0.01;
    } else { st.t += dt; if (st.t >= m.t1) { st.t = m.t1; st.playing = false; } }
    paintLive();
  }
  function showTip(target, ev) {
    if (!tipEl) return; let h = '';
    if (target.dataset.tip) h = tipHtml(target.dataset.tip, target.dataset.loc);
    else if (target.dataset.node) {
      const n = D.NODE_BY_ID[target.dataset.node], c = current(), s = c.states[n.id] || 'na', tags = []; n.facts.forEach(f => f.tags.forEach(t => { const k = t.k === 'SRC' ? t.id : t.k; if (tags.indexOf(k) < 0) tags.push(k); }));
      h = `<b>${esc(n.label)}</b>${n.rating ? ' · ' + esc(n.rating) : ''}<br>${D.NODE_STATES[s].icon} ${D.NODE_STATES[s].label}<br><small>Sources: ${esc(tags.join(', '))}. Click for facts.</small>`;
    } else if (target.dataset.tipraw) h = target.dataset.tipraw;
    if (!h) return hideTip();
    tipEl.innerHTML = h; tipEl.hidden = false;
    const r = st.el.box.getBoundingClientRect(), tr = target.getBoundingClientRect();
    let x = (ev && ev.clientX != null ? ev.clientX : tr.left + tr.width / 2) - r.left + 12, y = (ev && ev.clientY != null ? ev.clientY : tr.bottom) - r.top + 14;
    x = Math.min(x, r.width - tipEl.offsetWidth - 8); y = Math.min(y, r.height - tipEl.offsetHeight - 8); tipEl.style.left = Math.max(4, x) + 'px'; tipEl.style.top = Math.max(4, y) + 'px';
  }
  const hideTip = () => { if (tipEl) tipEl.hidden = true; };
  function swimT(svg, ev) { const r = svg.getBoundingClientRect(), x0 = +svg.dataset.x0, x1 = +svg.dataset.x1, W = +svg.dataset.w, px = (ev.clientX - r.left) / r.width * W, m = M(); return m.t0 + Math.min(1, Math.max(0, (px - x0) / (x1 - x0))) * (m.t1 - m.t0); }

  function bind() {
    const root_ = st.el.root;
    root_.addEventListener('click', e => {
      const t = e.target;
      let x;
      if ((x = t.closest('[data-pm]'))) return setMode(x.dataset.pm);
      if ((x = t.closest('[data-gen]'))) { st.gen = x.dataset.gen; return renderAll(); }
      if ((x = t.closest('[data-view]'))) return setView(x.dataset.view);
      if ((x = t.closest('[data-tab]'))) { st.tab = x.dataset.tab; st.node = null; renderSide(); return; }
      if (t.closest('[data-back]')) { st.node = null; paintStage(); return renderSide(); }
      if ((x = t.closest('[data-step]'))) return jumpStep(+x.dataset.step);
      if ((x = t.closest('[data-pair]'))) { st.pair = x.dataset.pair; clampT(); cache.k = ''; st.selBU = raisedBUs()[0]; return renderAll(); }
      if ((x = t.closest('[data-dead]'))) { st.dead = x.dataset.dead; cache.k = ''; return renderAll(); }
      if ((x = t.closest('[data-bu]')) && x.tagName === 'BUTTON') { st.selBU = +x.dataset.bu; return renderAll(); }
      if ((x = t.closest('text[data-bu]'))) { if (M().bu[+x.dataset.bu].raised) { st.selBU = +x.dataset.bu; renderAll(); } return; }
      if (t.closest('#nsPlay')) { const m = M(); if (!st.playing && st.t >= m.t1 - .05) st.t = m.t0; st.playing = !st.playing; st._acc = 9; return paintLive(); }
      if (t.closest('#nsRew')) { st.t = M().t0; st.playing = false; return paintLive(); }
      if ((x = t.closest('[data-node]'))) { st.node = x.dataset.node; paintStage(); return renderSide(); }
      if (VIEWS[st.view].click && VIEWS[st.view].click(t, e)) return;
    });
    root_.addEventListener('input', e => {
      const t = e.target;
      if (t.id === 'nsT') { st.t = +t.value; st.playing = false; return paintLive(); }
      if (t.id === 'nsSp') { st.speed = +t.value; clampT(); const sv = st.el.bar.querySelector('#nsSpv'); if (sv) sv.textContent = st.speed + ' km/h'; return paintLive(); }
      if (t.id === 'nsBrake') { st.brake = t.checked; return renderAll(); }
      if (VIEWS[st.view].input && VIEWS[st.view].input(t, e)) return;
    });
    root_.addEventListener('change', e => { if (VIEWS[st.view].change && VIEWS[st.view].change(e.target, e)) return; });
    root_.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-node],[data-step]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
      if (e.key === 'Escape' && st.node) { st.node = null; e.stopPropagation(); paintStage(); renderSide(); }
    });
    root_.addEventListener('pointerdown', e => {
      const sw = e.target.closest('[data-swim]'); if (!sw) return; const svg = sw.ownerSVGElement; st.dragSwim = svg; st.playing = false; st.t = swimT(svg, e); paintLive(); try { svg.setPointerCapture(e.pointerId); } catch (_) { }
    });
    root_.addEventListener('pointermove', e => { if (st.dragSwim && e.buttons) { st.t = swimT(st.dragSwim, e); paintLive(); } });
    root_.addEventListener('pointerup', () => { st.dragSwim = null; });
    const over = e => { const t = e.target.closest && e.target.closest('[data-tip],[data-node],[data-tipraw]'); if (t) showTip(t, e); else hideTip(); };
    root_.addEventListener('mouseover', over); root_.addEventListener('mousemove', e => { if (tipEl && !tipEl.hidden) over(e); });
    root_.addEventListener('mouseleave', hideTip);
    root_.addEventListener('focusin', e => { const t = e.target.closest && e.target.closest('[data-tip],[data-node],[data-tipraw]'); if (t) showTip(t, null); else hideTip(); });
    root_.addEventListener('focusout', hideTip);
  }

  /* ───────────── open / close (called from coach.js openModal) ───────────── */
  let bound = false;
  function open(host) {
    /* host = { box, title, ctl, canvasWrap, info } */
    const box = host.box; box.classList.add('ns');
    host.title.textContent = 'Power flow and neutral section: what keeps working on 110 V DC';
    host.ctl.innerHTML = `<div class="nsmodes" role="group" aria-label="Mode">${Object.keys(D.MODES).map(k => `<button data-pm="${k}" aria-pressed="false">${D.MODES[k].title}</button>`).join('')}</div>
      <div class="nsmodes" role="group" aria-label="Rake generation"><span class="tbl">Rake</span>${Object.keys(D.GENERATIONS).map(k => `<button data-gen="${k}" aria-pressed="false">${D.GENERATIONS[k].label}</button>`).join('')}</div>`;
    const old = host.canvasWrap.querySelector('#nsv'); if (old) old.remove();
    host.canvasWrap.insertAdjacentHTML('beforeend', '<div id="nsv" class="nsv"><div class="ns-views" role="tablist" aria-label="Diagrams"></div><div class="ns-stage" id="nsStage" tabindex="-1"></div><div class="ns-tb" id="nsBar" hidden></div></div>');
    tipEl = box.querySelector('#nst'); if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'nst'; tipEl.className = 'nst'; tipEl.hidden = true; tipEl.setAttribute('role', 'tooltip'); box.appendChild(tipEl); }
    st.el = { box, root: box, ctl: host.ctl, info: host.info, views: host.canvasWrap.querySelector('.ns-views'), stage: host.canvasWrap.querySelector('#nsStage'), bar: host.canvasWrap.querySelector('#nsBar') };
    if (!bound) { bind(); bound = true; }
    st.open = true; st.mode = 'motoring'; st.node = null; st.playing = false; st.view = 'schem'; st.tab = 'overview'; st.brake = false; st.t = M().t0; st.selBU = raisedBUs()[0];
    cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(tick);
    renderAll();
  }
  function close() { st.open = false; st.playing = false; cancelAnimationFrame(raf); if (st.el) { st.el.box.classList.remove('ns'); hideTip(); const v = st.el.box.querySelector('#nsv'); if (v) v.remove(); } }

  root.NSV = { st, D, FG, esc, f1, TAU, badge, badges, factHtml, factsHtml, M, current, phaseOf, stepAt, stepStart, deadLen, raisedBUs, schematic, legend, swim, card, tile, POS, ROUTE, edgeSvg, DOM, SHORT, VIEWS, open, close, renderAll, paintStage, paintLive, setMode, setView, jumpStep, clampT, reduced, PH_LABEL };
})(typeof window !== 'undefined' ? window : globalThis);
