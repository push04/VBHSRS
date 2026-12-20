/* Neutral-section viewer: Diagrams B (aux power), C (per-BU timeline + train strip), D (wayside + phasor),
   E (ENS state machine), F (load matrix), G (compare modes). All drawn as SVG/HTML from nsdata.js. */
(function (root) {
  'use strict';
  const V = root.NSV; if (!V) return;
  const { st, D, FG, esc, f1, badge, badges, factsHtml, M, current, swim, schematic, legend } = V;
  const S = D.S, G = D.G;
  const NFB = '<span class="nsb nsb-nf" tabindex="0" data-tip="nf">? Not found</span>';

  /* generic edge through given points (same visual language as Diagram A) */
  function edgeP(pts, kind, f) {
    const d = 'M' + pts.map(p => p.join(' ')).join('L');
    if (!f || f === 'n') return `<g class="ed dead"><path class="eb" d="${d}"/></g>`;
    const mk = f === 'f' ? `marker-end="url(#mk-${kind})"` : `marker-start="url(#mk-${kind})"`;
    return `<g class="ed k-${kind} ${f === 'r' ? 'rev' : 'fwd'}"><path class="eb" d="${d}" ${mk}/><path class="ef" d="${d}"/></g>`;
  }
  /* a drawn block: rect + component figure + label + state line */
  function blk(id, x, y, w, h, fig, label, s, dom, o) {
    o = o || {}; const ns = D.NODE_STATES[s], sc = Math.min((w - 8) / 120, (h - 26) / 64);
    return `<g class="nd s-${s} d-${dom}${st.node === id ? ' sel' : ''}" ${D.NODE_BY_ID[id] ? `data-node="${id}" tabindex="0" role="button"` : (o.tip ? `data-tipraw="${esc(o.tip)}" tabindex="0"` : '')} aria-label="${esc(label)}: ${ns.label}" transform="translate(${x},${y})">
      <rect class="cb" width="${w}" height="${h}" rx="5"/><g class="fig" transform="translate(${(w - 120 * sc) / 2},3) scale(${sc})">${FG.fig(fig, s)}</g>
      <text class="lb sm" x="${w / 2}" y="${h - 13}" text-anchor="middle">${esc(label)}</text><text class="sl" x="${w / 2}" y="${h - 3}" text-anchor="middle">${ns.icon} ${ns.label}</text></g>`;
  }
  const defsOnce = () => FG.defs();
  const wrapSvg = (vb, inner, label, cls) => `<svg class="nssvg ${cls || ''}" viewBox="${vb}" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMid meet">${defsOnce()}${inner}</svg>`;

  /* ═══════════════ Diagram B: auxiliary power architecture ═══════════════ */
  function auxStates() {
    const ns = st.auxNS, later = st.gen === 'later';
    const live = { XFMR: 'live', LC1: 'live', DL1: 'live', INV1: 'live', SF1: 'live', CT1: 'live', LC2: 'live', DL2: 'live', INV2: 'live', SF2: 'live', CT2: 'live', DCC: 'live', BN: 'live', BD: 'live', CH: 'live', BAT: 'live', BNL: 'live', B415: 'live', BDL: 'nf' };
    if (!ns) return live;
    const o = Object.assign({}, live);
    ['XFMR', 'LC1', 'DL1', 'INV1', 'SF1', 'CT1', 'LC2', 'DL2', 'INV2', 'SF2', 'CT2', 'DCC', 'B415'].forEach(k => o[k] = 'off');
    Object.assign(o, { BN: 'battery', BAT: 'battery', CH: 'idle', BNL: 'battery', BD: 'nf', BDL: 'nf' });
    if (later) ['B415', 'BN', 'BAT', 'CH', 'BNL'].forEach(k => o[k] = 'nf');
    return o;
  }
  function auxHtml() {
    const a = auxStates(), ns = st.auxNS, later = st.gen === 'later';
    const f = ns ? 'n' : 'f';
    let s = '';
    s += blk('XFMR', 20, 215, 150, 112, 'xfmr', 'Aux windings 2×234 kVA', a.XFMR, 'hv');
    s += edgeP([[170, 255], [210, 255], [210, 105], [250, 105]], 'ac_secondary', f) + edgeP([[210, 255], [210, 270], [250, 270]], 'ac_secondary', f);
    s += `<text class="note" x="22" y="345">285–450 V AC into the ACU</text>`;
    const module = (y, n, k) => {
      let m = `<rect class="cont" x="240" y="${y}" width="610" height="152" rx="6"/><text class="conttl" x="250" y="${y + 14}">${n}: line converter → DC link → inverter → sine filter → output contactor</text>`;
      const L = [['lineconv', 'Line converter', 'LC', 'conv'], ['dclink', 'DC link', 'DL', 'conv'], ['inverter', 'Inverter', 'INV', 'conv'], ['filter', 'Sine filter', 'SF', 'ac415'], ['contactor', 'Output contactor', 'CT', 'ac415']];
      L.forEach((b, i) => {
        const x = 252 + i * 114, id = b[2] + k;
        m += `<g class="nd s-${a[id]} d-${b[3]}" tabindex="0" role="img" aria-label="${b[1]}: ${D.NODE_STATES[a[id]].label}" data-tipraw="${esc(b[1] + (i > 2 ? ' (as drawn in the spec for this view) · GENERAL' : ' · T18-PROP'))}" transform="translate(${x},${y + 24})"><rect class="cb" width="100" height="84" rx="5"/><g class="fig" transform="translate(5,4) scale(.75)">${i < 3 ? FG.fig(b[0], a[id]) : (b[0] === 'filter' ? filterFig() : contactorFig(a[id]))}</g><text class="lb sm" x="50" y="70" text-anchor="middle">${b[1]}</text><text class="sl" x="50" y="80" text-anchor="middle">${D.NODE_STATES[a[id]].icon} ${D.NODE_STATES[a[id]].label}</text></g>`;
        if (i < 4) m += edgeP([[x + 100, y + 66], [x + 114, y + 66]], i < 2 ? (i === 0 ? 'dc_link' : 'dc_link') : 'ac415', f);
      });
      return m;
    };
    s += module(30, 'AC1 module', 1) + module(204, 'AC2 module', 2);
    /* 415 V bus */
    s += edgeP([[850, 96], [884, 96]], 'ac415', f) + edgeP([[850, 270], [884, 270]], 'ac415', f);
    s += `<line class="rail r415 ${a.B415 === 'off' ? 'dead' : ''}" x1="884" y1="90" x2="884" y2="276"/><text class="conttl" x="892" y="86">415 V, 3-phase, 50 Hz bus ${a.B415 === 'nf' ? '?' : ''}</text>`;
    if (later) s += `<path class="syncl" d="M872 130L872 236" marker-start="url(#mk-ac415)" marker-end="url(#mk-ac415)"/><text class="note" x="892" y="190">415 V sync of ACUs (later rakes)</text>`;
    s += `<rect class="cont" x="898" y="96" width="196" height="180" rx="6"/><text class="conttl" x="906" y="112">415 V loads</text>` +
      D.LOADS_T18.filter(l => l.bus === '415V3ph' && !/^All /.test(l.name)).map((l, i) => `<text class="ld ${a.B415 === 'off' ? 'off' : ''}" x="906" y="${130 + i * 17}">${a.B415 === 'off' ? '○' : a.B415 === 'nf' ? '?' : '●'} ${esc(l.name.length > 30 ? l.name.slice(0, 29) + '…' : l.name)}</text>`).join('');
    /* DC converter module */
    s += edgeP([[418, 290], [418, 360], [330, 360], [330, 386]], 'dc_link', f);
    s += `<rect class="cont" x="240" y="364" width="400" height="116" rx="6"/><text class="conttl" x="250" y="378">DC converter module (takes the AC2 DC link)</text>`;
    s += `<g class="nd s-${a.DCC} d-dc" tabindex="0" role="img" aria-label="Isolated DC-DC converter: ${D.NODE_STATES[a.DCC].label}" data-tipraw="Isolated 110 V DC from the AC2 DC link · T18-PROP" transform="translate(262,390)"><rect class="cb" width="136" height="80" rx="5"/><g transform="translate(8,6)" class="fig"><g fill="none"><rect x="2" y="6" width="34" height="38"/><rect x="74" y="6" width="34" height="38"/><path d="M36 25h38" /><path d="M54 8v34" stroke-dasharray="3 2"/></g><text class="ft" x="19" y="30" text-anchor="middle">DC</text><text class="ft" x="91" y="30" text-anchor="middle">DC</text><text class="ft" x="55" y="52" text-anchor="middle" font-size="8">isolated</text></g><text class="sl" x="68" y="76" text-anchor="middle">${D.NODE_STATES[a.DCC].icon} ${D.NODE_STATES[a.DCC].label}</text></g>`;
    s += edgeP([[398, 416], [440, 416]], 'dc110', f) + edgeP([[398, 446], [440, 446]], 'dc110', 'n');
    s += `<g class="nd s-${a.BN} d-dc" data-tipraw="BN = battery-normal · T18-PROP. Detailed definition: Not found." tabindex="0" transform="translate(440,398)"><rect class="cb" width="74" height="36" rx="4"/><text class="lb" x="37" y="15" text-anchor="middle">BN</text><text class="sl" x="37" y="28" text-anchor="middle">${D.NODE_STATES[a.BN].icon} ${D.NODE_STATES[a.BN].label}</text></g>`;
    s += `<g class="nd s-nf d-brk" data-tipraw="BD = battery-direct · T18-PROP. Detailed definition: Not found." tabindex="0" transform="translate(440,438)"><rect class="cb" width="74" height="36" rx="4"/><text class="lb" x="37" y="15" text-anchor="middle">BD</text><text class="sl" x="37" y="28" text-anchor="middle">? Not found</text></g>`;
    s += `<text class="note" x="524" y="420">BN = battery-normal</text><text class="note" x="524" y="460">BD = battery-direct</text>`;
    /* BN rail, charger, battery, loads */
    s += edgeP([[477, 434], [477, 520]], 'dc110', a.BN === 'battery' ? 'n' : f);
    s += `<line class="rail r110 ${ns && !later ? 'onbat' : ''}" x1="40" y1="520" x2="1070" y2="520"/><text class="conttl" x="24" y="512">110 V DC BN bus ${ns ? '(carried by the battery)' : ''}</text>`;
    s += blk('CHARGER', 240, 546, 150, 90, 'charger', 'Battery charger', a.CH, 'dc') + edgeP([[315, 520], [315, 546]], 'dc110', ns ? 'n' : 'f');
    s += blk('BATTERY', 450, 546, 150, 90, 'battery', 'Battery', a.BAT, 'dc') + edgeP([[390, 591], [450, 591]], 'dc110', ns ? 'n' : 'f') + edgeP([[540, 546], [540, 520]], 'dc110', ns ? 'f' : 'n');
    s += `<text class="bat" x="610" y="580">${ns ? '▲ battery discharges onto the bus' : '▼ charger holds the battery full'}</text>`;
    s += `<text class="note" x="610" y="598">Charger: PWM IGBT converter fed from</text><text class="note" x="610" y="610">the BN bus (115–130 V DC), constant-voltage</text><text class="note" x="610" y="622">with current limit [T18-PROP]</text>`;
    if (later) s += `<path class="syncl" d="M180 620H240" marker-end="url(#mk-ac415)"/><text class="note" x="20" y="616">Later rakes: charger fed from 415 V AC [SSB]</text>`;
    s += `<rect class="cont" x="800" y="546" width="294" height="90" rx="6"/><text class="conttl" x="808" y="562">110 V loads</text><text class="ld ${a.BNL === 'nf' ? 'nf' : ''}" x="808" y="580">${a.BNL === 'nf' ? '?' : '●'} control electronics, lights, doors</text><text class="ld" x="808" y="597">${a.BNL === 'nf' ? '?' : '●'} brakes, CCTV, PIS, aux compressor</text><text class="ld" x="808" y="614">${a.BDL === 'nf' ? '?' : '●'} BD loads: Not found</text>`;
    s += edgeP([[900, 520], [900, 546]], 'dc110', ns ? 'f' : 'f');
    const toggle = `<div class="nsnotes"><div class="auxtog" role="group" aria-label="Auxiliary power state"><button data-aux="0" class="${ns ? '' : 'on'}" aria-pressed="${!ns}">Normal: all fed</button><button data-aux="1" class="${ns ? 'on' : ''}" aria-pressed="${ns}">Neutral section: transformer side dead</button>${st.gen === 'later' ? '<span class="nsb nsb-gen">Later rakes: behaviour partly documented</span>' : ''}<span class="nsh">Source: ${badges([S('T18-PROP')])} (module chain); sine filter and output contactor as drawn in the brief ${badge(G)}</span></div></div>`;
    return toggle + `<div class="svgwrap">${wrapSvg('0 0 1100 644', s, 'Auxiliary power architecture: transformer auxiliary windings, auxiliary converter modules, 415 V bus, DC converter, BN bus, charger and battery')}</div>${legend()}`;
  }
  function filterFig() { return '<g fill="none" stroke="currentColor"><path d="M0 40h22"/><path d="M22 40a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0" /><path d="M58 40h40"/><path d="M70 40v8M62 48h16M62 54h16M70 54v8" /></g><text class="ft" x="60" y="22" text-anchor="middle">L–C</text>'; }
  function contactorFig(s) { const o = s === 'off'; return `<g fill="none" stroke="currentColor"><path d="M0 40h36"/><circle cx="36" cy="40" r="2.5"/><path d="M36 40L${o ? '70 22' : '70 40'}"/><circle cx="72" cy="40" r="2.5"/><path d="M74 40h28"/><rect x="40" y="48" width="26" height="12"/></g><text class="ft" x="53" y="57" text-anchor="middle" font-size="7">coil</text>`; }
  V.VIEWS.aux = { label: 'B · Aux power', html: auxHtml, click(t) { const b = t.closest('[data-aux]'); if (!b) return false; st.auxNS = b.dataset.aux === '1'; V.paintStage(); return true; } };

  /* ═══════════════ train strip (shared by C and D) ═══════════════ */
  const WIN = [-320, 430];
  function stripSvg(W, H, o) {
    o = o || {}; const m = M(), k = (W - 20) / (WIN[1] - WIN[0]), xs = s => 10 + (s - WIN[0]) * k, sh = st.t * m.v, base = o.base || H - 46, ch = 32;
    let s = `<defs><clipPath id="stclip"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath></defs><g clip-path="url(#stclip)">`;
    /* track */
    s += `<line class="trk" x1="0" y1="${base + ch + 9}" x2="${W}" y2="${base + ch + 9}"/>`;
    for (let q = Math.ceil(WIN[0] / 12) * 12; q < WIN[1]; q += 12) s += `<line class="slp" x1="${xs(q)}" y1="${base + ch + 7}" x2="${xs(q)}" y2="${base + ch + 12}"/>`;
    /* neutral section */
    const x0 = xs(0), x1 = xs(m.L);
    s += `<rect class="nsec" x="${x0}" y="14" width="${Math.max(2, x1 - x0)}" height="${H - 26}"/><line class="nsl" x1="${x0}" y1="10" x2="${x0}" y2="${H - 6}"/><line class="nsl" x1="${x1}" y1="10" x2="${x1}" y2="${H - 6}"/>`;
    s += `<text class="axt" x="${(x0 + x1) / 2}" y="9" text-anchor="middle">neutral section (${m.L} m)</text>`;
    s += `<g><rect x="${xs(-250) - 1}" y="${base - 6}" width="2" height="${ch + 14}" class="brdp"/><rect x="${xs(-250) - 24}" y="${base - 26}" width="48" height="18" rx="2" class="brdsign"/><text class="axt" x="${xs(-250)}" y="${base - 13}" text-anchor="middle">250 m</text></g>`;
    /* coaches, head at the right */
    D.COACHES.forEach(c => {
      const sf = sh - 24 * c.i, sr = sf - 24, xa = xs(sr), xb = xs(sf); if (xb < -40 || xa > W + 40) return;
      const b = m.bu[c.bu], ph = V.phaseOf(b, st.t); let ss = 'live';
      if (ph === 'hatch') ss = 'na'; else if (ph === 'ramp') ss = 'idle'; else if (ph === 'lead' || ph === 'dead' || ph === 'lag') ss = (c.type === 'DTC' || c.type === 'NDTC') ? 'battery' : 'off'; else if (ph === 'restart') ss = 'restart';
      const nose = c.type === 'DTC' ? (c.i === 0 ? 'R' : 'L') : '';
      s += FG.coach(c.type, xa, base, xb - xa, ch, ss, { nose, lowered: !b.raised, hatch: ph === 'hatch' });
    });
    /* BU braces */
    [0, 1, 2, 3].forEach(i => { const xa = xs(sh - 24 * (4 * i + 4)), xb = xs(sh - 24 * 4 * i), b = m.bu[i], ph = V.phaseOf(b, st.t); s += `<path class="brace" d="M${xa + 2} ${base + ch + 18}v4h${xb - xa - 4}v-4"/><text class="bul${st.selBU === i ? ' sel' : ''}" x="${(xa + xb) / 2}" y="${base + ch + 33}" text-anchor="middle">BU${i + 1}${b.raised ? '' : ' (panto down)'}</text>`; });
    s += `<text class="axt" x="${W - 12}" y="${base - 30}" text-anchor="end">direction of travel →</text>`;
    return wrapSvg(`0 0 ${W} ${H}`, s + '</g>', 'Top-down strip of the 16-coach rake approaching and passing the neutral section', 'strip');
  }

  /* ═══════════════ Diagram C: per-BU timeline ═══════════════ */
  function timelineHtml() {
    const m = M(), P = st.params, b = m.bu[st.selBU];
    const num = (key, label, step, min, max, unit) => `<label class="prm">${label}<input type="number" data-prm="${key}" min="${min}" max="${max}" step="${step}" value="${P[key]}"> ${unit}</label>`;
    let h = `<div class="nsnotes"><div class="prms">${num('lead', 'VCB opens', 5, 0, 120, 'm before section')}${num('lag', 'VCB closes', 5, 0, 120, 'm after section')}${num('ramp', 'ramp-down', 0.5, 0, 5, 's')}${num('restart', 'restart', 0.5, 0, 20, 's')}</div></div>`;
    h += `<div class="svgwrap tl">${stripSvg(1100, 128)}${swim(1100, 250, {})}`;
    /* duration ruler */
    const R0 = 215, R1 = 1060, mx = 65, rx = t => R0 + t / mx * (R1 - R0), tr = m.transit, own = b.restartEnd - b.open;
    let r = `<text class="conttl" x="10" y="16">Interruption lengths on one scale (0–${mx} s)</text><line class="axl" x1="${R0}" y1="104" x2="${R1}" y2="104"/>`;
    for (let t = 0; t <= mx; t += 5) r += `<line class="grid" x1="${rx(t)}" y1="100" x2="${rx(t)}" y2="108"/><text class="axt" x="${rx(t)}" y="120" text-anchor="middle">${t}</text>`;
    r += `<text class="rowl" x="10" y="42">Dead-zone transit, whole train</text><rect class="bd dead" x="${R0}" y="30" width="${rx(tr) - R0}" height="18"/><text class="bdt out" x="${rx(tr) + 6}" y="43">${f1(tr)} s  (${D.TIMELINE.trainLength} + ${m.L}) / v</text>`;
    r += `<text class="rowl" x="10" y="76">BU${st.selBU + 1}: VCB open → restart</text><rect class="bd rst" x="${R0}" y="64" width="${rx(own) - R0}" height="18"/><text class="bdt out" x="${rx(own) + 6}" y="77">${f1(own)} s</text>`;
    r += `<line class="mk20" x1="${rx(20)}" y1="22" x2="${rx(20)}" y2="104"/><text class="mkt" x="${rx(20) + 4}" y="28">20 s: mobile / laptop charging interrupted [SSB]</text>`;
    r += `<line class="mk20" x1="${rx(60)}" y1="22" x2="${rx(60)}" y2="104"/><text class="mkt" x="${rx(60) - 4}" y="28" text-anchor="end">60 s: toilet water interrupted [SSB]</text>`;
    h += wrapSvg('0 0 1100 128', r, 'Comparison of dead-zone transit time with the measured 20 s and 60 s passenger interruptions', 'ruler') + '</div>';
    h += `<div class="nsnote">The measured passenger interruptions (about 20 s for charging, about 60 s for toilet water) are longer than the dead-zone transit because loads must restart after the VCB closes and the water tank must refill. ${badge(G)} Spacing between BUs follows the formation (TC position in each BU), so BU4, drawn mirrored, is closer to BU3. ${badge(G)}</div>`;
    h += `<div class="nsleg"><span class="lg"><i class="sw ok"></i>green: VCB closed, traction available</span><span class="lg"><i class="sw ramp"></i>amber dotted: tractive effort ramping to zero</span><span class="lg"><i class="sw dead"></i>grey: VCB open, 25 kV isolated, 415 V off, 110 V on battery</span><span class="lg"><i class="sw rst"></i>teal hatched: restart (VCB closed → DC-link charge → ACU output → 415 V loads restart)</span><span class="lg"><i class="sw under"></i>dark strip: pantograph under the neutral section</span><span class="lg">▼ VCB opens · ▲ VCB closes</span></div>`;
    return h;
  }
  V.VIEWS.timeline = { label: 'C · BU timeline', html: timelineHtml, live: true, neutralBar: true, change(t) { if (t.dataset.prm) { const v = parseFloat(t.value); if (isFinite(v)) { st.params[t.dataset.prm] = Math.max(0, v); V.clampT(); V.paintLive(); } return true; } return false; } };

  /* ═══════════════ Diagram D: wayside layout, pantograph close-up, section types, phasors ═══════════════ */
  function wayHtml() {
    const m = M(), b = m.bu[st.selBU], c = current(), L = m.L, ph = V.phaseOf(b, st.t);
    const vcbOpen = (ph === 'lead' || ph === 'dead' || ph === 'lag') && !st.failVcb;
    /* track layout (not to scale) */
    let s = `<text class="conttl" x="10" y="16">Track layout, not to scale</text>`;
    const sub = (x, ph_) => `<g transform="translate(${x},30)"><g class="nd s-live d-hv"><rect class="cb" width="86" height="64" rx="5"/><g class="fig" transform="translate(2,2) scale(.68)">${FG.fig('xfmr', 'live')}</g></g><text class="lb sm" x="43" y="58" text-anchor="middle">${ph_}</text></g>`;
    s += sub(10, 'FP · phase A') + sub(1004, 'FP · phase B');
    s += `<line class="w a" x1="96" y1="62" x2="500" y2="62"/><line class="w b" x1="600" y1="62" x2="1004" y2="62"/><line class="w dead" x1="500" y1="62" x2="600" y2="62"/>`;
    s += `<rect class="nsec" x="500" y="40" width="100" height="44"/><text class="lb sm" x="550" y="100" text-anchor="middle">SP · neutral section</text>`;
    for (let x = 140; x < 1000; x += 70) if (x < 480 || x > 620) s += `<line class="mast" x1="${x}" y1="62" x2="${x}" y2="78"/>`;
    [[220, '250 m board', 'press ENS'], [370, 'breaker-open board', 'open breaker'], [700, 'breaker-close board', 'close breaker']].forEach(([x, a, bb]) => s += `<g><rect class="brdsign" x="${x - 52}" y="106" width="104" height="30" rx="3"/><text class="lb sm" x="${x}" y="119" text-anchor="middle">${a}</text><text class="sl" x="${x}" y="130" text-anchor="middle">${bb}</text></g>`);
    s += `<text class="note" x="10" y="156">Board names are those in the sources; spacing is not stated there (Not found). The 250 m board is the point where the driver presses ENS [T18-CM]. Warning boards: open before, coast, close after [ACTM].</text>`;
    s += `<text class="note" x="860" y="100" text-anchor="middle">feeding posts on different phases</text>`;
    /* pantograph close-up */
    const cx0 = 150, cx1 = 950, win = [-45, L + 45], xs = q => cx0 + (q - win[0]) / (win[1] - win[0]) * (cx1 - cx0), pp = Math.max(win[0] - 4, Math.min(win[1] + 4, st.t * m.v - b.p));
    const y0 = 214;
    s += `<text class="conttl" x="10" y="190">Close-up: pantograph of BU${st.selBU + 1} at the section (scrubber-driven)</text>`;
    s += `<line class="w a" x1="${cx0}" y1="${y0}" x2="${xs(0)}" y2="${y0}"/><line class="w dead" x1="${xs(0)}" y1="${y0}" x2="${xs(L)}" y2="${y0}"/><line class="w b" x1="${xs(L)}" y1="${y0}" x2="${cx1}" y2="${y0}"/>`;
    s += `<rect class="isl" x="${xs(0) - 3}" y="${y0 - 8}" width="6" height="16"/><rect class="isl" x="${xs(L) - 3}" y="${y0 - 8}" width="6" height="16"/><text class="axt" x="${xs(0)}" y="${y0 - 14}" text-anchor="middle">air gap / insulator</text><text class="axt" x="${xs(L)}" y="${y0 - 14}" text-anchor="middle">air gap / insulator</text>`;
    s += `<text class="lb" x="${cx0 + 6}" y="${y0 - 14}">phase A (live)</text><text class="lb" x="${cx1 - 6}" y="${y0 - 14}" text-anchor="end">phase B (live)</text>`;
    s += `<text class="axt" x="${(xs(0) + xs(L)) / 2}" y="${y0 + 28}" text-anchor="middle">dead length ${L} m (${st.dead === 'ptfe' ? 'short PTFE type' : '41 m overlap type'})</text>`;
    const bridge = st.failVcb && ph !== 'normal' && ph !== 'hatch' && (Math.abs(pp - 0) < 4 || Math.abs(pp - L) < 4);
    s += `<g class="nd s-${vcbOpen ? 'off' : 'live'} d-hv" transform="translate(${xs(pp) - 54},${y0 - 6}) scale(.9)"><g class="fig">${FG.fig('panto', vcbOpen ? 'off' : 'live').replace(/<line x1="0" y1="[34]"[^>]*>/, '')}</g></g>`;
    if (bridge) s += `<g class="flash" transform="translate(${xs(pp)},${y0})"><path d="M0-22L5-6L20-10L8 2L18 16L2 8L-6 22L-6 6L-22 4L-8-4L-14-18L-2-8Z"/><text class="lb" x="0" y="-28" text-anchor="middle">arc: phases bridged</text></g>`;
    s += `<g transform="translate(40,${y0 + 40})" class="nd s-${vcbOpen ? 'off' : 'live'} d-hv"><rect class="cb" width="150" height="76" rx="5"/><g class="fig" transform="translate(15,3) scale(.7)">${FG.fig('vcb', vcbOpen ? 'off' : 'live')}</g><text class="lb sm" x="75" y="62" text-anchor="middle">BU${st.selBU + 1} VCB: ${vcbOpen ? 'open' : st.failVcb && ph !== 'normal' ? 'stuck closed (fault)' : 'closed'}</text></g>`;
    const ft = st.failVcb ? ['Fault shown: the VCB did not open before the section. With the breaker closed the pantograph leaves the live wire', 'carrying current, so an arc forms. Overvoltage peaks and arcing are reported in studies of Chinese 25 kV EMUs (mechanism only). [RAILFORUM, PREPRINT-CN]'] : ['With the VCB open the pantograph leaves the live wire with about zero current, so there is no arc.', '[RAILFORUM, mechanism only]'];
    s += ft.map((q, i) => `<text class="note" x="210" y="${y0 + 62 + i * 13}">${q}</text>`).join('');
    /* section types at one scale */
    const ky = 346, sc = 9;
    s += `<text class="conttl" x="10" y="${ky}">Section types at one scale (dead length)</text>`;
    const typ = (y, name, len, ov) => `<line class="w a" x1="150" y1="${y}" x2="${200 + 0}" y2="${y}"/><line class="w dead" x1="200" y1="${y}" x2="${200 + len * sc}" y2="${y}"/><line class="w b" x1="${200 + len * sc}" y1="${y}" x2="${200 + len * sc + 70}" y2="${y}"/><rect class="isl" x="197" y="${y - 7}" width="6" height="14"/><rect class="isl" x="${197 + len * sc}" y="${y - 7}" width="6" height="14"/>${ov ? `<line class="w a" x1="150" y1="${y + 8}" x2="${200 + len * sc + 14}" y2="${y + 8}" stroke-dasharray="1 0" opacity=".0"/>` : ''}<text class="lb sm" x="10" y="${y + 4}">${name}</text><text class="axt" x="${200 + len * sc / 2}" y="${y - 12}" text-anchor="middle">${len} m</text>`;
    s += typ(378, 'Overlap type', 41, true) + typ(410, 'Short PTFE type', 5.16, false);
    s += `<text class="note" x="150" y="432">Overlap type: standard dead length 41 m [IR-GUIDE]; the air gaps at the two ends must never be bridged at the same time [EEEGUIDE].</text><text class="note" x="150" y="446">Short PTFE type: about 5.16 m dead length, preferred because trains rarely get stuck [IR-GUIDE].</text>`;
    /* phasors */
    const px = 940, py = 400, R = 56, a = st.angle, ta = (90 - a / 2) * Math.PI / 180, tb = (90 + a / 2) * Math.PI / 180, A = [px + R * Math.cos(ta), py - R * Math.sin(ta)], B = [px + R * Math.cos(tb), py - R * Math.sin(tb)], dv = 50 * Math.sin(a * Math.PI / 360);
    s += `<text class="conttl" x="${px - 110}" y="${ky}">Phase difference between adjacent zones</text><circle class="ph" cx="${px}" cy="${py}" r="${R}"/><line class="ph" x1="${px - R - 10}" y1="${py}" x2="${px + R + 10}" y2="${py}"/>`;
    s += `<line class="vA" x1="${px}" y1="${py}" x2="${A[0]}" y2="${A[1]}" marker-end="url(#mk-ac25kv)"/><line class="vB" x1="${px}" y1="${py}" x2="${B[0]}" y2="${B[1]}" marker-end="url(#mk-ac_secondary)"/><line class="vD" x1="${B[0]}" y1="${B[1]}" x2="${A[0]}" y2="${A[1]}"/>`;
    s += `<text class="lb sm" x="${A[0] + 6}" y="${A[1] + 12}">A 25 kV</text><text class="lb sm" x="${B[0] - 6}" y="${B[1] + 12}" text-anchor="end">B 25 kV</text><text class="lb" x="${px}" y="${py + R + 16}" text-anchor="middle">difference ≈ ${f1(dv)} kV at ${a}°</text><text class="note" x="${px}" y="${py + R + 28}" text-anchor="middle">bridging this = phase-to-phase short circuit [GENERAL]</text>`;
    const tog = `<div class="nsnotes"><div class="auxtog" role="group"><button data-fail="0" class="${st.failVcb ? '' : 'on'}" aria-pressed="${!st.failVcb}">VCB opens normally</button><button data-fail="1" class="${st.failVcb ? 'on' : ''}" aria-pressed="${st.failVcb}">What if the VCB fails to open?</button><label class="prm">phase angle <input type="range" id="nsAng" min="0" max="180" value="${a}" aria-label="Phase angle between adjacent zones"> <b class="mono" id="nsAngV">${a}°</b></label><span class="nsh">${badges([S('ACTM'), S('RDSO-SCADA'), G, S('RAILFORUM'), S('PREPRINT-CN')])}</span></div></div>`;
    return tog + `<div class="svgwrap tl">${wrapSvg('0 0 1100 490', s, 'Wayside layout with warning boards, pantograph close-up at the neutral section, section types and phasor diagram')}</div>${factsHtml(D.WAYSIDE)}`;
  }
  V.VIEWS.wayside = { label: 'D · Wayside', html: wayHtml, live: true, neutralBar: true, click(t) { const b = t.closest('[data-fail]'); if (!b) return false; st.failVcb = b.dataset.fail === '1'; V.paintStage(); return true; }, input(t) { if (t.id === 'nsAng') { st.angle = +t.value; const v = document.getElementById('nsAngV'); if (v) v.textContent = st.angle + '°'; V.paintLive(); return true; } return false; } };

  /* ═══════════════ Diagram E: ENS state machine ═══════════════ */
  const ENS_POS = { idle: [90, 70], armed: [280, 70], first: [470, 70], insec: [660, 70], past: [850, 70], allclosed: [850, 200], vcbopen: [1010, 200], stopped: [660, 200], cancel: [470, 200], nolamp: [280, 330], manual: [470, 330] };
  const NW = 140, NH = 54;
  const ENS_ROUTE = {
    'idle>armed': [[160, 70], [210, 70]], 'armed>first': [[350, 70], [400, 70]], 'first>insec': [[540, 70], [590, 70]], 'insec>past': [[730, 70], [780, 70]], 'past>allclosed': [[850, 97], [850, 173]],
    'allclosed>idle': [[880, 227], [880, 405], [50, 405], [50, 70], [20, 70]], 'armed>nolamp': [[280, 97], [280, 303]], 'nolamp>manual': [[350, 330], [400, 330]], 'manual>allclosed': [[540, 330], [820, 330], [820, 227]],
    'insec>stopped': [[660, 97], [660, 173]], 'stopped>cancel': [[590, 200], [540, 200]], 'cancel>idle': [[470, 173], [470, 140], [90, 140], [90, 97]], 'past>vcbopen': [[920, 70], [1010, 70], [1010, 173]], 'vcbopen>allclosed': [[940, 200], [920, 200]]
  };
  const STEP_STATE = { 1: 'idle', 2: 'armed', 3: 'armed', 4: 'first', 5: 'insec', 6: 'insec', 7: 'past', 8: 'allclosed' };
  function ensHtml() {
    const c = current(); const cur = st.ensState || (st.mode === 'neutral' ? STEP_STATE[c.step] : null);
    let s = '';
    D.ENS_EDGES.forEach((e, i) => {
      const pts = ENS_ROUTE[e.from + '>' + e.to], d = 'M' + pts.map(p => p.join(' ')).join('L');
      const mid = pts[Math.floor(pts.length / 2) - (pts.length % 2 === 0 ? 1 : 0)], nx = pts[Math.floor(pts.length / 2)], mp = [(mid[0] + nx[0]) / 2, (mid[1] + nx[1]) / 2];
      const nf = e.tags.some(t => t.k === 'NF');
      s += `<g class="ens-e${e.back ? ' back' : ''}${(cur && e.from === cur) ? ' act' : ''}"><path class="eb" d="${d}" marker-end="url(#mk-signal)"/><g data-tipraw="${esc(e.ev)}" tabindex="0" role="img" aria-label="Transition ${i + 1}: ${esc(e.ev)}"><circle class="nb${nf ? ' nf' : ''}" cx="${mp[0]}" cy="${mp[1]}" r="10"/><text class="nbt" x="${mp[0]}" y="${mp[1] + 4}" text-anchor="middle">${i + 1}</text></g></g>`;
    });
    D.ENS_STATES.forEach(n => {
      const p = ENS_POS[n.id], on = cur === n.id, branch = ['nolamp', 'manual', 'stopped', 'cancel', 'vcbopen'].indexOf(n.id) >= 0;
      s += `<g class="ens-s${on ? ' cur' : ''}${branch ? ' br' : ''}" data-ens="${n.id}" tabindex="0" role="button" aria-label="State ${esc(n.label)}, ${esc(n.sub)}; click to show step ${n.step}" transform="translate(${p[0] - NW / 2},${p[1] - NH / 2})"><rect class="cb" width="${NW}" height="${NH}" rx="9"/><text class="lb" x="${NW / 2}" y="22" text-anchor="middle">${esc(n.label)}</text><text class="sl" x="${NW / 2}" y="38" text-anchor="middle">${esc(n.sub.length > 28 ? n.sub.slice(0, 27) + '…' : n.sub)}</text>${on ? '<text class="sl" x="8" y="12">▶</text>' : ''}</g>`;
    });
    s += `<text class="note" x="20" y="430">Solid path: normal sequence. Dashed boxes: fallbacks from the generic-EMU course material; verify against the rake manual.</text>`;
    let h = `<div class="nsnotes"><div class="nsnote warn">${esc(D.STEP_NOTICE)} ${esc(D.VERIFY_NOTICE)}</div></div><div class="svgwrap tl">${wrapSvg('0 0 1100 440', s, 'ENS state machine: states are lamp and breaker conditions, arrows are driver or TCMS events')}</div>`;
    h += `<ol class="ensl">${D.ENS_EDGES.map((e, i) => `<li value="${i + 1}"><b>${D.ENS_STATES.find(x => x.id === e.from).label} → ${D.ENS_STATES.find(x => x.id === e.to).label}</b>: ${esc(e.ev)} ${badges(e.tags)}</li>`).join('')}</ol>`;
    h += `<div class="ensprev"><div class="ep1"><b>Highlighted on Diagram A</b>${schematic(current(), { mini: true })}</div><div class="ep2"><b>Highlighted on the timeline</b>${swim(560, 120, { mini: true })}</div></div>`;
    return h;
  }
  V.VIEWS.ens = {
    label: 'E · ENS states', html: ensHtml, live: true, neutralBar: true,
    click(t) { const x = t.closest('[data-ens]'); if (!x) return false; const s = D.ENS_STATES.find(q => q.id === x.dataset.ens); st.ensState = s.id; st.tab = 'steps'; st.node = null; V.jumpStep(s.step); return true; }
  };

  /* ═══════════════ Diagram F: load matrix ═══════════════ */
  const BUS = { '110VDC': '110 V DC', '415V3ph': '415 V 3-phase', '220VAC': '220 V AC', '110VAC': '110 V AC', other: 'bus not stated on the slide' };
  const ICON = (l) => /light|lamp/i.test(l.name) ? 'lamp' : /CCTV|PAPIS|alarm|communication/i.test(l.name) ? 'camera' : /door/i.test(l.name) ? 'door' : /compressor/i.test(l.name) ? 'compressor' : /blower|fan|ventilation/i.test(l.name) ? 'fan' : /pump|water/i.test(l.name) ? 'pump' : /RMPU|AC/.test(l.name) && /RMPU|AC compact|Cab AC/.test(l.name) ? 'rmpu' : /charg/i.test(l.name) ? 'charger' : /control|brake|anti-skid|ECU/i.test(l.name) ? 'tcms' : 'bus415';
  const GL = { on: ['●', 'on'], off: ['○', 'off'], nf: ['?', 'Not found'] };
  function matrixHtml() {
    const flt = st.loadFilter, rows = D.LOADS_T18.filter(l => !flt || (l.cls || []).indexOf(flt) >= 0);
    const chips = [['', 'All'], ['safety', 'Safety-critical'], ['pax', 'Passenger-visible'], ['thermal', 'Cooling / thermal']].map(c => `<button data-flt="${c[0]}" class="${(flt || '') === c[0] ? 'on' : ''}" aria-pressed="${(flt || '') === c[0]}">${c[1]}</button>`).join('');
    let h = `<div class="nsnotes"><div class="auxtog">${chips}<span class="nsh">${badges([S('SSB', '46–48'), S('T18-PROP')])} Train-18 rows only; LHB is listed separately in the Loads tab.</span></div></div><div class="mxwrap"><table class="nsmx"><thead><tr><th>Device</th><th>Normal running</th><th>Neutral section<br>Gen-1</th><th>Neutral section<br>later rakes</th><th>Why / duration</th></tr></thead><tbody>`;
    ['110VDC', '415V3ph', '220VAC', '110VAC', 'other'].forEach(bus => {
      const g = rows.filter(l => l.bus === bus); if (!g.length) return;
      h += `<tr class="grp"><th colspan="5">${BUS[bus]}</th></tr>`;
      g.forEach(l => {
        const n = GL[l.stateInNeutral], lat = l.later === 'on' ? ['●†', 'on, per deck'] : GL[l.later] || GL.nf;
        const dur = l.duration ? `<span class="dbar" title="${l.durLabel} ${'[SSB]'}"><i style="width:${l.duration / 60 * 100}%"></i></span> ${l.durLabel} ` : '';
        h += `<tr><td class="dev"><svg viewBox="0 0 120 64" class="ico s-${l.stateInNeutral}" aria-hidden="true">${FG.fig(ICON(l), l.stateInNeutral)}</svg><span>${esc(l.name)}${l.inferred ? '<sup>*</sup>' : ''}</span></td>
          <td class="g on" title="on"><b>●</b> on</td><td class="g ${l.stateInNeutral}" title="${n[1]}"><b>${n[0]}</b> ${n[1]}${l.inferred ? ' (inferred)' : ''}</td><td class="g ${l.later === 'on' ? 'on' : l.later || 'nf'}" title="${esc(l.laterNote || 'Later-rake behaviour: Not found')}"><b>${lat[0]}</b> ${lat[1]}</td>
          <td>${dur}${esc(l.why || '')} ${badges(l.tags)}${l.laterNote ? `<br><small>† ${esc(l.laterNote)}</small>` : ''}</td></tr>`;
      });
    });
    return h + `</tbody></table></div><p class="nsh">● on · ○ off · ? Not found · * inferred from the bus, not individually named on slide 47 · † the deck says the toilet-water pause is fixed by a 415 V bus; how it is powered is Not found. “Normal running” is ● for every device by definition.</p>`;
  }
  V.VIEWS.matrix = { label: 'F · Load matrix', html: matrixHtml, click(t) { const b = t.closest('[data-flt]'); if (!b) return false; st.loadFilter = b.dataset.flt || null; V.paintStage(); return true; } };

  /* ═══════════════ Diagram G: four modes side by side ═══════════════ */
  function compareHtml() {
    const sets = [['motoring', 'Motoring: OHE → motors', V.D.STATES.motoring, D.FLOW.motoring], ['regenerating', 'Regenerating: motors → OHE', D.STATES.regenerating, D.FLOW.regenerating], ['chopper', 'Chopper: motors → resistor', D.STATES.chopper, D.FLOW.chopper],
      ['neutral', 'Neutral section: battery → control; OHE path dead', D.STATES.ns_dead, D.FLOW.ns_dead]];
    return `<div class="nsnotes"><span class="nsh">Arrows only. Click a miniature to open that mode. ${badges([S('T18-PROP'), S('SSB'), G])}</span></div><div class="cmp4">${sets.map(q => `<button class="cmpc" data-cmp="${q[0]}" aria-label="Open mode: ${esc(q[1])}"><b>${esc(q[1])}</b>${schematic({ states: q[2], flow: q[3], label: q[1], open: q[0] === 'neutral' }, { mini: true })}</button>`).join('')}</div>`;
  }
  V.VIEWS.compare = { label: 'G · Compare modes', html: compareHtml, click(t) { const b = t.closest('[data-cmp]'); if (!b) return false; V.setMode(b.dataset.cmp); V.setView('schem'); return true; } };

  /* order the tabs */
  const order = ['schem', 'aux', 'timeline', 'wayside', 'ens', 'matrix', 'compare'], VW = {}; order.forEach(k => VW[k] = V.VIEWS[k]);
  Object.keys(V.VIEWS).forEach(k => delete V.VIEWS[k]); order.forEach(k => V.VIEWS[k] = VW[k]);
})(typeof window !== 'undefined' ? window : globalThis);
