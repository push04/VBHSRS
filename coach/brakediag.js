/* Brake piping diagram explorer.
   The circuit is data (coach/brakediag-dtc.js): parts with tags, pipes with media and sizes, blocks, lessons.
   This file draws it as SVG with its own symbols and adds search, pan and zoom, medium filters, click-to-explain,
   "what is connected" highlighting and guided lessons with animated air flow. Scoped to .mbox.bd. */
window.BrakeDiag = (function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const MED = {
    MR: { n: 'Main reservoir air (MR)', c: '#1D4ED8' },
    BP: { n: 'Brake pipe (BP)', c: '#E8890C' },
    BC: { n: 'Brake cylinder pressure (BC)', c: '#16A34A' },
    PB: { n: 'Parking brake release', c: '#DC2626' },
    AS: { n: 'Air from the compressor', c: '#334155' },
    CT: { n: 'Pilot, control and supply lines', c: '#64748B' }
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const BI = {
    A06: ['Air supply', 'Makes, dries and cleans the compressed air for the whole train.'],
    D00: ['Driver\'s equipment', 'The driver\'s brake controls and the horns.'],
    B01: ['Parking brake panel', 'Releases and applies the spring parking brake.'],
    B07: ['Traction cut-out', 'Stops traction power when air pressure is too low.'],
    B36: ['Reservoirs', 'Air stores for the brake supply and the air suspension.'],
    B03: ['Brake control unit', 'Turns the brake demand into brake cylinder pressure.'],
    B04: ['Brake control unit', 'Turns the brake demand into brake cylinder pressure.'],
    B02: ['Distributor valve panel', 'The pneumatic backup brake, and the load signal from the air springs.'],
    B31: ['Air suspension', 'The air springs that carry the car body, with their height valves.'],
    B32: ['Air suspension', 'The air springs that carry the car body, with their height valves.'],
    B33: ['Air suspension', 'The air springs that carry the car body, with their height valves.'],
    BG1: ['Bogie 1 brakes', 'Wheel slide protection, hoses, calipers and discs of the first bogie.'],
    BG2: ['Bogie 2 brakes', 'Wheel slide protection, hoses, calipers and discs of the second bogie.'],
    U11: ['Pantograph air', 'A small compressor circuit for the pantograph and the vacuum circuit breaker.'],
    EL: ['Electrical units', 'They command the brakes. No air lines.'], EL1: ['Alarm', 'Passenger alarm. No air lines.'], EL2: ['Brake electronics', 'They command the brakes. No air lines.']
  };
  let D = null, host = null, svg = null, gOv, gPipes, gParts, gBlocks, gLbl, vb = { x: 0, y: 0, w: 1600, h: 1130 }, under = null, anim = 0, tip = null, wrap = null;
  const st = { type: 'dtc', blk: null, sel: null, med: { MR: 1, BP: 1, BC: 1, PB: 1, AS: 1, CT: 1 }, labels: true, sizes: false, hops: 0, lesson: null, step: 0, q: '', playing: true };

  /* ───────── symbols, drawn in a 24 by 24 box centred on 0,0 ───────── */
  const S = {
    comp: '<circle r="11"/><path d="M-8 -3 L8 -7 M-8 3 L8 7"/>',
    motor: '<circle r="9"/><text class="sl" y="3.5" text-anchor="middle">M</text>',
    inlet: '<path d="M0 6 V-4 M0 -4 L-5 -10 M0 -4 L5 -10"/>',
    hose: '<path d="M-11 0 Q0 11 11 0"/>',
    safety: '<path d="M-5 8 L5 8 L0 0 Z M-5 -8 L5 -8 L0 0 Z"/><path d="M-9 0 H-13 L-10 -3 L-7 3 L-4 -3 L-1 3"/>',
    dryer: '<path d="M-11 10 V-6 L-7 -10 H7 L11 -6 V10 Z M0 -10 V6"/><path d="M-11 0 H-6 L-8 -3 L-5 3 L-7 0"/>',
    filter: '<path d="M-11 -6 H11 V6 H-11 Z M-11 0 H2 M2 -4 L6 0 L2 4"/>',
    check: '<path d="M-11 -6 H11 V6 H-11 Z M-6 4 L6 -4"/>',
    res: '<path d="M-17 -8 Q-17 -12 -12 -12 H12 Q17 -12 17 -8 V8 Q17 12 12 12 H-12 Q-17 12 -17 8 Z"/>',
    drain: '<path d="M0 -11 L11 0 L0 11 L-11 0 Z"/>',
    sil: '<path d="M-11 -7 H11 V7 H-11 Z M-6 -7 V7 M-2 -7 V7 M2 -7 V7 M6 -7 V7"/>',
    mv: '<path d="M-6 -10 L6 -10 L0 0 Z M-6 10 L6 10 L0 0 Z"/><path d="M8 0 H12 M12 -6 H20 V6 H12 Z M13 5 L19 -5"/>',
    cock: '<path d="M-11 -7 L11 7 V-7 L-11 7 Z"/>',
    cocksw: '<path d="M-11 -7 L11 7 V-7 L-11 7 Z M-4 -9 V-14 M4 -9 V-14 M-8 -14 H8"/>',
    test: '<circle r="6"/>',
    trans: '<path d="M-10 -10 H10 V10 H-10 Z M-10 10 L10 -10"/><text class="sl" x="-6" y="-2">I</text><text class="sl" x="2" y="8">P</text>',
    psw: '<path d="M-5 0 H5 V12 H-5 Z M0 0 V-8 M-7 -8 H7 M-7 -12 H7"/>',
    gauge: '<circle r="10"/><path d="M-5 5 L5 -5 M-5 -5 L5 5"/>',
    horn: '<path d="M-10 -5 H-2 V5 H-10 Z M-2 -5 L9 -9 V9 L-2 5"/>',
    dcv: '<path d="M-11 -7 H11 V7 H-11 Z M-11 -7 L11 7 M-11 7 L11 -7"/><path d="M-8 -11 H8 M-8 -11 L-5 -13 M-8 -11 L-5 -9 M8 -11 L5 -13 M8 -11 L5 -9"/>',
    relay: '<path d="M-15 -11 H15 V11 H-15 Z"/><text class="sl" y="4" text-anchor="middle">KR</text>',
    prv: '<path d="M-5 8 L5 8 L0 0 Z M-5 -8 L5 -8 L0 0 Z"/><path d="M8 0 H11 L13 -3 L16 3 L18 -3 L20 0"/>',
    cyl: '<path d="M-12 -9 H8 V9 H-12 Z M8 -5 H14 M-12 0 H-16"/><path d="M-2 -9 V9"/>',
    cylp: '<path d="M-12 -9 H8 V9 H-12 Z M8 -5 H14 M-12 0 H-16 M-2 -9 V9"/><path d="M-14 12 L-10 18 L-6 12 L-2 18 L2 12 L6 18"/>',
    speed: '<circle r="8"/><path d="M-5 2 H-2 V-3 H2 V2 H5"/>',
    orifice: '<path d="M-5 -6 Q0 0 -5 6 M5 -6 Q0 0 5 6"/>',
    dump: '<path d="M-6 -10 L6 -10 L0 0 Z M-6 10 L6 10 L0 0 Z"/><path d="M-8 0 H-12 M-20 -6 H-12 V6 H-20 Z M8 0 H12 M12 -6 H20 V6 H12 Z"/>',
    spring: '<circle r="10"/><text class="sl" y="3.5" text-anchor="middle">AS</text>',
    lv: '<path d="M-6 -11 H6 V11 H-6 Z M-9 4 H-6 M9 -4 H6"/><path d="M0 -4 V4 M-2 -2 L0 -4 L2 -2 M-2 2 L0 4 L2 2"/>',
    box: '<path d="M-16 -11 H16 V11 H-16 Z"/>',
    stv: '<path d="M-16 -13 H16 V13 H-16 Z"/><text class="sl" y="4" text-anchor="middle">STV</text>',
    shuttle: '<path d="M-9 -7 H9 V7 H-9 Z M-9 -7 L9 7 M-9 7 L9 -7"/>',
    pcyl: '<path d="M-5 -8 H5 V8 H-5 Z M-5 0 H5 M0 -8 V-13"/>',
    valve2: '<path d="M-6 -10 L6 -10 L0 0 Z M-6 10 L6 10 L0 0 Z"/>',
    btn: '<path d="M-8 -4 H8 V8 H-8 Z M0 -4 V-10 M-5 -10 H5"/>',
    sw: '<path d="M-10 6 H10 M-10 6 L6 -8"/>',
    port: '<circle r="4.2" class="pt"/>',
    node: '<circle r="2.6" class="nd"/>',
    cpl: '<path d="M-4 -12 H4 V12 H-4 Z"/>',
    disc: '<circle r="10"/><circle r="4"/>'
  };
  const THRU = { hose: 1, cock: 1, cocksw: 1, test: 1, node: 1, port: 1, filter: 1, dryer: 1, check: 1, orifice: 1, sil: 1, drain: 1, cpl: 1 };

  /* ───────── build the model from the data ───────── */
  function model() {
    const byTag = {}, nodes = {}, adj = {};
    D.parts.forEach(p => { byTag[p.t] = p; });
    D.nodes && Object.keys(D.nodes).forEach(k => { nodes[k] = D.nodes[k]; });
    const at = it => typeof it === 'string' ? (byTag[it] ? [byTag[it].x, byTag[it].y] : nodes[it]) : it;
    D.pipes.forEach(pp => {
      pp.xy = pp.pts.map(at);
      pp.items = pp.pts.filter(it => typeof it === 'string');
      for (let i = 0; i < pp.items.length - 1; i++) {
        const a = pp.items[i], b = pp.items[i + 1]; (adj[a] = adj[a] || []).push({ to: b, pipe: pp }); (adj[b] = adj[b] || []).push({ to: a, pipe: pp });
      }
    });
    D.byTag = byTag; D.nodeXY = nodes; D.adj = adj;
  }
  /* lay the data over the real sheet: every connection follows the drawn lines (scripts/build_brakesheets.py) */
  function useSheet(sh) {
    D.sheet = sh; D.w = sh.w; D.h = sh.h;
    const broken = new Set(sh.broken);
    D.pipes.forEach(pp => { if (sh.routes[pp.id]) pp.pts = sh.routes[pp.id]; pp.broken = broken.has(pp.id); });
  }
  const SHEETINK = { MR: '0,0,1', BP: '1,0.75,0', BC: '0.43,0.87,0', PB: '0.87,0,0.22' };
  const rgb = c => 'rgb(' + c.map(v => Math.round(v * 255)).join(',') + ')';
  function drawSheet() {
    const g = el('g', { class: 'base', 'aria-hidden': 'true' });
    D.sheet.paths.forEach(p => {
      const ink = c => !c ? 'none' : c.every(v => v === 0) ? 'currentColor' : c.every(v => v === 1) ? 'var(--bdpaper,#fff)' : rgb(c);
      const a = { d: p.d, fill: ink(p.f), stroke: ink(p.s) };
      if (p.s) { a['stroke-width'] = p.w || .2; a['stroke-linecap'] = 'round'; }
      const med = p.s && Object.keys(MED).find(k => k !== 'CT' && k !== 'AS' && SHEETINK[k] === p.s.join()); if (med) a['data-m'] = med;
      g.appendChild(el('path', a));
    });
    return g;
  }
  /* neighbours of a part, looking through junctions */
  function near(tag) {
    const out = [], seen = new Set([tag]);
    (D.adj[tag] || []).forEach(e => {
      let cur = e.to, prev = tag, pipes = [e.pipe], guard = 0;
      const walk = (c, pv, ps, g) => {
        if (g > 40) return;
        if (D.byTag[c] && D.byTag[c].k !== 'node' && D.byTag[c].n) { if (!seen.has(c)) { seen.add(c); out.push({ tag: c, pipes: ps }); } return; }
        (D.adj[c] || []).forEach(n2 => { if (n2.to !== pv) walk(n2.to, c, ps.concat(n2.pipe), g + 1); });
      };
      walk(cur, prev, pipes, guard);
    });
    return out;
  }
  /* everything reachable by following air through passive parts of the same line */
  function follow(tag, hops) {
    const parts = new Set([tag]), pipes = new Set(); let frontier = [tag];
    for (let h = 0; h < Math.max(1, hops) && frontier.length; h++) {
      const nx = [];
      frontier.forEach(t => (D.adj[t] || []).forEach(e => {
        pipes.add(e.pipe.id); if (!parts.has(e.to)) { parts.add(e.to); const p = D.byTag[e.to]; if (!p || THRU[p.k] || h < 0) nx.push(e.to); else if (h === 0) { /* stop at active part */ } }
      }));
      frontier = nx;
    }
    return { parts, pipes };
  }

  /* ───────── drawing ───────── */
  const el = (n, a, h) => { const e = document.createElementNS(NS, n); if (a) Object.keys(a).forEach(k => e.setAttribute(k, a[k])); if (h != null) e.innerHTML = h; return e; };
  function route(xy) {
    const o = [xy[0]];
    for (let i = 1; i < xy.length; i++) {
      const a = xy[i - 1], b = xy[i];
      if (Math.abs(a[0] - b[0]) > .6 && Math.abs(a[1] - b[1]) > .6) o.push([b[0], a[1]]);
      o.push(b);
    }
    return o;
  }
  function draw() {
    svg.innerHTML = ''; const sh = !!D.sheet; svg.classList.toggle('sheet', sh);
    const defs = el('defs', null, '<style>.bdsvg text{font-family:"IBM Plex Sans",system-ui,sans-serif}.bdsvg .sl{font-size:9px;font-weight:700;fill:currentColor;stroke:none}</style>');
    svg.appendChild(defs);
    under.innerHTML = ''; if (sh) under.appendChild(drawSheet());
    gBlocks = el('g', { class: 'gb' }); gPipes = el('g', { class: 'gp' }); gParts = el('g', { class: 'gq' }); gLbl = el('g', { class: 'gl' });
    svg.appendChild(gBlocks); svg.appendChild(gPipes); svg.appendChild(gParts); svg.appendChild(gLbl); gOv = el('g', { class: 'gov' }); svg.appendChild(gOv);
    if (!sh) D.blocks.forEach(b => {
      gBlocks.appendChild(el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 3, class: 'blk' + (b.tone ? ' ' + b.tone : ''), 'data-b': b.id }));
      gBlocks.appendChild(el('text', { x: b.x + 4, y: b.y + b.h - 4, class: 'blt' }, esc(b.id + (b.n ? '  ' + b.n : ''))));
    });
    const seen = {};
    D.blocks.forEach(b => {
      const i = BI[b.id]; if (sh || !i || seen[b.id]) return; seen[b.id] = 1;
      const all = D.blocks.filter(q => q.id === b.id), x0 = Math.min(...all.map(q => q.x)), y0 = Math.min(...all.map(q => q.y)), x1 = Math.max(...all.map(q => q.x + q.w)), y1 = Math.max(...all.map(q => q.y + q.h));
      const w = i[0].length * 10.5 + 24;
      const g = el('g', { class: 'ovl', 'data-ob': b.id });
      g.appendChild(el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, class: 'ovh' }));
      g.appendChild(el('rect', { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - 15, width: w, height: 30, rx: 15, class: 'ovp' }));
      g.appendChild(el('text', { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + 7, 'text-anchor': 'middle', class: 'ovt' }, esc(i[0])));
      gOv.appendChild(g);
    });
    D.pipes.forEach(pp => {
      const r = pp.broken ? [] : route(pp.xy), d = r.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
      const g = el('g', { class: 'pipe m-' + pp.m, 'data-id': pp.id });
      g.appendChild(el('path', { d, class: 'hit' })); g.appendChild(el('path', { d, class: 'ln', stroke: MED[pp.m].c })); g.appendChild(el('path', { d, class: 'fl', stroke: '#fff' }));
      gPipes.appendChild(g);
      if (pp.s && !sh) {
        let best = 0, bi = 0; for (let i = 1; i < r.length; i++) { const l = Math.abs(r[i][0] - r[i - 1][0]) + Math.abs(r[i][1] - r[i - 1][1]); if (l > best) { best = l; bi = i; } }
        if (best > 34) { const a = r[bi - 1], b = r[bi], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, vert = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]);
          gLbl.appendChild(el('text', { x: mx, y: my, class: 'sz m-' + pp.m, 'text-anchor': 'middle', transform: vert ? `rotate(-90 ${mx} ${my}) translate(0 -3)` : 'translate(0 -3)' }, esc(pp.s))); }
      }
    });
    D.parts.forEach(p => {
      if (sh) {
        if (p.k === 'node' || p.k === 'port' || !p.n) return;
        const g = el('g', { class: 'part k-' + p.k, transform: `translate(${p.x} ${p.y})`, 'data-t': p.t });
        /* shrink the circle where parts sit close together, so that each one can still be tapped */
        const near = D.parts.reduce((m, q) => q !== p && q.n && q.k !== 'node' && q.k !== 'port' ? Math.min(m, Math.hypot(q.x - p.x, q.y - p.y)) : m, 99);
        g.appendChild(el('circle', { r: Math.max(5, Math.min(13, near * .55)), class: 'hitc' }));
        gParts.appendChild(g); return;
      }
      if (p.k === 'node') { gParts.appendChild(el('g', { class: 'nd', transform: `translate(${p.x} ${p.y})`, 'data-t': p.t }, S.node)); return; }
      const g = el('g', { class: 'part k-' + p.k, transform: `translate(${p.x} ${p.y})${p.flip ? ' scale(-1 1)' : ''}${p.rot ? ' rotate(' + p.rot + ')' : ''}`, 'data-t': p.t });
      g.appendChild(el('circle', { r: 17, class: 'hitc' }));
      g.appendChild(el('g', { class: 'sym', 'stroke-linecap': 'round' }, (S[p.k] || S.test) + (p.lit ? '' : '')));
      gParts.appendChild(g);
      const lbl = p.l === '' ? null : (p.l || p.t.replace(/^~/, ''));
      if (lbl) { const lx = p.x + (p.lx != null ? p.lx : 15), ly = p.y + (p.ly != null ? p.ly : -9); const t = el('text', { x: lx, y: ly, class: 'tg', 'data-t': p.t }, esc(lbl)); gLbl.appendChild(t); }
      if (p.sub) gLbl.appendChild(el('text', { x: p.x + (p.lx != null ? p.lx : 15), y: p.y + (p.ly != null ? p.ly : -9) + 9, class: 'tg2' }, esc(p.sub)));
    });
    apply();
  }

  /* ───────── view, selection and highlighting ───────── */
  function setVB(v) { vb = v; const box = `${vb.x} ${vb.y} ${vb.w} ${vb.h}`; svg.setAttribute('viewBox', box); if (under) under.setAttribute('viewBox', box); const k = svg.clientWidth ? vb.w / svg.clientWidth : 1; svg.classList.toggle('far', k > 1.7); svg.classList.toggle('near', k < .55); }
  /* height of the drawing area that the simulator controls do not cover */
  const clearH = () => { const h = svg.clientHeight || 700, bar = document.getElementById('bsBar'); return bar ? Math.max(h - bar.offsetHeight - 8, h * .4) : h; };
  function fit() { if (!svg) return; const w = svg.clientWidth || 1000, h = svg.clientHeight || 700, ch = clearH(), k = Math.max(D.w / w, D.h / ch); flyTo({ x: (D.w - w * k) / 2, y: (D.h - ch * k) / 2, w: w * k, h: h * k }); }
  function flyTo(t) { cancelAnimationFrame(anim); const a = Object.assign({}, vb), t0 = performance.now(); const step = n => { const k = Math.min(1, (n - t0) / 420), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; setVB({ x: a.x + (t.x - a.x) * e, y: a.y + (t.y - a.y) * e, w: a.w + (t.w - a.w) * e, h: a.h + (t.h - a.h) * e }); if (k < 1) anim = requestAnimationFrame(step); }; anim = requestAnimationFrame(step); }
  function focusOn(tags, pad) {
    const ps = tags.map(t => D.byTag[t]).filter(Boolean); if (!ps.length) return;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; ps.forEach(p => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
    const w = svg.clientWidth || 1000, h = svg.clientHeight || 700, ch = clearH(), ar = w / ch; let W = Math.max(x1 - x0 + (pad || 220), 380), H = Math.max(y1 - y0 + (pad || 220), 380 / ar); if (W / H > ar) H = W / ar; else W = H * ar;
    flyTo({ x: (x0 + x1) / 2 - W / 2, y: (y0 + y1) / 2 - H / 2, w: W, h: H * h / ch });
  }
  function apply(keepPanel) {
    if (!svg) return;
    const on = { parts: new Set(), pipes: new Set() }; let any = false;
    const L = st.lesson ? D.lessons.find(l => l.id === st.lesson) : null, stp = L ? L.steps[st.step] : null;
    if (stp) { any = !!((stp.parts || []).length || (stp.pipes || []).length); (stp.parts || []).forEach(t => on.parts.add(t)); (stp.pipes || []).forEach(i => on.pipes.add(i)); }
    else if (st.blk) {
      any = true; const inb = new Set(D.parts.filter(p => p.b === st.blk).map(p => p.t)); inb.forEach(t => on.parts.add(t));
      D.pipes.forEach(pp => { if (pp.pts.some(t => typeof t === 'string' && inb.has(t))) on.pipes.add(pp.id); });
    } else if (st.sel) {
      any = true; on.parts.add(st.sel);
      const f = follow(st.sel, st.hops + 1); f.parts.forEach(t => on.parts.add(t)); f.pipes.forEach(i => on.pipes.add(i));
      if (st.hops === 0) near(st.sel).forEach(n => { on.parts.add(n.tag); n.pipes.forEach(pp => on.pipes.add(pp.id)); });
    }
    svg.classList.toggle('dim', any);
    gPipes.childNodes.forEach(g => { const id = g.getAttribute('data-id'), m = g.getAttribute('class').match(/m-(\w+)/)[1]; g.classList.toggle('off', !st.med[m]); g.classList.toggle('on', on.pipes.has(id)); g.classList.toggle('flow', !!(stp && (stp.flow || stp.pipes || []).includes(id))); });
    gParts.childNodes.forEach(g => { const t = g.getAttribute('data-t'); g.classList.toggle('on', on.parts.has(t)); g.classList.toggle('sel', t === st.sel); g.classList.toggle('lit', !!stp && (stp.parts || []).includes(t)); });
    gLbl.childNodes.forEach(n => { const t = n.getAttribute('data-t'); if (n.getAttribute('class') === 'tg') { n.classList.toggle('on', on.parts.has(t)); n.classList.toggle('hid', !st.labels && !on.parts.has(t)); } if (n.getAttribute('class') && n.getAttribute('class').indexOf('sz') === 0) n.style.display = st.sizes ? '' : 'none'; if (n.getAttribute('class') === 'tg2') n.style.display = st.labels ? '' : 'none'; });
    if (sh()) { const off = Object.keys(MED).filter(k => !st.med[k]); under.querySelectorAll('.base [data-m]').forEach(n => { n.style.opacity = off.includes(n.getAttribute('data-m')) ? '.08' : ''; }); }
    if (!keepPanel) panel();
  }
  const sh = () => !!(D && D.sheet);

  /* ───────── side panel ───────── */
  function chip(t) { const p = D.byTag[t]; return `<button class="bdchip" data-go="${esc(t)}">${esc(p ? (p.l == null ? p.t : p.l || p.t) : t)}</button>`; }
  function panel() {
    const info = host.info; let h = '';
    const L = st.lesson ? D.lessons.find(l => l.id === st.lesson) : null;
    if (L) {
      const s = L.steps[st.step];
      h += `<div class="bdh">LESSON ${D.lessons.indexOf(L) + 1} OF ${D.lessons.length}</div><div class="bdt">${esc(L.n)}</div><div class="bdprog">${L.steps.map((_, i) => `<i class="${i === st.step ? 'on' : i < st.step ? 'done' : ''}" data-step="${i}"></i>`).join('')}</div>
        <div class="bdstep"><b>Step ${st.step + 1} of ${L.steps.length}</b><p>${s.t}</p></div>
        ${s.note ? `<p class="bdnote"><b>Go deeper</b> ${s.note}</p>` : ''}
        ${s.try ? `<p class="bdtry"><b>Try it</b> ${s.try}</p>` : ''}
        <div class="bdrow"><button id="bdPrev" ${st.step ? '' : 'disabled'}>Back</button><button id="bdNext" class="go">${st.step < L.steps.length - 1 ? 'Next step' : 'Finish'}</button><button id="bdExit">Leave lesson</button></div>
        ${(s.parts || []).length ? `<div class="bdh" style="margin-top:14px">PARTS IN THIS STEP</div><div class="bdchips">${s.parts.map(chip).join('')}</div>` : ''}`;
    } else if (st.sel) {
      const p = D.byTag[st.sel], nb = near(st.sel), md = MED[p.m] || MED.CT;
      const blk = D.blocks.find(b => b.id === p.b), bi = blk && BI[blk.id];
      const first = String(p.f || '').split(/(?<=\.)\s/)[0], rest = String(p.f || '').slice(first.length).trim();
      h += `<div class="bdh">${esc(bi ? bi[0].toUpperCase() : 'PART')}</div><div class="bdt"><span class="bdtag">${esc(p.l == null ? p.t : p.l || p.t)}</span> ${esc(p.n)}</div>
        <div class="bdmed"><i style="background:${md.c}"></i>${esc(md.n)}${p.sub ? ' · ' + esc(p.sub) : ''}</div>
        <p class="bdlead">${first}</p>${rest ? `<p class="bdp">${rest}</p>` : ''}
        ${p.fault ? `<div class="bdwarn"><b>If it fails</b> ${p.fault}</div>` : ''}
        <div class="bdh">CONNECTED TO</div><div class="bdchips">${nb.length ? nb.slice(0, 8).map(n => chip(n.tag)).join('') + (nb.length > 8 ? `<span class="bdmut"> +${nb.length - 8} more</span>` : '') : '<span class="bdmut">No air line is drawn to it.</span>'}</div>
        <details class="bdmore"><summary>Follow the air</summary><div class="bdrow"><input type="range" id="bdHops" min="0" max="6" value="${st.hops}" aria-label="How far to follow"><span id="bdHv">${st.hops ? st.hops + ' step' + (st.hops > 1 ? 's' : '') : 'direct links'}</span></div>
        <p class="bdmut">Slide to light up the path outward through hoses, cocks and filters.</p></details>
        ${p.look ? `<details class="bdmore"><summary>How to recognise it</summary><p class="bdp">${p.look}</p></details>` : ''}
        <div class="bdrow"><button id="bdClear">Back to the whole diagram</button></div>`;
    } else if (st.blk) {
      const bi = BI[st.blk], ps = D.parts.filter(p => p.b === st.blk && p.k !== 'node' && p.k !== 'port' && p.n && p.k !== 'test');
      h += `<div class="bdh">BLOCK ${esc(st.blk)}</div><div class="bdt">${esc(bi[0])}</div><p class="bdlead">${esc(bi[1])}</p>
        <div class="bdh">PARTS IN IT, CLICK ONE</div><div class="bdchips">${ps.slice(0, 40).map(p => chip(p.t)).join('') || '<span class="bdmut">Electrical only.</span>'}</div>
        <div class="bdrow"><button id="bdClear">Back to the whole diagram</button></div>`;
    } else {
      const seenB = {}, bl = D.blocks.filter(b => BI[b.id] && !seenB[b.id] && (seenB[b.id] = 1));
      h += `<div class="bdh">${esc(D.title.toUpperCase())}</div><div class="bdt">How the brake air flows</div><p class="bdlead">${D.intro}</p>
        <div class="bdh">1. LEARN, FROM THE VERY BEGINNING</div><div class="bdlist">${D.lessons.map((l, i) => `${l.lv && l.lv !== (D.lessons[i - 1] || {}).lv ? `<div class="bdlv">${esc(l.lv)}</div>` : ''}<button class="bdles" data-les="${l.id}"><b>${i + 1}</b><span>${esc(l.n)}<small>${esc(l.d)} · ${l.steps.length} steps</small></span></button>`).join('')}</div>
        <div class="bdh">2. OR LOOK INSIDE A BLOCK</div><div class="bdchips">${bl.map(b => `<button class="bdchip" data-blk="${esc(b.id)}">${esc(BI[b.id][0])}${/^(B03|B04|BG)/.test(b.id) ? ' ' + esc(b.id) : ''}</button>`).join('')}</div>
        <p class="bdmut" style="margin-top:8px">Click a block in the picture, or search for a part by tag or name.</p>
        <details class="bdmore"><summary>Line colours</summary><div class="bdleg">${Object.keys(MED).map(k => `<button class="bdlg${st.med[k] ? ' on' : ''}" data-med="${k}"><i style="background:${MED[k].c}"></i>${esc(MED[k].n)}</button>`).join('')}</div></details>
        ${D.cover ? `<details class="bdmore"><summary>About this drawing</summary><p class="bdmut">${D.cover}</p></details>` : ''}`;
    }
    info.innerHTML = h;
    if (window.BrakeSim && BrakeSim.active() && st.sel) info.insertAdjacentHTML('beforeend', BrakeSim.partInfo(st.sel));
    wirePanel();
  }
  function wirePanel() {
    const q = s => host.info.querySelector(s), qa = s => host.info.querySelectorAll(s);
    qa('[data-go]').forEach(b => b.onclick = () => select(b.dataset.go, true));
    qa('[data-blk]').forEach(b => b.onclick = () => selectBlock(b.dataset.blk));
    qa('[data-les]').forEach(b => b.onclick = () => lesson(b.dataset.les));
    qa('[data-med]').forEach(b => b.onclick = () => { st.med[b.dataset.med] = st.med[b.dataset.med] ? 0 : 1; apply(); });
    qa('[data-step]').forEach(b => b.onclick = () => { st.step = +b.dataset.step; stepGo(); });
    const nx = q('#bdNext'), pv = q('#bdPrev'), ex = q('#bdExit'), cl = q('#bdClear'), hp = q('#bdHops');
    if (nx) nx.onclick = () => { const L = D.lessons.find(l => l.id === st.lesson); if (st.step < L.steps.length - 1) { st.step++; stepGo(); } else lesson(null); };
    if (pv) pv.onclick = () => { if (st.step) { st.step--; stepGo(); } };
    if (ex) ex.onclick = () => lesson(null);
    if (cl) cl.onclick = () => { st.blk = null; select(null); fit(); };
    if (hp) hp.oninput = e => { st.hops = +e.target.value; q('#bdHv').textContent = st.hops ? st.hops + ' step' + (st.hops > 1 ? 's' : '') : 'direct links'; apply(true); };
  }
  function stepGo() { const L = D.lessons.find(l => l.id === st.lesson), s = L.steps[st.step]; apply(); const f = s.focus && s.focus.length ? s.focus : s.parts || []; if (f.length) focusOn(f, s.pad); else fit(); host.info.scrollTop = 0; }
  function lesson(id) { st.blk = null; st.lesson = id; st.step = 0; st.sel = null; apply(); if (id) stepGo(); else fit(); }
  function selectBlock(id) {
    st.lesson = null; st.sel = null; st.blk = id; apply();
    const all = D.blocks.filter(q => q.id === id), x0 = Math.min(...all.map(q => q.x)), y0 = Math.min(...all.map(q => q.y)), x1 = Math.max(...all.map(q => q.x + q.w)), y1 = Math.max(...all.map(q => q.y + q.h));
    const w = svg.clientWidth || 1000, h = svg.clientHeight || 700, ar = w / h; let W = x1 - x0 + 60, H = y1 - y0 + 60; if (W / H > ar) H = W / ar; else W = H * ar;
    flyTo({ x: (x0 + x1) / 2 - W / 2, y: (y0 + y1) / 2 - H / 2, w: W, h: H });
  }
  function select(t, fly) { st.blk = null; st.lesson = null; st.sel = t; st.hops = 0; apply(); if (t && fly) { const p = D.byTag[t]; const w = Math.min(vb.w, 620); const h = w * (vb.h / vb.w); flyTo({ x: p.x - w / 2, y: p.y - h / 2, w, h }); } }

  /* ───────── search ───────── */
  function search(q) {
    q = q.trim().toLowerCase(); if (!q) return [];
    const sc = p => { const t = (p.l == null ? p.t : p.l || p.t).toLowerCase(), n = p.n.toLowerCase(), f = (p.f || '').toLowerCase(); let s = 0; if (t === q) s = 100; else if (t.startsWith(q)) s = 80; else if (t.indexOf(q) >= 0) s = 60; else if (n.indexOf(q) >= 0) s = 50; else if (f.indexOf(q) >= 0) s = 20; return s; };
    return D.parts.filter(p => p.k !== 'node' && p.k !== 'port' && p.n).map(p => [sc(p), p]).filter(a => a[0]).sort((a, b) => b[0] - a[0]).slice(0, 9).map(a => a[1]);
  }
  function wireSearch() {
    const inp = host.ctl.querySelector('#bdQ'), box = host.ctl.querySelector('#bdRes');
    const show = () => { const r = search(inp.value); box.innerHTML = r.map(p => `<button data-go="${esc(p.t)}"><b>${esc(p.l == null ? p.t : p.l || p.t)}</b> ${esc(p.n)}</button>`).join(''); box.hidden = !r.length; box.querySelectorAll('button').forEach(b => b.onclick = () => { select(b.dataset.go, true); box.hidden = true; inp.value = ''; }); };
    inp.oninput = show; inp.onfocus = show; inp.onkeydown = e => { if (e.key === 'Enter') { const r = search(inp.value); if (r[0]) { select(r[0].t, true); box.hidden = true; inp.value = ''; } } else if (e.key === 'Escape') { box.hidden = true; inp.blur(); } };
    document.addEventListener('click', e => { if (!host.ctl.contains(e.target)) box.hidden = true; });
  }

  /* ───────── pointer handling: drag, wheel, pinch, hover, click ───────── */
  function bind() {
    const pts = new Map(); let drag = null, pinch = null, moved = 0;
    const toW = (cx, cy) => { const r = svg.getBoundingClientRect(); return [vb.x + (cx - r.left) / r.width * vb.w, vb.y + (cy - r.top) / r.height * vb.h]; };
    svg.addEventListener('pointerdown', e => { if (e.button > 0) return; cancelAnimationFrame(anim); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, vb: Object.assign({}, vb), t: e.target }; else if (pts.size === 2) { const a = [...pts.values()]; pinch = { d: Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), vb: Object.assign({}, vb), c: [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2] }; drag = null; } });
    svg.addEventListener('pointermove', e => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && pts.size === 2) { const a = [...pts.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), k = pinch.d / d, r = svg.getBoundingClientRect(), fx = (pinch.c[0] - r.left) / r.width, fy = (pinch.c[1] - r.top) / r.height; const w = pinch.vb.w * k, h = pinch.vb.h * k; setVB({ x: pinch.vb.x + (pinch.vb.w - w) * fx, y: pinch.vb.y + (pinch.vb.h - h) * fy, w, h }); moved = 9; }
      else if (drag) { const r = svg.getBoundingClientRect(), dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved = Math.max(moved, Math.abs(dx) + Math.abs(dy)); if (moved > 6 && !svg.hasPointerCapture(e.pointerId)) svg.setPointerCapture(e.pointerId); if (moved > 6) setVB({ x: drag.vb.x - dx / r.width * drag.vb.w, y: drag.vb.y - dy / r.height * drag.vb.h, w: drag.vb.w, h: drag.vb.h }); }
      else hover(e);
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { if (drag && moved <= 6 && e.type === 'pointerup' && drag.t) click({ target: drag.t }); drag = null; } else if (pts.size === 1) { const a = [...pts.values()][0]; drag = { x: a[0], y: a[1], vb: Object.assign({}, vb) }; } };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('pointerleave', () => hideTip());
    svg.addEventListener('wheel', e => { e.preventDefault(); const [wx, wy] = toW(e.clientX, e.clientY), k = Math.exp(e.deltaY * .0015), w = Math.max(160, Math.min(D.w * 1.2, vb.w * k)), h = w * vb.h / vb.w, fx = (wx - vb.x) / vb.w, fy = (wy - vb.y) / vb.h; setVB({ x: wx - fx * w, y: wy - fy * h, w, h }); }, { passive: false });
    function target(e) { const t = e.target.closest('[data-t]'); return t ? t.getAttribute('data-t') : null; }
    function click(e) { if (!e.target.isConnected) return; const ob = e.target.closest('[data-ob]'); if (ob && svg.classList.contains('far')) { selectBlock(ob.getAttribute('data-ob')); return; } const t = target(e); if (t && D.byTag[t] && D.byTag[t].k !== 'node' && D.byTag[t].n) select(t); else { const pg = e.target.closest('.pipe'); if (pg) { const pp = D.pipes.find(x => x.id === pg.getAttribute('data-id')); const it = pp && pp.items.find(i => D.byTag[i] && D.byTag[i].k !== 'node'); if (it) select(it); } else if (st.sel) select(null); } }
    function hover(e) {
      const t = target(e); if (t && D.byTag[t] && D.byTag[t].k !== 'node' && D.byTag[t].n) { const p = D.byTag[t]; showTip(e, `<b>${esc(p.l == null ? p.t : p.l || p.t)}</b> ${esc(p.n)}`); return; }
      const pg = e.target.closest('.pipe'); if (pg) { const pp = D.pipes.find(x => x.id === pg.getAttribute('data-id')); if (pp) { showTip(e, `<b>${esc(MED[pp.m].n)}</b>${pp.s ? ' · pipe ' + esc(pp.s) : ''}`); return; } }
      hideTip();
    }
    function showTip(e, h) { if (!tip) { tip = document.createElement('div'); tip.className = 'bdtip'; wrap.appendChild(tip); } const r = wrap.getBoundingClientRect(); tip.innerHTML = h; tip.hidden = false; tip.style.left = Math.min(r.width - 260, e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 16) + 'px'; }
    function hideTip() { if (tip) tip.hidden = true; }
    svg.addEventListener('keydown', e => { if (e.key === 'Escape') select(null); });
  }

  /* ───────── open and close ───────── */
  let opened = 0;
  function open(h) {
    host = h; D = (window.BRAKE_TYPES && window.BRAKE_TYPES[st.type]) || window.BRAKE_DTC; if (!D) { h.info.innerHTML = '<p class="bdp">The diagram data has not loaded.</p>'; return; }
    const sheet = window.BRAKE_SHEETS && window.BRAKE_SHEETS[st.type];
    if (!sheet && !D.noSheet) {                                  // about 900 kB a coach type, so only fetched when opened
      h.info.innerHTML = '<p class="bdp">Loading the drawing…</p>';
      const sc = document.createElement('script'), d = D, t = st.type; sc.src = 'coach/brakesheet-' + t + '.js';
      const n = ++opened; sc.onload = () => { if (n === opened) open(h); };
      sc.onerror = () => { d.noSheet = true; if (n === opened) open(h); };       // falls back to the redrawn symbols
      document.head.appendChild(sc); return;
    }
    if (sheet && !D.sheet) useSheet(sheet);
    if (!D.byTag) model();
    h.box.classList.add('bd'); h.title.textContent = 'Brake piping diagram: ' + D.title;
    h.ctl.innerHTML = `<div class="bdsearch"><input id="bdQ" type="search" placeholder="Search a tag or word: G01, dump valve, parking" autocomplete="off" aria-label="Search the diagram"><div id="bdRes" class="bdres" hidden></div></div>
      <select id="bdType" aria-label="Coach type"><option value="dtc">DTC</option><option value="mc">MC</option><option value="tc">TC</option><option value="ndtc">NDTC</option></select>
      <button id="bdSim" class="bdsim" title="Run the brake air through the diagram">Simulate</button><button id="bdFit" title="Show the whole diagram">Fit</button><button id="bdIn" aria-label="Zoom in">+</button><button id="bdOut" aria-label="Zoom out">&minus;</button>
      <label class="bdck"${D.sheet ? ' hidden' : ''}><input type="checkbox" id="bdLb" checked> Tags</label><label class="bdck"${D.sheet ? ' hidden' : ''}><input type="checkbox" id="bdSz"> Pipe sizes</label>`;
    const old = h.canvasWrap.querySelector('#bdv'); if (old) old.remove();
    h.canvasWrap.insertAdjacentHTML('beforeend', '<div id="bdv" class="bdv"></div>'); wrap = h.canvasWrap.querySelector('#bdv');
    svg = el('svg', { class: 'bdsvg', xmlns: NS, tabindex: 0, role: 'img', 'aria-label': 'Interactive brake piping diagram' }); wrap.appendChild(svg);
    /* the printed sheet lives in its own layer underneath, so that moving dots and highlights never repaint its thousands of lines */
    under = el('svg', { xmlns: NS, 'aria-hidden': 'true' }); wrap.insertBefore(under, svg);
    const mirror = () => under.setAttribute('class', (svg.getAttribute('class') || '') + ' bdunder');
    new MutationObserver(mirror).observe(svg, { attributes: true, attributeFilter: ['class'] }); mirror();
    Object.assign(st, { blk: null, sel: null, lesson: null, step: 0, hops: 0, q: '' });
    draw(); bind(); wireSearch();
    if (window.BrakeSim) BrakeSim.attach({ host, svg, wrap, D, st, MED, fit });
    const ty = host.ctl.querySelector('#bdType'); ty.value = st.type; ty.onchange = () => { st.type = ty.value; open(host); };
    host.ctl.querySelector('#bdFit').onclick = fit;
    const zoom = k => { const cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2, w = vb.w * k, h2 = vb.h * k; flyTo({ x: cx - w / 2, y: cy - h2 / 2, w, h: h2 }); };
    host.ctl.querySelector('#bdIn').onclick = () => zoom(.6); host.ctl.querySelector('#bdOut').onclick = () => zoom(1.6);
    host.ctl.querySelector('#bdLb').onchange = e => { st.labels = e.target.checked; apply(); }; host.ctl.querySelector('#bdSz').onchange = e => { st.sizes = e.target.checked; apply(); };
    setTimeout(fit, 30); setTimeout(fit, 250);
  }
  function close() { opened++; if (window.BrakeSim) BrakeSim.detach(); if (host) { host.box.classList.remove('bd'); const v = host.canvasWrap.querySelector('#bdv'); if (v) v.remove(); } svg = under = null; tip = null; }
  return { open, close, search: q => search(q).map(p => p.t), select: (t, f) => select(t, f), block: selectBlock, lesson, state: () => st, data: () => D, near };
})();
