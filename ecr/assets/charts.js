/* Small interactive SVG charts for the ECR-OPT dashboard. No dependencies, no innerHTML: every label goes through textContent.
   Each mark is keyboard-focusable and shows the same tooltip on hover and focus. Series colours are CSS variables (--c1..--c3),
   chosen so they stay distinguishable for colour-blind readers; text always uses the page's text colours. */
const NS = 'http://www.w3.org/2000/svg';
const el = (t, a = {}, ...k) => {
  const e = document.createElementNS(NS, t);
  for (const [x, v] of Object.entries(a)) { if (v == null || v === false) continue; if (x.startsWith('on')) e.addEventListener(x.slice(2), v); else e.setAttribute(x, v === true ? '' : v); }
  for (const c of k.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};
const div = (cls, ...k) => { const d = document.createElement('div'); if (cls) d.className = cls; for (const c of k.flat()) if (c != null && c !== false) d.append(c.nodeType ? c : document.createTextNode(String(c))); return d; };
export const fmt = (v, d = 1) => (v == null || Number.isNaN(v) ? 'n/a' : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : Number(v.toFixed(d)).toString());

/* ---- tooltip (one shared element) ---- */
let tipEl;
function tipNode() { if (!tipEl) { tipEl = div('ctip'); tipEl.setAttribute('role', 'status'); tipEl.hidden = true; document.body.append(tipEl); } return tipEl; }
export function showTip(x, y, title, rows) {
  const t = tipNode(); t.replaceChildren(div('ct-t', title), ...rows.map(r => div('ct-r', r.c ? Object.assign(div('ct-k'), { style: `background:${r.c}` }) : null, div('ct-v', r.v), div('ct-n', r.n))));
  t.hidden = false; const w = t.offsetWidth, hh = t.offsetHeight;
  t.style.left = Math.max(4, Math.min(innerWidth - w - 4, x + 14)) + 'px'; t.style.top = Math.max(4, Math.min(innerHeight - hh - 4, y + 14)) + 'px';
}
export const hideTip = () => { if (tipEl) tipEl.hidden = true; };
const at = (node, title, rows) => {
  node.setAttribute('tabindex', '0');
  node.addEventListener('pointermove', e => showTip(e.clientX, e.clientY, title, rows));
  node.addEventListener('pointerleave', hideTip); node.addEventListener('blur', hideTip);
  node.addEventListener('focus', () => { const r = node.getBoundingClientRect(); showTip(r.left + r.width / 2, r.top, title, rows); });
};

function nice(lo, hi, n = 4) {
  const span = Math.max(hi - lo, 1e-9), raw = span / n, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p, step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step };
}
const ticksOf = (a) => { const t = []; for (let v = a.lo; v <= a.hi + a.step / 2; v += a.step) t.push(Math.round(v * 1e6) / 1e6); return t; };
function frame(W, H, m, y, ylab) {
  const g = el('g');
  for (const v of ticksOf(y.axis)) { const yy = y(v); g.append(el('line', { x1: m.l, x2: W - m.r, y1: yy, y2: yy, class: v === 0 ? 'c-axis' : 'c-grid' }), el('text', { x: m.l - 5, y: yy + 3, class: 'c-tx', 'text-anchor': 'end' }, fmt(v, 2))); }
  if (ylab) g.append(el('text', { x: m.l, y: 9, class: 'c-tx c-b' }, ylab));
  return g;
}
const scaleY = (lo, hi, top, bot) => { const a = nice(lo, hi), f = v => bot - ((v - a.lo) / (a.hi - a.lo)) * (bot - top); f.axis = a; return f; };
const box = (W, H, label, ...k) => el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': label, preserveAspectRatio: 'xMidYMid meet' }, ...k);

export function legend(items) { return div('c-leg', items.map(i => div('c-li', Object.assign(div('c-sw'), { style: `background:${i.c}` }), i.n))); }
export function figure(title, sub, svg, extra) { return div('fig', title ? div('fig-t', title) : null, sub ? div('fig-s', sub) : null, svg, extra); }

/* ---- vertical bars; data: [{label, value, c?, tip:[{n,v}], title?}] ---- */
export function bars({ data, label, unit = '', color = 'var(--c1)', H = 150, every = 1, yLabel, ref }) {
  const W = 380, m = { l: 34, r: 6, t: 14, b: 22 }, mx = Math.max(...data.map(d => d.value), ref ? ref.value : 0, 0), mn = Math.min(...data.map(d => d.value), 0);
  const y = scaleY(mn, mx, m.t, H - m.b), bw = (W - m.l - m.r) / data.length, svg = box(W, H, label);
  svg.append(frame(W, H, m, y, yLabel));
  data.forEach((d, i) => {
    const x = m.l + i * bw, y0 = y(Math.max(0, d.value)), y1 = y(Math.min(0, d.value));
    const r = el('rect', { x: x + 1, y: y0, width: Math.max(1, bw - 2), height: Math.max(1, y1 - y0), rx: 2, fill: d.c || color, class: 'c-mark' });
    at(r, d.title || d.label, d.tip || [{ n: label, v: fmt(d.value) + unit }]); svg.append(r);
    if (i % every === 0) svg.append(el('text', { x: x + bw / 2, y: H - 7, class: 'c-tx', 'text-anchor': 'middle' }, d.label));
  });
  if (ref) svg.append(el('line', { x1: m.l, x2: W - m.r, y1: y(ref.value), y2: y(ref.value), class: 'c-ref' }), el('text', { x: W - m.r, y: y(ref.value) - 3, class: 'c-tx', 'text-anchor': 'end' }, ref.label));
  return svg;
}

/* ---- horizontal ranked bars; data: [{label, value, c?, hl?, tip}] ---- */
export function hbars({ data, label, unit = '', color = 'var(--c1)', rowH = 17, labelW = 96, max }) {
  const W = 380, m = { l: labelW, r: 44, t: 4, b: 4 }, H = m.t + m.b + data.length * rowH, mx = max || Math.max(...data.map(d => d.value), 1e-9), svg = box(W, H, label);
  data.forEach((d, i) => {
    const yy = m.t + i * rowH, w = Math.max(1, (d.value / mx) * (W - m.l - m.r));
    svg.append(el('text', { x: m.l - 6, y: yy + rowH / 2 + 3, class: 'c-tx' + (d.hl ? ' c-b' : ''), 'text-anchor': 'end' }, d.label.length > labelW / 5.4 ? d.label.slice(0, Math.floor(labelW / 5.4) - 1) + '…' : d.label));
    const r = el('rect', { x: m.l, y: yy + 2, width: w, height: rowH - 5, rx: 2, fill: d.c || (d.hl === false ? 'var(--tx3)' : color), opacity: d.hl === false ? 0.45 : 1, class: 'c-mark' });
    at(r, d.label, d.tip || [{ n: label, v: fmt(d.value) + unit }]); svg.append(r, el('text', { x: m.l + w + 4, y: yy + rowH / 2 + 3, class: 'c-tx' }, fmt(d.value) + unit));
  });
  return svg;
}

/* ---- multi-series line with crosshair; x: labels, series: [{name, c, values}] ---- */
export function lines({ x, series, label, unit = '', H = 160, every = 3, yLabel }) {
  const W = 380, m = { l: 34, r: 8, t: 14, b: 22 }, all = series.flatMap(s => s.values.filter(v => v != null));
  const y = scaleY(Math.min(0, ...all), Math.max(...all), m.t, H - m.b), px = i => m.l + (i + 0.5) * ((W - m.l - m.r) / x.length), svg = box(W, H, label);
  svg.append(frame(W, H, m, y, yLabel));
  x.forEach((l, i) => { if (i % every === 0) svg.append(el('text', { x: px(i), y: H - 7, class: 'c-tx', 'text-anchor': 'middle' }, l)); });
  series.forEach(s => { let d = ''; s.values.forEach((v, i) => { if (v != null) d += (d && s.values[i - 1] != null ? 'L' : 'M') + px(i) + ',' + y(v); }); svg.append(el('path', { d, fill: 'none', stroke: s.c, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })); });
  const cross = el('line', { y1: m.t, y2: H - m.b, class: 'c-cross', visibility: 'hidden' }), dots = series.map(s => el('circle', { r: 4, fill: s.c, stroke: 'var(--surf)', 'stroke-width': 2, visibility: 'hidden' }));
  svg.append(cross, ...dots);
  let cur = 0;
  const go = (i, cx, cy) => {
    cur = Math.max(0, Math.min(x.length - 1, i)); cross.setAttribute('x1', px(cur)); cross.setAttribute('x2', px(cur)); cross.setAttribute('visibility', 'visible');
    series.forEach((s, k) => { const v = s.values[cur]; dots[k].setAttribute('visibility', v == null ? 'hidden' : 'visible'); if (v != null) { dots[k].setAttribute('cx', px(cur)); dots[k].setAttribute('cy', y(v)); } });
    const r = svg.getBoundingClientRect(); showTip(cx ?? r.left + (px(cur) / W) * r.width, cy ?? r.top + 20, x[cur], series.map(s => ({ c: s.c, v: s.values[cur] == null ? 'n/a' : fmt(s.values[cur]) + unit, n: s.name })));
  };
  const hit = el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: 'transparent', tabindex: 0, class: 'c-hit' });
  hit.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(); go(Math.floor(((e.clientX - r.left) / r.width * W - m.l) / ((W - m.l - m.r) / x.length)), e.clientX, e.clientY); });
  const off = () => { cross.setAttribute('visibility', 'hidden'); dots.forEach(d => d.setAttribute('visibility', 'hidden')); hideTip(); };
  hit.addEventListener('pointerleave', off); hit.addEventListener('blur', off); hit.addEventListener('focus', () => go(cur));
  hit.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); go(cur + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur - 1); } });
  svg.append(hit); return svg;
}

/* ---- heatmap; rows/cols labels, values[r][c] (null = no data) ---- */
export function heat({ rows, cols, values, label, unit = '', cellH = 15, colEvery = 3, rowW = 96 }) {
  const W = 380, m = { l: rowW, r: 6, t: 4, b: 36 }, H = m.t + m.b + rows.length * cellH, cw = (W - m.l - m.r) / cols.length, flat = values.flat().filter(v => v != null);
  const lo = Math.min(...flat), hi = Math.max(...flat), svg = box(W, H, label);
  rows.forEach((rl, r) => {
    svg.append(el('text', { x: m.l - 5, y: m.t + r * cellH + cellH / 2 + 3, class: 'c-tx', 'text-anchor': 'end' }, rl.length > 17 ? rl.slice(0, 16) + '…' : rl));
    cols.forEach((cl, c) => {
      const v = values[r][c], t = v == null ? 0 : (v - lo) / (hi - lo || 1);
      const cell = el('rect', { x: m.l + c * cw + 0.5, y: m.t + r * cellH + 0.5, width: cw - 1, height: cellH - 1, rx: 1.5, fill: v == null ? 'var(--line2)' : `color-mix(in srgb, var(--c1) ${Math.round(8 + 92 * t)}%, var(--surf))`, class: 'c-mark' });
      at(cell, `${rl}, ${cl}`, [{ n: label, v: v == null ? 'no data' : fmt(v) + unit }]); svg.append(cell);
    });
  });
  cols.forEach((cl, c) => { if (c % colEvery === 0) svg.append(el('text', { x: m.l + c * cw + cw / 2, y: m.t + rows.length * cellH + 11, class: 'c-tx', 'text-anchor': 'middle' }, cl)); });
  const gy = H - 14, gx = m.l, gw = 120;
  svg.append(el('text', { x: gx - 5, y: gy + 7, class: 'c-tx', 'text-anchor': 'end' }, fmt(lo)));
  for (let i = 0; i < 20; i++) svg.append(el('rect', { x: gx + (i * gw) / 20, y: gy, width: gw / 20 + 0.5, height: 8, fill: `color-mix(in srgb, var(--c1) ${Math.round(8 + 92 * (i / 19))}%, var(--surf))` }));
  svg.append(el('text', { x: gx + gw + 5, y: gy + 7, class: 'c-tx' }, fmt(hi) + unit));
  return svg;
}

/* ---- scatter with nearest-point hit layer; points: [{x, y, label, tip}] ---- */
export function scatter({ points, label, xLabel, yLabel, H = 170, trend }) {
  const W = 380, m = { l: 36, r: 10, t: 14, b: 30 }, xs = points.map(p => p.x), ys = points.map(p => p.y);
  const y = scaleY(Math.min(0, ...ys), Math.max(...ys), m.t, H - m.b), xa = nice(Math.min(0, ...xs), Math.max(...xs)), px = v => m.l + ((v - xa.lo) / (xa.hi - xa.lo)) * (W - m.l - m.r), svg = box(W, H, label);
  svg.append(frame(W, H, m, y, yLabel));
  for (const v of ticksOf(xa)) svg.append(el('text', { x: px(v), y: H - 16, class: 'c-tx', 'text-anchor': 'middle' }, fmt(v)));
  svg.append(el('text', { x: W - m.r, y: H - 4, class: 'c-tx', 'text-anchor': 'end' }, xLabel));
  if (trend) svg.append(el('line', { x1: px(xa.lo), y1: y(trend.a + trend.b * xa.lo), x2: px(xa.hi), y2: y(trend.a + trend.b * xa.hi), class: 'c-ref' }));
  const dots = points.map(p => el('circle', { cx: px(p.x), cy: y(p.y), r: 3.5, fill: 'var(--c1)', 'fill-opacity': 0.55, stroke: 'var(--surf)', 'stroke-width': 1 }));
  svg.append(...dots); let last = -1;
  const hit = el('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent', tabindex: 0, class: 'c-hit' });
  const pick = (cx, cy) => { const r = svg.getBoundingClientRect(), sx = (cx - r.left) / r.width * W, sy = (cy - r.top) / r.height * H; let b = -1, bd = 1e9; points.forEach((p, i) => { const d = (px(p.x) - sx) ** 2 + (y(p.y) - sy) ** 2; if (d < bd) { bd = d; b = i; } }); return bd < 28 * 28 ? b : -1; };
  const sel = i => { if (last >= 0) dots[last].setAttribute('r', 3.5); last = i; if (i < 0) return hideTip(); dots[i].setAttribute('r', 6); };
  hit.addEventListener('pointermove', e => { const i = pick(e.clientX, e.clientY); sel(i); if (i >= 0) showTip(e.clientX, e.clientY, points[i].label, points[i].tip); });
  hit.addEventListener('pointerleave', () => sel(-1)); hit.addEventListener('blur', () => sel(-1));
  hit.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const i = (Math.max(last, 0) + (e.key === 'ArrowRight' ? 1 : -1) + points.length) % points.length; sel(i); const r = svg.getBoundingClientRect(); showTip(r.left + px(points[i].x) / W * r.width, r.top + y(points[i].y) / H * r.height, points[i].label, points[i].tip); } });
  svg.append(hit); return svg;
}

/* ---- range bars (low to high with a mid tick): data: [{label, lo, mid, hi, tip}] ---- */
export function ranges({ data, label, unit = '', H = 150, yLabel, c = 'var(--c1)' }) {
  const W = 380, m = { l: 34, r: 6, t: 14, b: 22 }, y = scaleY(Math.min(0, ...data.map(d => d.lo)), Math.max(0, ...data.map(d => d.hi)), m.t, H - m.b), bw = (W - m.l - m.r) / data.length, svg = box(W, H, label);
  svg.append(frame(W, H, m, y, yLabel));
  data.forEach((d, i) => {
    const cx = m.l + (i + 0.5) * bw, g = el('g', { class: 'c-mark' });
    g.append(el('rect', { x: cx - bw * 0.28, y: y(d.hi), width: bw * 0.56, height: Math.max(2, y(d.lo) - y(d.hi)), rx: 3, fill: c, opacity: 0.35 }), el('line', { x1: cx - bw * 0.28, x2: cx + bw * 0.28, y1: y(d.mid), y2: y(d.mid), stroke: c, 'stroke-width': 3, 'stroke-linecap': 'round' }));
    at(g, d.label, d.tip || [{ n: 'middle', v: fmt(d.mid) + unit }, { n: 'range', v: `${fmt(d.lo)} to ${fmt(d.hi)}${unit}` }]); svg.append(g, el('text', { x: cx, y: H - 7, class: 'c-tx', 'text-anchor': 'middle' }, d.label));
  });
  return svg;
}

/* ---- waterfall: steps: [{label, value, total?, tip}] ---- */
export function waterfall({ steps, label, unit = '', H = 150 }) {
  let run = 0; const rows = steps.map(s => { const from = s.total ? 0 : run, to = s.total ? s.value : run + s.value; run = to; return { ...s, from, to }; });
  const W = 380, m = { l: 34, r: 6, t: 14, b: 34 }, y = scaleY(0, Math.max(...rows.map(r => Math.max(r.from, r.to))), m.t, H - m.b), bw = (W - m.l - m.r) / rows.length, svg = box(W, H, label);
  svg.append(frame(W, H, m, y));
  rows.forEach((r, i) => {
    const x = m.l + i * bw, hi = Math.max(r.from, r.to), lo = Math.min(r.from, r.to);
    const b = el('rect', { x: x + 8, y: y(hi), width: bw - 16, height: Math.max(2, y(lo) - y(hi)), rx: 3, fill: r.total ? 'var(--c1)' : r.value > 0 ? 'var(--c2)' : 'var(--c3)', class: 'c-mark' });
    at(b, r.label, r.tip || [{ n: r.total ? 'level' : 'change', v: (r.total ? '' : r.value > 0 ? '+' : '') + fmt(r.value) + unit }]); svg.append(b, el('text', { x: x + bw / 2, y: y(hi) - 4, class: 'c-tx c-b', 'text-anchor': 'middle' }, (r.total ? '' : r.value > 0 ? '+' : '') + fmt(r.value)));
    const words = r.label.split(' '), mid = Math.ceil(words.length / 2);
    svg.append(el('text', { x: x + bw / 2, y: H - 20, class: 'c-tx', 'text-anchor': 'middle' }, words.slice(0, mid).join(' ')), el('text', { x: x + bw / 2, y: H - 8, class: 'c-tx', 'text-anchor': 'middle' }, words.slice(mid).join(' ')));
  });
  return svg;
}
