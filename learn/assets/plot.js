/* plot.js - dependency-free canvas charts + UI builders for the Rail Dynamics Learning Lab */
(function (root) {
  'use strict';
  const PAL = ['#003FA5', '#D97706', '#00875A', '#B91C1C', '#7C3AED', '#0891B2', '#64748B', '#DB2777'];

  function niceStep(range, target) {
    const raw = range / Math.max(1, target), mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  }
  function fmtNum(v, step) {
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e5 || a < 1e-3) return v.toExponential(1).replace('e+', 'e');
    const dec = step && step < 1 ? Math.min(6, Math.max(0, Math.ceil(-Math.log10(step)))) : 0;
    return v.toFixed(dec);
  }

  function fmtLog(v) { const a = Math.abs(v); if (a >= 1e5 || a < 1e-4) return v.toExponential(0).replace('e+', 'e'); return String(parseFloat(v.toPrecision(2))); }

  class Plot {
    constructor(canvas, o) {
      this.c = canvas; this.ctx = canvas.getContext('2d');
      this.o = Object.assign({ title: '', xlabel: '', ylabel: '', logx: false, logy: false, legend: true, pad: { l: 54, r: 14, t: 26, b: 38 } }, o || {});
      this.series = []; this.vlines = []; this.hlines = []; this.bands = []; this.marks = [];
      this.hover = null; this._raf = 0;
      const self = this;
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => self.draw()).observe(canvas);
      canvas.addEventListener('mousemove', e => { const r = canvas.getBoundingClientRect(); self.hover = { x: e.clientX - r.left, y: e.clientY - r.top }; self.schedule(); });
      canvas.addEventListener('mouseleave', () => { self.hover = null; self.schedule(); });
      canvas.style.touchAction = 'pan-y';
    }
    schedule() { if (this._raf) return; this._raf = requestAnimationFrame(() => { this._raf = 0; this.draw(); }); }
    set(series) { this.series = series.map((s, i) => Object.assign({ color: PAL[i % PAL.length], width: 1.8 }, s)); this.draw(); return this; }
    update(i, x, y) { if (this.series[i]) { this.series[i].x = x; this.series[i].y = y; } }
    _size() {
      const dpr = window.devicePixelRatio || 1, w = this.c.clientWidth || 300, h = this.c.clientHeight || 220;
      if (this.c.width !== Math.round(w * dpr) || this.c.height !== Math.round(h * dpr)) { this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr); }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return { w, h };
    }
    _bounds() {
      const o = this.o; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const s of this.series) {
        if (s.hidden) continue;
        for (let i = 0; i < s.x.length; i++) {
          const x = s.x[i], y = s.y[i];
          if (!isFinite(x) || !isFinite(y)) continue;
          if (o.logx && x <= 0) continue; if (o.logy && y <= 0) continue;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
      if (!isFinite(x0)) { x0 = 0; x1 = 1; y0 = 0; y1 = 1; }
      if (o.xmin != null) x0 = o.xmin; if (o.xmax != null) x1 = o.xmax;
      if (o.ymin != null) y0 = o.ymin; if (o.ymax != null) y1 = o.ymax;
      for (const b of this.bands) if (o.ymin == null && o.ymax == null && !o.logy) { /* bands don't extend bounds */ }
      if (x1 === x0) { x1 = x0 + 1; }
      if (y1 === y0) { const d = Math.abs(y0) * 0.1 || 1; y0 -= d; y1 += d; }
      if (o.ymin == null && !o.logy) { const p = (y1 - y0) * 0.06; y0 -= p; if (y0 > 0 && y0 < (y1 - y0) * 0.5 && !o.noZero) y0 = 0; }
      if (o.ymax == null && !o.logy) { y1 += (y1 - y0) * 0.06; }
      return { x0, x1, y0, y1 };
    }
    _ticks(a, b, log) {
      const t = [];
      if (log) {
        for (let e = Math.floor(Math.log10(a)); e <= Math.ceil(Math.log10(b)); e++) for (const m of [1, 2, 5]) { const v = m * Math.pow(10, e); if (v >= a * 0.999 && v <= b * 1.001) t.push({ v, major: m === 1 }); }
        return t;
      }
      const st = niceStep(b - a, 6), s0 = Math.ceil(a / st - 1e-9) * st;
      for (let v = s0; v <= b + st * 1e-6; v += st) t.push({ v: Math.abs(v) < st * 1e-9 ? 0 : v, major: true, st });
      return t;
    }
    draw() {
      const { w, h } = this._size(), ctx = this.ctx, o = this.o, P = o.pad;
      ctx.clearRect(0, 0, w, h);
      const B = this._bounds(), pw = w - P.l - P.r, ph = h - P.t - P.b;
      if (pw < 20 || ph < 20) return;
      const fx = o.logx ? (x => (Math.log10(x) - Math.log10(B.x0)) / (Math.log10(B.x1) - Math.log10(B.x0))) : (x => (x - B.x0) / (B.x1 - B.x0));
      const fy = o.logy ? (y => (Math.log10(y) - Math.log10(B.y0)) / (Math.log10(B.y1) - Math.log10(B.y0))) : (y => (y - B.y0) / (B.y1 - B.y0));
      const X = x => P.l + fx(x) * pw, Y = y => P.t + (1 - fy(y)) * ph;
      this._map = { X, Y, B, P, pw, ph, fx, fy };
      // background
      ctx.fillStyle = '#fff'; ctx.fillRect(P.l, P.t, pw, ph);
      // bands
      for (const b of this.bands) {
        const ya = Math.max(B.y0, b.y0), yb = Math.min(B.y1, b.y1); if (yb <= ya) continue;
        ctx.fillStyle = b.color || 'rgba(0,135,90,0.08)'; ctx.fillRect(P.l, Y(yb), pw, Y(ya) - Y(yb));
        if (b.label) { ctx.fillStyle = b.textColor || '#64748B'; ctx.font = '10px Inter,sans-serif'; ctx.textAlign = 'left'; ctx.fillText(b.label, P.l + 5, Y(yb) + 11); }
      }
      // grid + ticks
      ctx.font = '10px "IBM Plex Mono",monospace'; ctx.fillStyle = '#6B849E'; ctx.lineWidth = 1;
      const xt = this._ticks(B.x0, B.x1, o.logx), yt = this._ticks(B.y0, B.y1, o.logy);
      ctx.textAlign = 'center';
      for (const t of xt) { const x = X(t.v); ctx.strokeStyle = t.major ? '#E2EAF5' : '#F0F4F9'; ctx.beginPath(); ctx.moveTo(x, P.t); ctx.lineTo(x, P.t + ph); ctx.stroke(); if (t.major) ctx.fillText(o.xfmt ? o.xfmt(t.v) : (o.logx ? fmtLog(t.v) : fmtNum(t.v, t.st)), x, P.t + ph + 13); }
      ctx.textAlign = 'right';
      for (const t of yt) { const y = Y(t.v); ctx.strokeStyle = t.major ? '#E2EAF5' : '#F0F4F9'; ctx.beginPath(); ctx.moveTo(P.l, y); ctx.lineTo(P.l + pw, y); ctx.stroke(); if (t.major) ctx.fillText(o.yfmt ? o.yfmt(t.v) : (o.logy ? fmtLog(t.v) : fmtNum(t.v, t.st)), P.l - 5, y + 3); }
      // zero line
      if (!o.logy && B.y0 < 0 && B.y1 > 0) { ctx.strokeStyle = '#A8BEDC'; ctx.beginPath(); ctx.moveTo(P.l, Y(0)); ctx.lineTo(P.l + pw, Y(0)); ctx.stroke(); }
      // clip + series
      ctx.save(); ctx.beginPath(); ctx.rect(P.l, P.t, pw, ph); ctx.clip();
      for (const hl of this.hlines) { ctx.strokeStyle = hl.color || '#B91C1C'; ctx.setLineDash(hl.dash || [5, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(P.l, Y(hl.y)); ctx.lineTo(P.l + pw, Y(hl.y)); ctx.stroke(); ctx.setLineDash([]); if (hl.label) { ctx.fillStyle = hl.color || '#B91C1C'; ctx.textAlign = 'right'; ctx.font = '10px Inter,sans-serif'; ctx.fillText(hl.label, P.l + pw - 4, Y(hl.y) - 3); } }
      for (const vl of this.vlines) { const x = X(vl.x); ctx.strokeStyle = vl.color || '#B91C1C'; ctx.setLineDash(vl.dash || [5, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, P.t); ctx.lineTo(x, P.t + ph); ctx.stroke(); ctx.setLineDash([]); if (vl.label) { ctx.fillStyle = vl.color || '#B91C1C'; ctx.textAlign = 'left'; ctx.font = '10px Inter,sans-serif'; ctx.fillText(vl.label, x + 4, P.t + 11); } }
      for (const s of this.series) {
        if (s.hidden || !s.x.length) continue;
        ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.width; ctx.setLineDash(s.dash || []); ctx.lineJoin = 'round';
        if (s.points) {
          const r = s.r || 2.5;
          for (let i = 0; i < s.x.length; i++) { if (!isFinite(s.y[i])) continue; ctx.beginPath(); ctx.arc(X(s.x[i]), Y(s.y[i]), r, 0, 6.2832); ctx.fill(); }
        } else {
          ctx.beginPath(); let pen = false;
          const n = s.x.length, stride = Math.max(1, Math.floor(n / (pw * 2)));
          for (let i = 0; i < n; i += stride) {
            const x = s.x[i], y = s.y[i];
            if (!isFinite(x) || !isFinite(y) || (o.logx && x <= 0) || (o.logy && y <= 0)) { pen = false; continue; }
            const px = X(x), py = Math.max(-1e4, Math.min(1e4, Y(y)));
            if (!pen) { ctx.moveTo(px, py); pen = true; } else if (s.step) { ctx.lineTo(px, ctx.__ly); ctx.lineTo(px, py); } else ctx.lineTo(px, py);
            ctx.__ly = py;
          }
          ctx.stroke();
          if (s.fill) { ctx.lineTo(X(s.x[n - 1]), Y(Math.max(B.y0, Math.min(0, B.y1)))); ctx.lineTo(X(s.x[0]), Y(Math.max(B.y0, Math.min(0, B.y1)))); ctx.closePath(); ctx.globalAlpha = 0.12; ctx.fill(); ctx.globalAlpha = 1; }
        }
        ctx.setLineDash([]);
      }
      for (const m of this.marks) {
        const px = X(m.x), py = Y(m.y); ctx.fillStyle = m.color || '#B91C1C'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(px, py, m.r || 5, 0, 6.2832); ctx.fill(); ctx.stroke();
        if (m.label) { ctx.fillStyle = m.color || '#B91C1C'; ctx.font = '600 10px Inter,sans-serif'; ctx.textAlign = px > P.l + pw * 0.7 ? 'right' : 'left'; ctx.fillText(m.label, px + (px > P.l + pw * 0.7 ? -8 : 8), py - 7); }
      }
      ctx.restore();
      // frame
      ctx.strokeStyle = '#C8D4E8'; ctx.lineWidth = 1; ctx.strokeRect(P.l + 0.5, P.t + 0.5, pw, ph);
      // labels
      ctx.fillStyle = '#0A1628'; ctx.font = '600 11px Inter,sans-serif'; ctx.textAlign = 'left';
      if (o.title) ctx.fillText(o.title, P.l, 15);
      ctx.fillStyle = '#3A5270'; ctx.font = '10.5px Inter,sans-serif'; ctx.textAlign = 'center';
      if (o.xlabel) ctx.fillText(o.xlabel, P.l + pw / 2, h - 5);
      if (o.ylabel) { ctx.save(); ctx.translate(11, P.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(o.ylabel, 0, 0); ctx.restore(); }
      // legend
      if (o.legend) {
        const items = this.series.filter(s => s.name && !s.hidden); ctx.font = '600 11px Inter,sans-serif'; const tW = o.title ? ctx.measureText(o.title).width + 16 : 0; ctx.font = '10px Inter,sans-serif'; let lx = P.l + pw;
        for (let i = items.length - 1; i >= 0; i--) {
          const tw = ctx.measureText(items[i].name).width; lx -= tw + 22; if (lx < P.l + tW) break;
          ctx.strokeStyle = items[i].color; ctx.lineWidth = 2.2; ctx.setLineDash(items[i].dash || []); ctx.beginPath(); ctx.moveTo(lx, 12); ctx.lineTo(lx + 13, 12); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = '#3A5270'; ctx.textAlign = 'left'; ctx.fillText(items[i].name, lx + 17, 15.5); lx -= 6;
        }
      }
      // hover
      if (this.hover && this.hover.x >= P.l && this.hover.x <= P.l + pw && this.hover.y >= P.t && this.hover.y <= P.t + ph) {
        const xv = o.logx ? Math.pow(10, Math.log10(B.x0) + (this.hover.x - P.l) / pw * (Math.log10(B.x1) - Math.log10(B.x0))) : B.x0 + (this.hover.x - P.l) / pw * (B.x1 - B.x0);
        ctx.strokeStyle = 'rgba(0,63,165,0.5)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(this.hover.x, P.t); ctx.lineTo(this.hover.x, P.t + ph); ctx.stroke(); ctx.setLineDash([]);
        const rows = [];
        for (const s of this.series) {
          if (s.hidden || !s.name || s.points || !s.x.length) continue;
          let lo = 0, hi = s.x.length - 1; if (xv < s.x[0] || xv > s.x[hi]) continue;
          while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s.x[m] > xv) hi = m; else lo = m; }
          const t = (xv - s.x[lo]) / ((s.x[hi] - s.x[lo]) || 1), yv = s.y[lo] + (s.y[hi] - s.y[lo]) * t;
          if (isFinite(yv)) rows.push({ n: s.name, v: yv, c: s.color });
        }
        const lines = [(o.xname || 'x') + ' = ' + (Math.abs(xv) >= 100 ? xv.toFixed(1) : xv.toPrecision(4))].concat(rows.map(r => r.n + ': ' + (Math.abs(r.v) >= 1000 || (Math.abs(r.v) < 0.01 && r.v !== 0) ? r.v.toExponential(2) : r.v.toPrecision(4))));
        ctx.font = '10px "IBM Plex Mono",monospace'; const tw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 12, th = lines.length * 13 + 6;
        let bx = this.hover.x + 12; if (bx + tw > w - 4) bx = this.hover.x - tw - 12; let by = Math.min(this.hover.y + 8, h - th - 4);
        ctx.fillStyle = 'rgba(10,22,40,0.92)'; ctx.fillRect(bx, by, tw, th);
        lines.forEach((l, i) => { ctx.fillStyle = i === 0 ? '#9FB6D4' : (rows[i - 1] ? rows[i - 1].c === '#003FA5' ? '#6FA8FF' : rows[i - 1].c : '#fff'); ctx.textAlign = 'left'; ctx.fillText(l, bx + 6, by + 14 + i * 13); });
      }
    }
  }

  /* ---------------- UI builders ---------------- */
  const UI = {};
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  UI.el = el;

  /** Build slider controls. defs: [{k,label,min,max,step,v,unit,dec,hint,log,type:'select'|'check'|'range', opts}] */
  UI.controls = function (host, defs, onChange) {
    const api = { v: {}, defs: {}, nodes: {} };
    const fire = (k) => { if (onChange) onChange(k, api.v); };
    for (const d of defs) {
      if (d.group) { host.appendChild(el('div', 'ctl-group', d.group)); continue; }
      api.defs[d.k] = d;
      const w = el('div', 'ctl');
      if (d.type === 'select') {
        w.innerHTML = '<div class="ctl-row"><span class="ctl-name">' + d.label + '</span></div>';
        const s = el('select'); d.opts.forEach(o => { const op = el('option'); op.value = o[0]; op.textContent = o[1]; s.appendChild(op); });
        s.value = d.v; api.v[d.k] = isNaN(+d.v) ? d.v : +d.v;
        s.onchange = () => { api.v[d.k] = isNaN(+s.value) ? s.value : +s.value; fire(d.k); };
        w.appendChild(s); api.nodes[d.k] = s;
      } else if (d.type === 'check') {
        const l = el('label', 'ctl-check'); const c = el('input'); c.type = 'checkbox'; c.checked = !!d.v; api.v[d.k] = !!d.v;
        c.onchange = () => { api.v[d.k] = c.checked; fire(d.k); };
        l.appendChild(c); l.appendChild(el('span', null, d.label)); w.appendChild(l); api.nodes[d.k] = c;
      } else {
        const row = el('div', 'ctl-row'), val = el('span', 'ctl-val');
        row.innerHTML = '<span class="ctl-name">' + d.label + '</span>'; row.appendChild(val);
        const r = el('input'); r.type = 'range';
        const toPos = v => d.log ? Math.log(v) : v, fromPos = p => d.log ? Math.exp(p) : p;
        r.min = toPos(d.min); r.max = toPos(d.max); r.step = d.log ? (Math.log(d.max) - Math.log(d.min)) / 400 : d.step; r.value = toPos(d.v);
        const show = () => { const dec = d.dec != null ? d.dec : (d.step < 1 ? Math.min(4, Math.ceil(-Math.log10(d.step))) : 0); val.textContent = api.v[d.k].toFixed(dec) + (d.unit ? ' ' + d.unit : ''); };
        api.v[d.k] = d.v; show();
        r.oninput = () => { let v = fromPos(+r.value); if (!d.log) v = Math.round(v / d.step) * d.step; else v = +v.toPrecision(3); api.v[d.k] = Math.min(d.max, Math.max(d.min, +v.toFixed(8))); show(); fire(d.k); };
        w.appendChild(row); w.appendChild(r);
        if (d.hint) w.appendChild(el('div', 'ctl-hint', d.hint));
        api.nodes[d.k] = r; r._show = show;
      }
      host.appendChild(w);
    }
    api.set = function (k, v, silent) {
      const d = api.defs[k], n = api.nodes[k]; if (!d || !n) return; api.v[k] = v;
      if (d.type === 'select') n.value = v; else if (d.type === 'check') n.checked = v; else { n.value = d.log ? Math.log(v) : v; n._show(); }
      if (!silent) fire(k);
    };
    api.setMany = function (obj) { for (const k in obj) api.set(k, obj[k], true); if (onChange) onChange(null, api.v); };
    return api;
  };

  /** Readout grid. defs: [{k,label,unit}] */
  UI.readouts = function (host, defs) {
    const nodes = {};
    for (const d of defs) {
      const c = el('div', 'ro'); c.innerHTML = '<div class="ro-l">' + d.label + '</div><div class="ro-v"><b>-</b><i>' + (d.unit || '') + '</i></div>';
      host.appendChild(c); nodes[d.k] = c;
    }
    return {
      set(k, text, state) { const c = nodes[k]; if (!c) return; c.querySelector('b').textContent = text; c.className = 'ro' + (state ? ' ' + state : ''); }
    };
  };

  UI.buttons = function (host, defs) {
    const out = {};
    for (const d of defs) { const b = el('button', 'btn' + (d.cls ? ' ' + d.cls : ''), d.label); b.onclick = d.onclick; host.appendChild(b); out[d.k || d.label] = b; }
    return out;
  };

  /** Simple quiz: items [{q, opts:[...], a:index, why}] */
  UI.quiz = function (host, items) {
    items.forEach((it, qi) => {
      const box = el('div', 'quiz-q'); box.appendChild(el('div', 'quiz-t', (qi + 1) + '. ' + it.q));
      const fb = el('div', 'quiz-fb');
      it.opts.forEach((o, oi) => {
        const b = el('button', 'quiz-o', o);
        b.onclick = () => { box.querySelectorAll('.quiz-o').forEach(x => x.classList.remove('ok', 'bad')); b.classList.add(oi === it.a ? 'ok' : 'bad'); fb.className = 'quiz-fb show ' + (oi === it.a ? 'ok' : 'bad'); fb.innerHTML = (oi === it.a ? '<b>Correct.</b> ' : '<b>Not quite.</b> ') + it.why; };
        box.appendChild(b);
      });
      box.appendChild(fb); host.appendChild(box);
    });
  };

  /** requestAnimationFrame loop with fixed-step accumulator. step(dt) is called with fixed dt; draw(alpha) after. */
  UI.loop = function (step, draw, dt, maxSteps) {
    let last = 0, acc = 0, run = true, id = 0, speed = 1;
    const api = {
      get speed() { return speed; }, set speed(v) { speed = v; },
      pause() { run = false; }, resume() { if (!run) { run = true; last = 0; id = requestAnimationFrame(tick); } }, get running() { return run; }
    };
    function tick(ts) {
      if (!run) return;
      if (!last) last = ts;
      let el = Math.min(0.1, (ts - last) / 1000) * speed; last = ts; acc += el;
      let n = 0; while (acc >= dt && n < (maxSteps || 200)) { step(dt); acc -= dt; n++; }
      if (n >= (maxSteps || 200)) acc = 0;
      draw(); id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick); return api;
  };

  /** Trigger KaTeX rendering if present */
  UI.math = function () {
    const go = () => { if (window.renderMathInElement) renderMathInElement(document.body, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }], throwOnError: false }); };
    if (window.renderMathInElement) go(); else window.addEventListener('load', () => setTimeout(go, 60));
  };

  /* ---------------- canvas helpers for schematic animations ---------------- */
  UI.fit = function (c) {
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth || 300, h = c.clientHeight || 160;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h); return { ctx, w, h };
  };
  UI.draw = {
    INK: '#0B1A2E', BLUE: '#003FA5', GREY: '#6B849E', LIGHT: '#C8D4E8', RED: '#B91C1C', AMBER: '#B45309', GREEN: '#00724D',
    /** zig-zag spring between two points */
    spring(ctx, x1, y1, x2, y2, coils, amp, color) {
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux, lead = Math.min(8, L * 0.15);
      ctx.strokeStyle = color || UI.draw.INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + ux * lead, y1 + uy * lead);
      const n = coils * 2, seg = (L - 2 * lead) / n;
      for (let i = 0; i < n; i++) { const t = lead + seg * (i + 0.5), sgn = i % 2 ? -1 : 1; ctx.lineTo(x1 + ux * t + nx * amp * sgn, y1 + uy * t + ny * amp * sgn); }
      ctx.lineTo(x2 - ux * lead, y2 - uy * lead); ctx.lineTo(x2, y2); ctx.stroke();
    },
    /** dashpot symbol between two points */
    damper(ctx, x1, y1, x2, y2, w, color) {
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux, m = L * 0.5, cyl = L * 0.45;
      ctx.strokeStyle = color || UI.draw.INK; ctx.lineWidth = 1.4; ctx.beginPath();
      ctx.moveTo(x1, y1); ctx.lineTo(x1 + ux * m, y1 + uy * m);
      ctx.moveTo(x1 + ux * (m - 1) + nx * w, y1 + uy * (m - 1) + ny * w); ctx.lineTo(x1 + ux * (m - 1) - nx * w, y1 + uy * (m - 1) - ny * w);
      ctx.moveTo(x2, y2); ctx.lineTo(x2 - ux * (L - m - cyl * 0.0), y2 - uy * (L - m - cyl * 0.0));
      ctx.moveTo(x1 + ux * (m - cyl * 0.4) + nx * (w + 3), y1 + uy * (m - cyl * 0.4) + ny * (w + 3));
      ctx.lineTo(x1 + ux * (m + cyl * 0.6) + nx * (w + 3), y1 + uy * (m + cyl * 0.6) + ny * (w + 3));
      ctx.lineTo(x1 + ux * (m + cyl * 0.6) - nx * (w + 3), y1 + uy * (m + cyl * 0.6) - ny * (w + 3));
      ctx.lineTo(x1 + ux * (m - cyl * 0.4) - nx * (w + 3), y1 + uy * (m - cyl * 0.4) - ny * (w + 3));
      ctx.stroke();
    },
    wheel(ctx, x, y, r, ang, color) {
      ctx.strokeStyle = color || UI.draw.INK; ctx.fillStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = ang + i * Math.PI / 2; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9); } ctx.stroke();
    },
    ground(ctx, x1, x2, y, color) { ctx.strokeStyle = color || UI.draw.GREY; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.lineWidth = 1; for (let x = x1; x < x2; x += 8) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6, y + 7); ctx.stroke(); } },
    label(ctx, t, x, y, color, align, size) { ctx.fillStyle = color || UI.draw.GREY; ctx.font = (size || 10.5) + 'px Inter,sans-serif'; ctx.textAlign = align || 'left'; ctx.fillText(t, x, y); },
    arrow(ctx, x1, y1, x2, y2, color) { const a = Math.atan2(y2 - y1, x2 - x1); ctx.strokeStyle = ctx.fillStyle = color || UI.draw.RED; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - 8 * Math.cos(a - 0.4), y2 - 8 * Math.sin(a - 0.4)); ctx.lineTo(x2 - 8 * Math.cos(a + 0.4), y2 - 8 * Math.sin(a + 0.4)); ctx.closePath(); ctx.fill(); }
  };

  root.Plot = Plot; root.UI = UI; root.PAL = PAL;
})(window);
