/* View H: TC roof. Side view of the pantograph under the OHE, end view with pan head and mast, air system,
   roof line-up. All facts come from nsroofdata.js; the drawing is schematic and not to scale. */
(function (root) {
  'use strict';
  const V = root.NSV; if (!V || !root.NSD || !root.NSD.ROOF) return;
  const { st, D, FG, esc } = V;
  /* plain list: no source badges here; only a missing fact is marked */
  const factsHtml = fs => `<ul class="rfl">${fs.filter(f => !f.tags.some(t => t.k === 'NF')).map(f => `<li>${esc(f.text)}</li>`).join('')}</ul>`;
  const R = D.ROOF, P = {}; R.PARTS.forEach(p => P[p.id] = p);
  st.roofSel = st.roofSel || 'panhead';

  /* clickable part wrapper */
  const part = (id, inner, label) => `<g class="rp${st.roofSel === id ? ' sel' : ''}" data-rp="${id}" tabindex="0" role="button" aria-label="${esc(P[id].name)}"><title>${esc(P[id].name)}</title>${inner}${label || ''}</g>`;
  const call = (id, n, x, y) => `<g class="rcall" data-rp="${id}"><circle cx="${x}" cy="${y}" r="8"/><text x="${x}" y="${y + 3}" text-anchor="middle">${n}</text></g>`;
  const tube = (d, col) => `<path class="tb-o" d="${d}"/><path class="tb tb-${col}" d="${d}"/>`;
  const NUM = { panhead: 1, strips: 2, shunt: 3, upper: 4, lower: 5, guide: 6, coupling: 7, base: 8, basebrg: 9, bellow: 10, damper: 11, buffer: 12, insul: 13, hvhook: 14, add: 15, ord: 16, hose: 17 };

  function sideView() {
    const roofY = 380;
    let s = `<text class="conttl" x="10" y="16">Side view, looking across the track: pantograph (WBL22.03 manual layout) on the TC roof, raised. Schematic, not to scale.</text>`;
    /* OHE */
    s += part('messenger', `<path class="w" d="M10 34Q160 46 310 34T620 34" /><path class="hit" d="M10 34Q160 46 310 34T620 34"/>`);
    s += part('contact', `<line class="w a" x1="10" y1="70" x2="620" y2="70"/><line class="hit" x1="10" y1="70" x2="620" y2="70"/>`);
    [60, 140, 220, 330, 440, 520, 590].forEach((x, i) => { const y0 = 34 + 8 * Math.sin((x - 10) / 150); s += part('dropper', `<line class="drp" x1="${x}" y1="${y0 + 4}" x2="${x}" y2="70"/><line class="hit" x1="${x}" y1="${y0 + 4}" x2="${x}" y2="70"/>`); });
    s += `<text class="lb sm" x="16" y="26">messenger wire</text><text class="lb sm" x="16" y="62">contact wire</text><text class="lb sm" x="62" y="52">dropper</text>`;
    /* roof, insulators, base frame */
    s += `<rect class="roofb" x="30" y="${roofY}" width="590" height="22"/><text class="lb sm" x="40" y="${roofY + 15}">roof of the trailer coach (TC)</text>`;
    s += part('insul', `<g class="ins"><rect x="214" y="338" width="24" height="42" rx="3"/><rect x="404" y="338" width="24" height="42" rx="3"/>${[344, 351, 358, 365, 372].map(y => `<line x1="210" y1="${y}" x2="242" y2="${y}"/><line x1="400" y1="${y}" x2="432" y2="${y}"/>`).join('')}</g>`);
    s += part('base', `<rect class="bfr" x="196" y="322" width="250" height="16" rx="2"/>`);
    s += part('buffer', `<rect class="bufr" x="406" y="312" width="26" height="10" rx="2"/>`);
    s += part('basebrg', `<circle class="brg" cx="300" cy="318" r="7"/><circle class="brg" cx="410" cy="204" r="7"/>`);
    /* frames */
    s += part('lower', `<line class="frm" x1="300" y1="318" x2="410" y2="204"/><circle class="cam" cx="300" cy="318" r="14"/>`);
    s += part('upper', `<line class="frm" x1="410" y1="204" x2="292" y2="92"/>`);
    s += part('coupling', `<line class="rod" x1="262" y1="322" x2="372" y2="208"/><line class="rod" x1="372" y1="208" x2="410" y2="204"/>`);
    s += part('guide', `<line class="rod g" x1="320" y1="300" x2="342" y2="226"/>`);
    s += part('damper', `<g class="dmp"><line x1="338" y1="322" x2="360" y2="262"/><rect x="341" y="276" width="9" height="30" rx="2" transform="rotate(20 345 291)"/></g>`);
    /* bellow with cable over cam */
    s += part('bellow', `<g class="blw"><path d="M236 322V306l10-4-10-4 10-4-10-4 10-4v-8"/><path d="M262 322V306l-10-4 10-4-10-4 10-4-10-4v-8" /><path class="cab" d="M249 270 Q 280 262 292 308"/></g>`);
    /* pan head and strips */
    s += part('panhead', `<rect class="phd" x="250" y="76" width="84" height="16" rx="3"/>`);
    s += part('strips', `<rect class="crb" x="258" y="71" width="26" height="5"/><rect class="crb" x="300" y="71" width="26" height="5"/>`);
    /* shunts */
    s += part('shunt', `<path class="shn" d="M286 318Q250 345 214 322"/><path class="shn" d="M318 300Q368 270 396 210"/><path class="shn" d="M404 196Q360 170 306 96"/>`);
    /* HV hook-up and VCB */
    s += part('hvhook', `<rect class="hvh" x="196" y="308" width="16" height="14" rx="2"/><path class="hvc" d="M196 314H150"/>`);
    s += part('vcb', `<g class="nd s-live d-hv"><rect class="cb" x="40" y="296" width="110" height="64" rx="4"/><g class="fig" transform="translate(48,300) scale(.78)">${FG.fig('vcb', 'live')}</g></g><text class="lb sm" x="95" y="356" text-anchor="middle">VCB, earthing switch</text>`);
    s += `<path class="hvc" d="M95 360V372" marker-end="url(#mk-ac25kv)"/><text class="lb sm" x="104" y="376">to transformer</text>`;
    /* air system */
    s += part('add', `<rect class="vlv" x="440" y="324" width="34" height="14" rx="2"/><path class="tb tb-green" d="M440 331H430" /><path class="tb tb-green" style="stroke-dasharray:3 3" d="M318 312 L 404 200 L 302 96"/>`);
    s += part('ord', `<rect class="vlv" x="440" y="306" width="30" height="14" rx="2"/><path class="clp" d="M380 232l10-6 6 10z"/><path class="tb tb-blue" d="M440 313H428V300"/>`);
    s += part('hose', `${tube('M196 331H110', 'white')}${tube('M196 345H120', 'green')}${tube('M196 352H128', 'blue')}`);
    /* callouts */
    [['panhead', 342, 76], ['strips', 292, 56], ['shunt', 360, 160], ['upper', 330, 128], ['lower', 332, 276], ['guide', 308, 262], ['coupling', 234, 262], ['base', 296, 346], ['basebrg', 318, 332], ['bellow', 226, 290], ['damper', 378, 290], ['buffer', 462, 306], ['insul', 190, 366], ['hvhook', 180, 300], ['add', 490, 338], ['ord', 488, 313], ['hose', 150, 322]].forEach(([id, x, y]) => { if (id === 'shunt' || id === 'basebrg') return; s += call(id, NUM[id], x, y); });
    s += call('shunt', NUM.shunt, 372, 192) + call('basebrg', NUM.basebrg, 322, 306);
    s += `<text class="note" x="10" y="410">Air lines: white = lift (3), green = ADD signal (4), blue = ORD signal (5). The four insulators are shown as two in side view (see plan, right).</text>`;
    return s;
  }

  function endView() {
    const ox = 690;
    let s = `<text class="conttl" x="${ox}" y="16">End view, looking along the track</text>`;
    /* OHE end */
    s += `<g class="rp${st.roofSel === 'mast' ? ' sel' : ''}" data-rp="mast" tabindex="0" role="button" aria-label="Mast, cantilever, registration arm"><title>Mast, cantilever, registration arm</title><rect class="mst" x="1050" y="30" width="10" height="350"/><line class="cnt" x1="1050" y1="44" x2="905" y2="44"/><line class="cnt" x1="1050" y1="64" x2="905" y2="44"/><line class="cnt" x1="1050" y1="100" x2="906" y2="78"/><rect class="hit" x="900" y="26" width="165" height="86" fill="transparent"/></g>`;
    s += part('messenger', `<circle class="wd" cx="905" cy="44" r="4"/>`) + part('dropper', `<line class="drp" x1="905" y1="48" x2="905" y2="76"/>`) + part('contact', `<circle class="wd a" cx="905" cy="78" r="3.5"/>`);
    s += `<text class="lb sm" x="896" y="40" text-anchor="end">messenger wire</text><text class="lb sm" x="896" y="62" text-anchor="end">dropper</text><text class="lb sm" x="896" y="84" text-anchor="end">contact wire</text><text class="lb sm" x="1040" y="22" text-anchor="end">cantilever, registration arm</text><text class="lb sm" x="1040" y="250" text-anchor="end">mast</text>`;
    /* pantograph end */
    s += `<rect class="roofb" x="${ox}" y="380" width="360" height="22"/>`;
    s += part('insul', `<g class="ins"><rect x="808" y="340" width="22" height="40" rx="3"/><rect x="900" y="340" width="22" height="40" rx="3"/></g>`);
    s += part('base', `<rect class="bfr" x="798" y="328" width="134" height="12" rx="2"/>`);
    s += part('upper', `<rect class="frm2" x="858" y="108" width="14" height="220"/>`);
    s += part('panhead', `<path class="phd" d="M770 108H962Q972 108 972 98V94H760V98Q760 108 770 108Z"/><line class="phd" x1="760" y1="94" x2="752" y2="82"/><line class="phd" x1="972" y1="94" x2="980" y2="82"/>`);
    s += part('strips', `<rect class="crb" x="808" y="88" width="114" height="6"/>`);
    s += `<text class="lb sm" x="${ox + 4}" y="140">pan head 1800 ± 10 mm</text><text class="lb sm" x="${ox + 4}" y="154">carbon strip 1030 mm long</text>`;
    s += ``;
    s += `<text class="note" x="${ox}" y="420">Wire height, stagger and mast layout are not drawn to scale.</text>`;
    /* plan inset: 4 insulators */
    s += `<g transform="translate(${ox + 8},200)"><text class="conttl" x="0" y="-8">Plan of base frame</text><rect class="bfr" x="0" y="0" width="86" height="54" rx="3"/>${[[10, 10], [76, 10], [10, 44], [76, 44]].map(([x, y]) => `<circle class="ins2" cx="${x}" cy="${y}" r="6"/>`).join('')}<text class="lb sm" x="43" y="31" text-anchor="middle">4 insulators</text></g>`;
    return s;
  }

  function airView() {
    const y0 = 458;
    let s = `<text class="conttl" x="10" y="${y0 - 14}">Pantograph air system (manual of model WBL22.03)</text>`;
    s += part('pbox', `<rect class="pbx" x="250" y="${y0}" width="260" height="168" rx="6"/><text class="lb" x="380" y="${y0 + 16}" text-anchor="middle">Pneumatic control box</text>`);
    const comp = ['Filter', 'Throttle valve ×2', 'Safety valve ×2', '3/2-way valve', 'Regulator 1–8 bar', 'Pressure switch ×2'];
    comp.forEach((t, i) => { const x = 260 + (i % 2) * 124, y = y0 + 28 + Math.floor(i / 2) * 38; s += `<rect class="cmp" x="${x}" y="${y}" width="116" height="30" rx="3"/><text class="lb sm" x="${x + 58}" y="${y + 19}" text-anchor="middle">${t}</text>`; });
    s += `<text class="note" x="380" y="${y0 + 150}" text-anchor="middle">internal piping not shown</text><text class="note" x="380" y="${y0 + 162}" text-anchor="middle">Harting connector to the vehicle</text>`;
    /* ports and tubes */
    s += tube(`M60 ${y0 + 40}H250`, 'grey') + `<text class="lb sm" x="60" y="${y0 + 32}">AIR IN (min 6 bar, dry, oil-free)</text>`;
    s += tube(`M60 ${y0 + 76}H250`, 'green') + `<text class="lb sm" x="60" y="${y0 + 68}">From ADD (green, 4)</text>`;
    s += tube(`M60 ${y0 + 112}H250`, 'blue') + `<text class="lb sm" x="60" y="${y0 + 104}">From ORD (blue, 5)</text>`;
    s += tube(`M510 ${y0 + 60}H600`, 'white') + `<text class="lb sm" x="520" y="${y0 + 52}">To air bellow</text><text class="lb sm" x="520" y="${y0 + 74}">(white, 3)</text>`;
    s += `<text class="note" x="10" y="${y0 + 190}">Raise: 5.5 bar minimum, raise/lower within 10 s. Tubes cross to the roof through the 1000 mm HV insulating hose.</text>`;
    return s;
  }

  function lineup() {
    const x0 = 670, y0 = 470;
    let s = `<text class="conttl" x="${x0}" y="${y0 - 28}">Roof line-up for the current path</text>`;
    const box = (x, id, lb, st_) => `<g transform="translate(${x0 + x},${y0})" class="nd s-${st_} d-hv"><rect class="cb" width="92" height="72" rx="5"/><g class="fig" transform="translate(-4,0) scale(.8)">${FG.fig(id, st_)}</g><text class="lb sm" x="46" y="66" text-anchor="middle">${lb}</text></g>`;
    s += box(0, 'ohe', '25 kV OHE', 'live') + box(112, 'panto', 'Pantograph', 'live') + box(224, 'vcb', 'VCB', 'live') + box(336, 'xfmr', 'Transformer', 'live');
    [92, 204, 316].forEach(x => s += `<path class="ar" d="M${x0 + x + 2} ${y0 + 36}H${x0 + x + 18}" marker-end="url(#mk-ac25kv)"/>`);
    s += `<text class="note" x="${x0}" y="${y0 + 92}">Pantograph and VCB sit on the TC roof; the transformer is on the TC underframe. TCMS raises pairs 1 and 4 or 2 and 3.</text>`;
    s += `<text class="note" x="${x0}" y="${y0 + 106}">Raising air for the pantograph comes from the auxiliary compressor on the 110 V bus (see view A).</text>`;
    s += `<rect class="chk" x="${x0}" y="${y0 + 120}" width="430" height="50" rx="4"/><text class="lb sm" x="${x0 + 8}" y="${y0 + 136}">Roof rule: switch off OHE current, prevent switch-back on,</text><text class="lb sm" x="${x0 + 8}" y="${y0 + 150}">lower the pantograph, and leave no tools on the roof.</text>`;
    return s;
  }

  function html() {
    const svg = `<svg class="nssvg" viewBox="0 0 1100 700" role="img" aria-label="TC roof: pantograph side view under the OHE, end view, air system and current path line-up" preserveAspectRatio="xMidYMid meet"><defs><marker id="mk-ac25kv" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>${sideView()}${endView()}${airView()}${lineup()}</svg>`;
    const p = P[st.roofSel] || P.panhead;
    const grp = { ohe: 'OHE', panto: 'Pantograph', hv: 'HV and VCB', air: 'Air system' };
    const chips = ['ohe', 'panto', 'hv', 'air'].map(g => `<div class="rgrp"><b>${grp[g]}</b>${R.PARTS.filter(x => x.grp === g).map(x => `<button type="button" data-rp="${x.id}" class="${x.id === st.roofSel ? 'on' : ''}">${esc(x.name)}</button>`).join('')}</div>`).join('');
    const tech = `<div class="nsnotes rcols"><div><h4>Pantograph data</h4>${factsHtml(R.TECH)}</div><div><h4>Before work on the roof</h4>${factsHtml(R.SAFETY)}<h4>Start-up checklist</h4>${factsHtml(R.CHECKS)}</div><div><h4>Generic pantograph labels</h4>${factsHtml(R.GENERIC)}</div></div>`;
    return `<div class="nsnotes"><span class="nsh">Click a part in the drawing or in the list; its details open in the right panel. The drawing is schematic. Part names and data are from the pantograph manual, the supplied labelled figure and the roof photo.</span></div><div class="svgwrap tl">${svg}</div><div class="rchips">${chips}</div>${tech}`;
  }

  const GRP = { ohe: 'Overhead equipment', panto: 'Pantograph', hv: 'HV and VCB', air: 'Air system' };
  V.ext.roofPane = () => { const p = P[st.roofSel] || P.panhead; return `<button class="nsback" data-back="1">← Back</button><div class="ttl">${esc(p.name)}</div><div class="lyl">${GRP[p.grp]}</div><h4>Facts</h4>${factsHtml(p.facts)}`; };
  const pick = (t) => { const g = t.closest('[data-rp]'); if (!g) return false; st.roofSel = g.dataset.rp; st.roofShown = true; V.paintStage(); V.renderSide(); return true; };
  V.VIEWS.roof = { label: 'H · TC roof', html, click: pick };
  const order = ['schem', 'roof', 'aux', 'timeline', 'wayside', 'ens', 'matrix', 'compare'], VW = {}; order.forEach(k => VW[k] = V.VIEWS[k]);
  Object.keys(V.VIEWS).forEach(k => delete V.VIEWS[k]); order.forEach(k => { if (VW[k]) V.VIEWS[k] = VW[k]; });
})(typeof window !== 'undefined' ? window : globalThis);
