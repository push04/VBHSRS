/* Live simulation for the brake piping diagram.
   A lumped-pressure model: one volume for the main reservoir circuit, one for the brake pipe, one per bogie brake cylinder circuit
   and one for the parking brake line. Thresholds come from the diagram data (governor 7.5 and 10 bar, traction cut-out 6.5 and 7.5 bar,
   brake pipe switch 3.5 and 4.5 bar, parking brake 3.5 and 4.5 bar, safety valve 10.5 bar, compressor 845 L/min, reservoir sizes).
   Volumes and rates that the drawing does not give are model values and are marked as such in the panel.
   Flow direction on every pipe is worked out from the drawing itself: a search outward from the source of each line. */
window.BrakeSim = (function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (n, a) => { const e = document.createElementNS(NS, n); if (a) for (const k in a) e.setAttribute(k, a[k]); return e; };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const BCMAX = 3.8, V_BC = 14, V_BP = 60, V_PB = 6, QC = 845 / 60, TS = 8;       // bar, litres, litres, litres, free air litres per second
  let C = null, S = null, M = null, UI = null, raf = 0, tPrev = 0, isOn = false;
  let gFlow = null, gOver = null, puffs = [], pipeEls = {}, partOv = {}, logLines = [];

  /* ───────── model of the drawing ───────── */
  function route(xy) {
    const o = [xy[0]];
    for (let i = 1; i < xy.length; i++) { const a = xy[i - 1], b = xy[i]; if (Math.abs(a[0] - b[0]) > .6 && Math.abs(a[1] - b[1]) > .6) o.push([b[0], a[1]]); o.push(b); }
    return o;
  }
  function build(D) {
    const m = { runs: {}, vMR: 0, blkBog: { B03: 1, B04: 2, BG1: 1, BG2: 2 }, bogOf: {}, pipeZone: {} };
    D.parts.forEach(p => { if (p.k === 'res' && p.m === 'MR') { const r = /(\d+)\s*L/.exec(p.sub || ''); if (r) m.vMR += +r[1]; } });
    if (!m.vMR) m.vMR = 200;
    const has = t => !!D.byTag[t];
    const adj = {};
    D.pipes.forEach(pp => {
      const a = adj[pp.m] = adj[pp.m] || {}, it = pp.items;
      for (let i = 0; i < it.length - 1; i++) { (a[it[i]] = a[it[i]] || []).push(it[i + 1]); (a[it[i + 1]] = a[it[i + 1]] || []).push(it[i]); }
    });
    const SRC = { AS: ['A01'], MR: ['A07'], BP: ['D01'], PB: ['B12/1', 'B05'] };
    if (!SRC.MR.some(has)) SRC.MR = ['B16/1', 'B16/2', 'B18/1', 'B18/2'];
    if (!SRC.BP.some(has)) SRC.BP = ['B17/1', 'B17/2', 'B19/1', 'B19/2'];
    const SINK = { BC: D.parts.filter(p => p.k === 'cyl').map(p => p.t) };
    const dist = {};
    Object.keys(adj).forEach(med => {
      const d = dist[med] = {}, q = [], sink = !SRC[med] && SINK[med];
      ((SRC[med] || SINK[med] || [])).filter(t => adj[med][t]).forEach(t => { d[t] = 0; q.push(t); });
      while (q.length) { const x = q.shift(); (adj[med][x] || []).forEach(y => { if (d[y] == null) { d[y] = d[x] + 1; q.push(y); } }); }
      if (sink) { const mx = Math.max.apply(null, Object.keys(d).map(k => d[k]).concat([0])); Object.keys(d).forEach(k => { d[k] = mx - d[k]; }); }
    });
    /* which bogie each brake-cylinder circuit serves: groups of connected parts vote by the block they sit in */
    const par = {}, fd = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    D.pipes.filter(pp => pp.m === 'BC').forEach(pp => { pp.items.forEach(t => { if (!(t in par)) par[t] = t; }); for (let i = 1; i < pp.items.length; i++) par[fd(pp.items[i])] = fd(pp.items[0]); });
    const votes = {};
    Object.keys(par).forEach(t => { const p = D.byTag[t], b = p && m.blkBog[p.b]; if (b) { const r = fd(t); (votes[r] = votes[r] || [0, 0, 0])[b]++; } });
    const bogOfTag = t => { if (!(t in par)) return 0; const v = votes[fd(t)]; return v ? (v[2] > v[1] ? 2 : 1) : 1; };
    D.pipes.forEach(pp => {
      const xy = pp.xy.filter(Boolean); if (xy.length < 2 || pp.broken || pp.id === 'a_mot') { m.runs[pp.id] = []; return; }
      let zone = pp.m;
      if (pp.m === 'BC') zone = 'BC' + (bogOfTag(pp.items[0]) || 1);
      m.pipeZone[pp.id] = zone;
      const d = dist[pp.m] || {}, dp = pp.pts.map(t => typeof t === 'string' ? d[t] : null);
      let imin = -1, vmin = 1e9; dp.forEach((v, i) => { if (v != null && v < vmin) { vmin = v; imin = i; } });
      const n = pp.pts.length, runs = [];
      const sl = (a, b) => route(pp.xy.slice(a, b + 1).filter(Boolean));
      if (imin > 0 && imin < n - 1 && dp[0] != null && dp[n - 1] != null && dp[0] > vmin && dp[n - 1] > vmin) {
        runs.push({ path: sl(0, imin), dir: -1 }); runs.push({ path: sl(imin, n - 1), dir: 1 });
      } else {
        const a = dp.find(v => v != null), b = [...dp].reverse().find(v => v != null); let dir = 1;
        if (a != null && b != null) dir = a <= b ? 1 : -1; else if (b != null && a == null) dir = -1;
        runs.push({ path: route(xy), dir });
      }
      runs.forEach(r => { let L = 0; r.cum = [0]; for (let i = 1; i < r.path.length; i++) { L += Math.hypot(r.path[i][0] - r.path[i - 1][0], r.path[i][1] - r.path[i - 1][1]); r.cum.push(L); } r.len = L; r.n = clamp(Math.round(L / 26), 1, 16); r.off = Math.random(); });
      m.runs[pp.id] = runs.filter(r => r.len > 4);
    });
    /* bogie of each part: from its pipes, else its block */
    D.parts.forEach(p => { const g = bogOfTag(p.t); m.bogOf[p.t] = g || m.blkBog[p.b] || 1; });
    m.hasComp = has('A01'); m.hasDriver = has('D01');
    return m;
  }

  /* ───────── physics ───────── */
  function fresh(cold) {
    return {
      p: { MR: cold ? 0 : 9.2, BP: cold ? 0 : 5.0, BC: [0, 0], PB: cold ? 0 : 6.0 },
      comp: false, compMode: 'auto', lever: 'rel', lvl: 50, load: 80, park: !!cold, flt: 'none', wsp: [0, 0],
      fl: { AS: 0, MR: 0, BP: 0, BC1: 0, BC2: 0, PB: 0, CT: 0 }, rate: { BP: 0, BC: [0, 0], PB: 0 }, relief: 0,
      mrOK: !cold, bpOK: !cold, pbRel: !cold, act: {}, pulse: 0, drain: 0, speed: 1, paused: false, t: 0, lastVent: 0
    };
  }
  function log(msg) { logLines.unshift(msg); logLines.length = Math.min(logLines.length, 2); if (UI) UI.log.innerHTML = logLines.map(l => '<span>' + l + '</span>').join(''); }
  function step(dt) {
    const P = S.p, mrPrev = S.p.MR, was = { comp: S.comp, mrOK: S.mrOK, bpOK: S.bpOK, pbRel: S.pbRel, relief: S.relief > 0 };
    /* compressor and governor */
    if (S.compMode === 'auto') { if (!S.comp && P.MR <= 7.5) S.comp = true; else if (S.comp && P.MR >= 10) S.comp = false; if (S.flt === 'gov') S.comp = true; }
    else if (S.compMode === 'off') S.comp = false; else S.comp = true;
    const Qc = S.comp ? QC * TS * (1 - .35 * clamp(P.MR / 12, 0, 1)) : 0;
    /* driver demand */
    const emg = S.lever === 'emg', lv = emg ? 1 : S.lever === 'svc' ? S.lvl / 100 : 0, lf = .55 + .45 * S.load / 100;
    /* brake pipe */
    let dBP = 0;
    if (emg) dBP = -Math.min(P.BP, 1.4 * dt);
    else if (P.BP < 5.0 && P.MR > P.BP + .4) dBP = Math.min(5.0 - P.BP, .35 * dt);
    if (S.flt === 'bpleak') dBP -= .5 * (P.BP / 5) * dt;
    dBP = Math.max(dBP, -P.BP);
    const bpPrev = P.BP; P.BP = clamp(P.BP + dBP, 0, 5.2);
    /* brake cylinders: electronic demand, or the distributor valve backup when the brake pipe falls */
    const backup = clamp((5.0 - P.BP) / (5.0 - 3.8), 0, 1);
    const dBC = [0, 0];
    for (let i = 0; i < 2; i++) {
      let tg = Math.min(Math.max(lv, backup) * BCMAX * lf, Math.max(0, P.MR - .4));
      if (S.wsp[i] > 0) { tg = Math.min(tg, .25); S.wsp[i] -= dt; }
      let dp;
      if (P.BC[i] < tg) dp = Math.min(tg - P.BC[i], 1.3 * dt);
      else dp = -Math.min(P.BC[i] - tg, 1.8 * dt);
      P.BC[i] = clamp(P.BC[i] + dp, 0, BCMAX + .1); dBC[i] = dp;
    }
    /* parking brake line */
    const pbT = S.park ? 0 : Math.min(6.0, P.MR), pbPrev = P.PB;
    let dPB = P.PB < pbT ? Math.min(pbT - P.PB, .45 * dt) : -Math.min(P.PB - pbT, .7 * dt);
    if (P.PB < pbT && P.MR < 4) dPB = 0;
    P.PB = clamp(P.PB + dPB, 0, 10);
    /* main reservoir balance: litres of free air per second */
    const draw = (V_BC * (Math.max(0, dBC[0]) + Math.max(0, dBC[1])) + V_BP * Math.max(0, dBP) + V_PB * Math.max(0, dPB)) / dt;
    const leak = S.flt === 'mrleak' ? 5 * P.MR / 10 : .01 * P.MR;
    S.relief = P.MR > 10.5 ? 4 * (P.MR - 10.5) + 1 : 0;
    P.MR = clamp(P.MR + (Qc - draw - leak - S.relief) / M.vMR * dt, 0, 10.8);
    /* interlocks, with the switching points of the drawing */
    if (P.MR < 6.5) S.mrOK = false; else if (P.MR >= 7.5) S.mrOK = true;
    if (P.BP < 3.5) S.bpOK = false; else if (P.BP >= 4.5) S.bpOK = true;
    if (P.PB < 3.5) S.pbRel = false; else if (P.PB >= 4.5) S.pbRel = true;
    /* rates for the display */
    const k = 1 - Math.exp(-dt * 5), tgt = {
      AS: S.comp ? 1 : 0, MR: clamp(Math.max(Qc, draw, S.flt === 'mrleak' ? 2 : 0) / 8, 0, 1), BP: clamp((P.BP - bpPrev) / dt / .5, -1, 1) + (S.flt === 'bpleak' && !emg ? .25 : 0),
      BC1: clamp(dBC[0] / dt / 1.3, -1, 1), BC2: clamp(dBC[1] / dt / 1.3, -1, 1), PB: clamp((P.PB - pbPrev) / dt / .45, -1, 1)
    };
    tgt.CT = Math.max(Math.abs(tgt.BC1), Math.abs(tgt.BC2), Math.abs(tgt.PB)) * .7;
    Object.keys(tgt).forEach(z => { S.fl[z] += (tgt[z] - S.fl[z]) * k; });
    S.rate.BP = (P.BP - bpPrev) / dt; S.rate.BC = [dBC[0] / dt, dBC[1] / dt]; S.rate.PB = (P.PB - pbPrev) / dt;
    /* what the valves are doing */
    S.act = {};
    for (let i = 0; i < 2; i++) { const b = i + 1; S.act['A1.' + b] = dBC[i] > 0; S.act['A2.' + b] = dBC[i] < 0; S.act['E.' + b] = !emg; }
    S.t += dt;
    /* events */
    const who = M.hasComp ? 'Compressor' : 'Compressor on another coach';
    if (S.comp && !was.comp) { log(who + ' starts at ' + P.MR.toFixed(1) + ' bar'); S.drain = M.hasComp ? 1.6 : 0; } else if (!S.comp && was.comp) { log(who + ' stops at ' + P.MR.toFixed(1) + ' bar'); S.drain = M.hasComp ? 1.6 : 0; }
    if (!S.mrOK && was.mrOK) log('Main reservoir below 6.5 bar: traction cut out'); else if (S.mrOK && !was.mrOK) log('Main reservoir back above 7.5 bar');
    if (!S.bpOK && was.bpOK) log('Brake pipe below 3.5 bar: traction cut out'); else if (S.bpOK && !was.bpOK) log('Brake pipe back above 4.5 bar');
    if (!S.pbRel && was.pbRel) log('Parking brake applied (below 3.5 bar)'); else if (S.pbRel && !was.pbRel) log('Parking brake released (above 4.5 bar)');
    if (S.relief > 0 && !was.relief) log('Safety valve lifts at 10.5 bar');
    if (S.drain > 0) S.drain -= dt; if (S.pulse > 0) S.pulse -= dt;
  }
  /* pressure of the zone a pipe or part belongs to; null when the drawing does not say */
  function zoneP(z) {
    const P = S.p;
    switch (z) { case 'MR': return P.MR; case 'AS': return S.comp ? Math.min(12, P.MR + .4) : P.MR; case 'BP': return P.BP; case 'BC1': return P.BC[0]; case 'BC2': return P.BC[1]; case 'PB': return P.PB; default: return null; }
  }
  function partZone(p) {
    if (p.m === 'BC') return 'BC' + (M.bogOf[p.t] || 1);
    if (p.m === 'CT') { if (p.t === 'A14') return 'MR'; return null; }
    return p.m;
  }
  const venting = z => { const r = z === 'BP' ? S.rate.BP : z === 'PB' ? S.rate.PB : z === 'BC1' ? S.rate.BC[0] : z === 'BC2' ? S.rate.BC[1] : 0; return r < -.04; };

  /* ───────── drawing ───────── */
  function layers() {
    const D = C.D;
    gFlow = mk('g', { class: 'bsflow' }); gOver = mk('g', { class: 'bsover' });
    const gq = C.svg.querySelector('.gq'), gl = C.svg.querySelector('.gl');
    C.svg.insertBefore(gFlow, gq); C.svg.insertBefore(gOver, gl);
    pipeEls = {}; partOv = {}; puffs = [];
    D.pipes.forEach(pp => {
      const g = mk('g', { class: 'bsp m-' + pp.m }), runs = M.runs[pp.id] || [], dots = [];
      runs.forEach(r => { r.dots = []; for (let i = 0; i < r.n; i++) { const c = mk('circle', { r: 2.3, fill: C.MED[pp.m].c }); g.appendChild(c); r.dots.push(c); } });
      gFlow.appendChild(g); pipeEls[pp.id] = g;
    });
    const gp = C.svg.querySelector('.gp'); gp.querySelectorAll('.pipe').forEach(g => { pipeEls['ln:' + g.getAttribute('data-id')] = g.querySelector('.ln'); });
    D.parts.forEach(p => {
      if (p.k === 'node' || p.k === 'port') return;
      const z = partZone(p), o = { p, z };
      if (p.k === 'res') { o.fill = mk('rect', { x: p.x - 15, width: 30, rx: 5, class: 'bsfill' }); gOver.appendChild(o.fill); }
      if (p.k === 'comp') { o.spin = mk('circle', { cx: p.x, cy: p.y, r: 15, class: 'bsspin' }); gOver.appendChild(o.spin); }
      if (['res', 'gauge', 'psw', 'cyl', 'cylp', 'safety'].includes(p.k) && (z || p.k === 'safety')) { o.txt = mk('text', { x: p.x, y: p.y + (p.k === 'res' ? 25 : 24), class: 'bsval', 'text-anchor': 'middle' }); gOver.appendChild(o.txt); }
      if (['check', 'valve2', 'dryer', 'filter', 'relay', 'mv', 'dump', 'shuttle', 'prv', 'orifice', 'stv', 'lv', 'cock', 'cocksw', 'hose', 'box'].includes(p.k)) { o.glow = mk('circle', { cx: p.x, cy: p.y, r: 15, class: 'bsglow', stroke: C.MED[p.m] ? C.MED[p.m].c : '#64748B' }); gOver.appendChild(o.glow); }
      if (/\.A[12]$|\.E$|^A14$|^A12$|^B09$|^G01\/\d$/.test(p.t)) { o.dot = mk('circle', { cx: p.x + 12, cy: p.y - 12, r: 3.6, class: 'bsdot' }); gOver.appendChild(o.dot); }
      if (o.fill || o.spin || o.txt || o.glow || o.dot) partOv[p.t] = o;
    });
    /* neighbours of valve-like parts, for the glow */
    Object.keys(partOv).forEach(t => { const o = partOv[t]; if (o.glow) o.pipes = (D.adj[t] || []).map(e => e.pipe.id); });
  }
  function bogieOfAct(tag) { const m = /^B0([34])\./.exec(tag); return m ? (m[1] === '3' ? 1 : 2) : (M.bogOf[tag] || 1); }
  function puff(x, y, big) { const c = mk('circle', { cx: x, cy: y, r: 4, class: 'bspuff' }); gOver.appendChild(c); puffs.push({ c, t: 0, big: big ? 1.4 : 1 }); }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dtr = Math.min(.5, (now - tPrev) / 1000 || 0); tPrev = now;
    if (!S.paused) { const tot = dtr * S.speed, sub = Math.max(1, Math.ceil(tot / .04)); for (let i = 0; i < sub; i++) step(tot / sub); }
    paint(Math.min(dtr, .1));
  }
  function paint(dt) {
    const D = C.D, P = S.p, vbw = (C.svg.getAttribute('viewBox') || '0 0 1600 1130').split(/[ ,]+/)[2] || 1600, ks = clamp(vbw / (C.wrap.clientWidth || 900), .7, 2.4);
    /* pipes: pressure shows as strength, flow as moving dots */
    D.pipes.forEach(pp => {
      const z = M.pipeZone[pp.id] || pp.m, ln = pipeEls['ln:' + pp.id], g = pipeEls[pp.id];
      let f = z === 'AS' ? S.fl.AS : z === 'MR' ? S.fl.MR : z === 'CT' ? S.fl.CT : S.fl[z] || 0;
      const pr = zoneP(z), ref = z === 'BP' ? 5.2 : /^BC/.test(z) ? BCMAX : z === 'PB' ? 6 : 10;
      if (ln) ln.setAttribute('stroke-opacity', pr == null ? (z === 'CT' ? .55 + .3 * Math.abs(S.fl.CT) : .6) : (.22 + .78 * clamp(pr / ref, 0, 1)).toFixed(2));
      if (!g) return;
      const runs = M.runs[pp.id] || []; const mag = Math.abs(f);
      g.style.display = mag > .03 ? '' : 'none'; if (mag <= .03) return;
      const ex = f < 0;
      runs.forEach(r => {
        r.off = (r.off + dt * (.12 + .9 * mag) * 1.6 * (ex ? -1 : 1) * r.dir * (r.dir < 0 ? 1 : 1)) % 1; if (r.off < 0) r.off += 1;
        r.dots.forEach((c, i) => {
          let s = ((i / r.n) + r.off) % 1 * r.len, k = 1; while (k < r.cum.length - 1 && r.cum[k] < s) k++;
          const a = r.path[k - 1], b = r.path[k], seg = r.cum[k] - r.cum[k - 1] || 1, u = (s - r.cum[k - 1]) / seg;
          c.setAttribute('cx', (a[0] + (b[0] - a[0]) * u).toFixed(1)); c.setAttribute('cy', (a[1] + (b[1] - a[1]) * u).toFixed(1));
          c.setAttribute('opacity', (.45 + .5 * mag).toFixed(2)); c.setAttribute('r', ((1.8 + 1.2 * mag) * (.55 + .45 * ks) * 1.1).toFixed(1)); c.classList.toggle('ex', ex);
        });
      });
    });
    /* parts */
    const flowOf = o => { let m = 0; (o.pipes || []).forEach(id => { const z = M.pipeZone[id] || 'CT', f = Math.abs(z === 'AS' ? S.fl.AS : z === 'MR' ? S.fl.MR : z === 'CT' ? S.fl.CT : S.fl[z] || 0); if (f > m) m = f; }); return m; };
    Object.keys(partOv).forEach(t => {
      const o = partOv[t], p = o.p, pr = o.z ? zoneP(o.z) : null;
      if (o.fill && pr != null) { const h = 20 * clamp(pr / 10, 0, 1); o.fill.setAttribute('y', (p.y + 10 - h).toFixed(1)); o.fill.setAttribute('height', h.toFixed(1)); }
      if (o.spin) { o.spin.style.display = S.comp ? '' : 'none'; o.spin.style.transformOrigin = p.x + 'px ' + p.y + 'px'; o.spin.setAttribute('transform', 'rotate(' + ((S.t * 360 * 2) % 360).toFixed(0) + ' ' + p.x + ' ' + p.y + ')'); }
      if (o.txt) {
        let s = '';
        if (p.k === 'safety') s = S.relief > 0 && /10\.5/.test(p.sub || '') ? 'LIFTING' : '';
        else if (p.k === 'psw') {
          const m = /(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*bar/.exec(p.sub || ''), q = pr;
          if (m && q != null) { const hi = +m[1], lo = +m[2]; o.st = q >= hi ? true : q < lo ? false : (o.st == null ? true : o.st); const W = { B10: ['released', 'applied'], B07s: ['closed', 'open'], B24: ['closed', 'open'] }[p.t] || ['above', 'below']; s = q.toFixed(1) + ' · ' + (o.st ? W[0] : W[1]); }
          else if (q != null && p.t === 'A14') s = S.comp ? 'compressor on' : 'compressor off';
        } else if (pr != null) s = pr.toFixed(1);
        if (o.last !== s) { o.txt.textContent = s; o.last = s; }
      }
      if (o.glow) { const f = flowOf(o); o.glow.setAttribute('stroke-opacity', f > .05 ? (.3 + .6 * f).toFixed(2) : 0); }
      if (o.dot) {
        let on = false; const tg = t0 => t0;
        if (/\.A1$/.test(t)) on = S.act['A1.' + bogieOfAct(t)]; else if (/\.A2$/.test(t)) on = S.act['A2.' + bogieOfAct(t)]; else if (/\.E$/.test(t)) on = S.act['E.' + bogieOfAct(t)];
        else if (t === 'A14') on = S.comp; else if (t === 'A12') on = S.drain > 0; else if (/^G01\//.test(t)) on = S.wsp[bogieOfAct(t) - 1] > 0; else if (t === 'B09') on = S.pulse > 0;
        o.dot.setAttribute('class', 'bsdot' + (on ? ' on' : ''));
      }
    });
    /* exhaust puffs where air leaves */
    S.lastVent -= dt;
    if (S.lastVent <= 0) {
      let any = false;
      const at = (tag, big) => { const q = C.D.byTag[tag]; if (q) { puff(q.x, q.y, big); any = true; } };
      if (S.drain > 0) at('A11', true);
      if (S.relief > 0) { C.D.parts.filter(p => p.k === 'safety' && /10\.5/.test(p.sub || '')).forEach(p => at(p.t, true)); }
      if (venting('BP')) { at('D01') || 0; }
      ['BC1', 'BC2'].forEach((z, i) => { if (venting(z)) { const b = i + 1; C.D.parts.filter(p => p.k === 'relay' && bogieOfAct(p.t) === b).forEach(p => at(p.t)); } });
      if (venting('PB')) at('B09');
      S.wsp.forEach((w, i) => { if (w > 0) at('G01/' + (i * 2 + 1)), at('G01/' + (i * 2 + 2)); });
      S.lastVent = any ? .22 : .1;
    }
    for (let i = puffs.length - 1; i >= 0; i--) { const q = puffs[i]; q.t += dt; const k = q.t / .9; if (k >= 1) { q.c.remove(); puffs.splice(i, 1); continue; } q.c.setAttribute('r', (4 + 22 * k * q.big).toFixed(1)); q.c.setAttribute('opacity', (.55 * (1 - k)).toFixed(2)); }
    gauges();
  }

  /* ───────── controls and readouts ───────── */
  function gauges() {
    const P = S.p, set = (k, v, ref) => { const g = UI.g[k]; if (!g) return; g.b.textContent = v.toFixed(1); g.i.style.width = (100 * clamp(v / ref, 0, 1)).toFixed(0) + '%'; };
    set('MR', P.MR, 11); set('BP', P.BP, 5.5); set('BC1', P.BC[0], 4); set('BC2', P.BC[1], 4); set('PB', P.PB, 7);
    UI.tr.className = 'bsch ' + (S.mrOK && S.bpOK && S.pbRel ? 'ok' : 'bad');
    UI.tr.textContent = S.mrOK && S.bpOK && S.pbRel ? 'Traction allowed' : 'Traction cut out: ' + [!S.mrOK && 'low air', !S.bpOK && 'brake pipe vented', !S.pbRel && 'parking brake on'].filter(Boolean).join(', ');
    UI.cp.className = 'bsch ' + (S.comp ? 'on' : ''); UI.cp.textContent = M.hasComp ? (S.comp ? 'Compressor running' : 'Compressor stopped') : (S.comp ? 'Air arriving on the train pipe' : 'Train pipe charged');
    UI.pk.className = 'bsch ' + (S.pbRel ? '' : 'on'); UI.pk.textContent = S.pbRel ? 'Parking brake released' : 'Parking brake applied';
    const ven = venting('BP') || venting('BC1') || venting('BC2') || venting('PB');
    UI.note.textContent = ven ? 'Venting: air leaves to the atmosphere through the exhaust, so pressure falls toward 0 bar gauge. This circuit has no vacuum.' : '';
    const sel = C.st.sel, live = document.getElementById('bsLive');
    if (sel && live && C.D.byTag[sel]) {
      const p = C.D.byTag[sel], z = partZone(p), pr = z ? zoneP(z) : null;
      const fl = z ? (z === 'AS' ? S.fl.AS : z === 'MR' ? S.fl.MR : S.fl[z] || 0) : S.fl.CT;
      live.querySelector('[data-k=p]').textContent = pr == null ? 'pilot line' : pr.toFixed(2) + ' bar';
      live.querySelector('[data-k=s]').textContent = Math.abs(fl) < .05 ? 'No flow, line holds its pressure' : fl > 0 ? 'Air flowing in, pressure rising' : 'Venting to the atmosphere';
    }
  }
  function ui() {
    const bar = document.createElement('div'); bar.className = 'bssim'; bar.id = 'bsBar';
    bar.innerHTML = `<div class="bsg">${[['MR', 'Main reservoir'], ['BP', 'Brake pipe'], ['BC1', 'Cylinders, bogie 1'], ['BC2', 'Cylinders, bogie 2'], ['PB', 'Parking brake']].map(a => `<div class="bsgg" data-g="${a[0]}"><span>${a[1]}</span><div class="bsbar"><i></i></div><b>0.0</b><small>bar</small></div>`).join('')}</div>
      <div class="bsr">
        <div class="bsc"><span>Driver's brake</span><div class="bsseg" data-c="lever"><button data-v="rel" class="on">Release</button><button data-v="svc">Service</button><button data-v="emg" class="em">Emergency</button></div><input type="range" id="bsLvl" min="10" max="100" value="50" aria-label="Service brake level"></div>
        ${M.hasComp ? `<div class="bsc"><span>Compressor</span><div class="bsseg" data-c="comp"><button data-v="auto" class="on">Auto</button><button data-v="off">Off</button><button data-v="on">Force on</button></div></div>` : ''}
        <div class="bsc"><span>Parking brake</span><div class="bsseg" data-c="park"><button data-v="0" class="on">Release</button><button data-v="1">Apply</button></div></div>
        <div class="bsc"><span>Passenger load</span><input type="range" id="bsLoad" min="0" max="100" value="80" aria-label="Passenger load"></div>
        <div class="bsc"><span>Fault</span><select id="bsFlt"><option value="none">None</option>${M.hasComp ? '<option value="gov">Governor stuck on</option>' : ''}<option value="mrleak">Main reservoir leak</option><option value="bpleak">Brake pipe leak</option></select></div>
        <div class="bsc"><span>Events</span><div class="bsbtn"><button id="bsWsp">Wheel slide</button><button id="bsCold">Cold start</button></div></div>
      </div>
      <div class="bsr bsrs"><span class="bsch" id="bsTr"></span><span class="bsch" id="bsCp"></span><span class="bsch" id="bsPk"></span>
        <span class="bsmv"><button id="bsPlay" aria-label="Pause or resume">Pause</button><select id="bsSpd" aria-label="Speed"><option value="1">1x</option><option value="2">2x</option><option value="4">4x</option></select></span></div>
      <div class="bsnote" id="bsNote"></div><div class="bslog" id="bsLog"></div>
      <details class="bsfine"><summary>About this model</summary>Teaching model. Switching points, the 845 L/min compressor and the reservoir sizes come from the drawing. Brake cylinder pressure (3.8 bar full), pipe volumes and fill rates are representative, and charging time is shortened so the changes are easy to watch.</details>`;
    bar.insertAdjacentHTML('afterbegin', '<button class="bshide" id="bsHide" aria-label="Hide or show the controls">Hide controls</button>');
    C.wrap.appendChild(bar);
    UI = { bar, g: {}, tr: bar.querySelector('#bsTr'), cp: bar.querySelector('#bsCp'), pk: bar.querySelector('#bsPk'), note: bar.querySelector('#bsNote'), log: bar.querySelector('#bsLog') };
    bar.querySelectorAll('[data-g]').forEach(e => { UI.g[e.dataset.g] = { i: e.querySelector('i'), b: e.querySelector('b') }; });
    const seg = (name, fn) => { const s = bar.querySelector('[data-c=' + name + ']'); if (!s) return; s.querySelectorAll('button').forEach(b => b.onclick = () => { s.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset.v); }); };
    seg('lever', v => { S.lever = v; if (v === 'emg') log('Emergency: brake pipe vented, backup brake fills the cylinders'); });
    seg('comp', v => { S.compMode = v; });
    seg('park', v => { S.park = v === '1'; S.pulse = 1; log(S.park ? 'Parking brake line vented' : 'Parking brake line charging'); });
    bar.querySelector('#bsLvl').oninput = e => { S.lvl = +e.target.value; if (S.lever !== 'svc') { S.lever = 'svc'; bar.querySelectorAll('[data-c=lever] button').forEach(x => x.classList.toggle('on', x.dataset.v === 'svc')); } };
    bar.querySelector('#bsLoad').oninput = e => { S.load = +e.target.value; };
    bar.querySelector('#bsFlt').onchange = e => { S.flt = e.target.value; log({ none: 'Fault cleared', gov: 'Governor stuck: it will not stop the compressor', mrleak: 'Leak on the main reservoir line', bpleak: 'Leak on the brake pipe' }[S.flt]); };
    bar.querySelector('#bsWsp').onclick = () => { if (S.p.BC[0] > .6) { S.wsp[0] = 1.6; log('Wheel slide on bogie 1: dump valves vent the cylinders, then reapply'); } else log('Apply the brake first: wheel slide only shows while braking'); };
    bar.querySelector('#bsCold').onclick = () => { const { flt, lvl, load, compMode, paused } = S; S = fresh(true); Object.assign(S, { flt, lvl, load, compMode, paused }); S.speed = +bar.querySelector('#bsSpd').value; reset(); log('Cold start: reservoir empty, parking brake applied'); };
    bar.querySelector('#bsHide').onclick = e => { const h = bar.classList.toggle('hid'); e.target.textContent = h ? 'Show controls' : 'Hide controls'; if (C.fit) C.fit(); };
    bar.querySelector('#bsPlay').onclick = e => { S.paused = !S.paused; e.target.textContent = S.paused ? 'Resume' : 'Pause'; };
    bar.querySelector('#bsSpd').onchange = e => { S.speed = +e.target.value; };
  }
  function reset() {
    const b = UI.bar; b.querySelectorAll('[data-c=lever] button').forEach(x => x.classList.toggle('on', x.dataset.v === 'rel'));
    b.querySelectorAll('[data-c=comp] button').forEach(x => x.classList.toggle('on', x.dataset.v === 'auto'));
    b.querySelectorAll('[data-c=park] button').forEach(x => x.classList.toggle('on', x.dataset.v === (S.park ? '1' : '0')));
  }

  /* ───────── public ───────── */
  function start() {
    if (isOn) return; isOn = true; C.btn.classList.add('on'); C.btn.textContent = 'Simulating';
    if (!M) M = build(C.D);
    S = S || fresh(true);
    layers(); ui(); reset(); C.svg.classList.add('bsonly'); if (C.fit) C.fit();
    log('Cold start: the compressor charges the empty reservoir. Then try the brake.');
    tPrev = performance.now(); raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (!isOn) return; isOn = false; cancelAnimationFrame(raf);
    if (gFlow) gFlow.remove(); if (gOver) gOver.remove(); if (UI && UI.bar) UI.bar.remove(); UI = null; gFlow = gOver = null; puffs = []; pipeEls = {}; partOv = {};
    if (C && C.svg) C.svg.classList.remove('bsonly'); if (C && C.btn) { C.btn.classList.remove('on'); C.btn.textContent = 'Simulate'; }
  }
  function attach(c) {
    stop(); C = c; M = null; S = null; logLines = [];
    C.btn = c.host.ctl.querySelector('#bdSim'); if (C.btn) C.btn.onclick = () => (isOn ? stop() : start());
  }
  function detach() { stop(); C = null; M = null; S = null; }
  function partInfo(tag) {
    if (!isOn) return '';
    return `<div class="bdh">LIVE</div><div class="bslive" id="bsLive"><div><span>Pressure</span><b data-k="p">–</b></div><div><span>Air</span><b data-k="s">–</b></div></div>`;
  }
  return { attach, detach, active: () => isOn, partInfo };
})();
