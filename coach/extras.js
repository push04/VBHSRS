/* Vande Bharat 3D coach: global part search, bogie compare view, "label every part" overlays and the bogie-lab component list.
   coach.js calls window.coachExtras(api) at the end of init(), handing over the few internals this file needs. */
window.coachExtras = function (A) {
  'use strict';
  const { state, cam, picks, select, setCoach, renderLayers, onCoach, $, esc, buildBogie, makeEnv, addLights, attachOrbit, stepCam, placeCam, mkCam, lab } = A;
  const TYPES = ['MC', 'TC', 'DTC', 'NDTC'];
  const TYPE_NAME = { MC: 'Motor coach', TC: 'Trailer coach', DTC: 'Driving trailer coach', NDTC: 'Non-driving trailer coach' };
  const lc = s => String(s || '').toLowerCase();
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const layerColor = id => (LAYERS[id - 1] || {}).color || '#1A5FBF';
  const typesOf = id => TYPES.filter(t => onCoach(id, t));

  /* ═════════════════════ 1. global search with live dropdown ═════════════════════ */
  const ALIAS = {
    ohe: 'overhead catenary contact wire mast cantilever dropper neutral section', catenary: 'overhead contact wire ohe', overhead: 'ohe catenary',
    propulsion: 'traction converter motor gearbox transformer chopper reactor', traction: 'motor converter gearbox rod transformer pantograph',
    suspension: 'spring damper air bogie stabiliser', brake: 'disc caliper pad brake parking wsp', brakes: 'disc caliper pad parking brake',
    power: 'pantograph vcb transformer converter battery', roof: 'rmpu pantograph vcb arrester', bogie: 'wheel axle frame spring damper motor',
    cooling: 'fan cooler radiator rmpu blower', signalling: 'rfid apc kavach beam', door: 'doors plug step', seat: 'seats'
  };
  const IDX = COMPONENTS.map(c => ({
    c, name: lc(c.name), code: lc(c.code), id: lc(c.id).replace(/_/g, ' '),
    parts: c.parts.map(p => ({ s: lc(p), raw: p })), kv: lc(c.kv.map(k => k[0] + ' ' + k[1]).join(' | ')), desc: lc(c.desc + ' ' + c.how)
  }));
  function search(q) {
    const toks = lc(q).split(/[\s,]+/).filter(Boolean); if (!toks.length) return [];
    const out = [];
    IDX.forEach(r => {
      let total = 0, via = null;
      for (const t of toks) {
        const alts = [t].concat((ALIAS[t] || '').split(' ').filter(Boolean).map(a => ({ a }))).map(x => x.a ? { w: x.a, k: .5 } : { w: x, k: 1 });
        let best = 0, altSum = 0;
        alts.forEach(({ w, k }) => {
          let s = 0;
          if (r.name.startsWith(w)) s = 100; else if (r.name.includes(' ' + w)) s = 70; else if (r.name.includes(w)) s = 50;
          else if (r.code.includes(w)) s = 45; else if (r.id.includes(w)) s = 40;
          else { const p = r.parts.find(p => p.s.includes(w)); if (p) { s = 30; if (!via || k === 1) via = p.raw; } else if (r.kv.includes(w)) s = 15; else if (r.desc.includes(w)) s = 8; }
          if (k === 1) best = Math.max(best, s); else altSum += s * .35;
        });
        best = Math.max(best, Math.min(altSum, 130)); if (!best) return;                   // each typed word must hit something
        total += best;
      }
      const hit = toks.every(t => { const w = [t].concat((ALIAS[t] || '').split(' ')); return w.some(x => x && (r.name + ' ' + r.code + ' ' + r.id + ' ' + r.parts.map(p => p.s).join(' ') + ' ' + r.kv + ' ' + r.desc).includes(x)); });
      const qq = lc(q).trim(); if (hit && total) out.push({ r, score: total + (r.name.startsWith(qq) ? 80 : 0) + (r.name.includes(qq) ? 40 : 0) - r.name.length * .3 + (onCoach(r.c.id, state.type) ? 5 : 0) - (/^vb-5\.(4|5|6|7)\d$/.test(r.code) ? 25 : 0), via });
    });
    return out.sort((a, b) => b.score - a.score).slice(0, 12);
  }
  const hl = (s, toks) => { let h = esc(s); toks.forEach(t => { if (t.length > 1) h = h.replace(new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>'); }); return h; };

  const gs = el('div'); gs.id = 'gs';
  gs.innerHTML = '<svg class="gsi" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5"/><path d="M15 15l5 5"/></svg><input id="gsq" type="search" autocomplete="off" spellcheck="false" aria-label="Search every part of the coach" placeholder="Search any part: yaw damper, pantograph, OHE mast, traction motor…  ( / )"><div id="gsr" role="listbox"></div>';
  document.querySelector('#top .brandwrap').after(gs);
  const gq = $('gsq'), gr = $('gsr'); let cur = [], act = -1, isolate = true;

  function showResults() {
    const q = gq.value.trim();
    if (!q) { gr.classList.remove('on'); gr.innerHTML = ''; cur = []; return; }
    cur = search(q); act = cur.length ? 0 : -1; const toks = lc(q).split(/[\s,]+/).filter(Boolean);
    gr.innerHTML = cur.map((x, i) => {
      const c = x.r.c, ts = typesOf(c.id), here = ts.includes(state.type);
      return `<div class="gi${i === act ? ' a' : ''}" data-i="${i}" role="option"><i style="background:${layerColor(c.layer)}"></i><div class="gt"><b>${hl(c.name, toks)}</b><small>${esc(c.code)} · ${esc(LAYERS[c.layer - 1].name)}${x.via ? ' · <u>' + hl(x.via, toks) + '</u>' : ''}</small></div><span class="gb${here ? ' here' : ''}">${here ? 'this coach' : ts.length === 4 ? 'all coaches' : 'on ' + ts.join(', ')}</span></div>`;
    }).join('') + (cur.length ? `<label class="gf"><input type="checkbox" id="gsIso"${isolate ? ' checked' : ''}> Show only the part's layer when jumping</label>` : '<div class="gn">No part matches “' + esc(q) + '”.</div>');
    gr.classList.add('on');
    gr.querySelectorAll('.gi').forEach(d => { d.onmousedown = e => { e.preventDefault(); go(cur[+d.dataset.i].r.c.id); }; d.onmousemove = () => { act = +d.dataset.i; paint(); }; });
    const f = $('gsIso'); if (f) { f.onmousedown = e => e.stopPropagation(); f.onchange = () => isolate = f.checked; }
  }
  function paint() { gr.querySelectorAll('.gi').forEach((d, i) => d.classList.toggle('a', i === act)); const a = gr.querySelector('.gi.a'); if (a) a.scrollIntoView({ block: 'nearest' }); }
  gq.addEventListener('input', showResults); gq.addEventListener('focus', showResults);
  gq.addEventListener('blur', () => setTimeout(() => gr.classList.remove('on'), 120));
  gq.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { act = Math.min(cur.length - 1, act + 1); paint(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { act = Math.max(0, act - 1); paint(); e.preventDefault(); }
    else if (e.key === 'Enter' && cur[act]) { go(cur[act].r.c.id); gq.blur(); }
    else if (e.key === 'Escape') { gq.value = ''; showResults(); gq.blur(); e.stopPropagation(); }
  });
  document.addEventListener('keydown', e => {
    const t = e.target; if (e.key === '/' && !(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) && !$('modal').classList.contains('open') && !$('cmp').classList.contains('open')) { e.preventDefault(); gq.focus(); gq.select(); }
  });

  function meshCentre(m, out) {                                  // world centre of a mesh's bounding box
    const g = m.geometry; if (!g) return null; if (!g.boundingBox) g.computeBoundingBox();
    m.updateWorldMatrix(true, false); return out.copy(g.boundingBox.getCenter(new THREE.Vector3())).applyMatrix4(m.matrixWorld);
  }
  const shown = m => { for (let o = m; o; o = o.parent) if (!o.visible) return false; return true; };
  function focusOn(id) {                                          // fly the camera to the nearest instance of a part
    const ms = picks.filter(m => m.userData.comp === id && m.geometry); if (!ms.length) return solo;
    const c0 = new THREE.Vector3(), c1 = new THREE.Vector3(); let best = null, bd = 1e9;
    ms.forEach(m => { if (!meshCentre(m, c0)) return; const d = c0.distanceTo(cam.tTgt) + (shown(m) ? 0 : 1000); if (d < bd) { bd = d; best = m; } });
    if (!best) return false; meshCentre(best, c0);
    const box = new THREE.Box3().setFromObject(best);
    ms.forEach(m => { if (m === best || !meshCentre(m, c1) || c1.distanceTo(c0) > 3) return; box.union(new THREE.Box3().setFromObject(m)); });
    const size = box.getSize(new THREE.Vector3()).length(); box.getCenter(cam.tTgt);
    cam.tDist = Math.max(3.2, Math.min(42, size * 1.9 + 2.2));
    const c = COMP_MAP[id]; if (c && c.layer === 5) cam.tPitch = Math.max(cam.tPitch, .32);
    return true;
  }
  function go(id) {
    const c = COMP_MAP[id]; if (!c) return;
    if (state.run) $('btnRun').click();
    if (!onCoach(id, state.type)) { const t = typesOf(id)[0]; if (t) setCoach(t); }
    LAYERS.forEach(L => state.vis[L.id] = isolate ? L.id === c.layer : true); state.iso = isolate ? c.layer : null; state.cut = false; renderLayers();
    select(id, true);
    document.body.classList.remove('noside');
    setTimeout(() => { if (!focusOn(id)) toast('“' + c.name + '” is listed in the Inspector; it has no separate 3D marker.'); }, 60);
    gq.value = c.name; gr.classList.remove('on');
  }
  let tt; function toast(msg) { let t = $('toast'); if (!t) { t = el('div'); t.id = 'toast'; $('stage').appendChild(t); } t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 4200); }

  /* ═════════════════════ 2. label every bogie part (main scene) and in the lab ═════════════════════ */
  const bc = { key: '', map: null };
  function bogieMeshes() {                                        // layer 5 meshes grouped by id (cached per build)
    const key = state.type + ':' + picks.length;
    if (bc.key !== key) { bc.key = key; bc.map = new Map(); picks.forEach(m => { const id = m.userData.comp, c = COMP_MAP[id]; if (c && c.layer === 5 && m.geometry && !m.isInstancedMesh) { if (!bc.map.has(id)) bc.map.set(id, []); bc.map.get(id).push(m); } }); }
    return bc.map;
  }
  const v3 = new THREE.Vector3();
  function anchorsFor(map, camera, tgt, w, h, maxD) {
    const out = [];
    map.forEach((ms, id) => {
      let best = null, bd = 1e9;
      ms.forEach(m => { if (!shown(m)) return; const p = meshCentre(m, v3); if (!p) return; const d = p.distanceTo(tgt); if (d < bd) { bd = d; best = p.clone(); } });
      if (!best || bd > (maxD || 6)) return;
      best.project(camera); if (best.z > 1) return;
      out.push({ id, label: COMP_MAP[id].name, sx: (best.x * .5 + .5) * w, sy: (-best.y * .5 + .5) * h });
    });
    return out;
  }
  const pinNo = id => { const m = /\.(\d+)$/.exec((COMP_MAP[id] || {}).code || ''); return m ? +m[1] : ''; };
  function layoutLabels(c, items, w, h, x0, x1, selId) {          // numbered pins: the number is the part's VB-5.n code
    const P = items.map(it => ({ it, x: it.sx, y: it.sy }));
    for (let k = 0; k < 14; k++) for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {   // nudge overlapping pins apart
      const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, d = Math.hypot(dx, dy) || .01;
      if (d < 19) { const f = (19 - d) / 2 / d; P[i].x -= dx * f; P[i].y -= dy * f; P[j].x += dx * f; P[j].y += dy * f; }
    }
    const dark = state.dark; c.textAlign = 'center'; c.textBaseline = 'middle';
    P.forEach(p => {                                                // thin tether from the true spot to the nudged pin
      if (Math.hypot(p.x - p.it.sx, p.y - p.it.sy) > 4) { c.strokeStyle = 'rgba(11,26,46,.35)'; c.lineWidth = .8; c.beginPath(); c.moveTo(p.it.sx, p.it.sy); c.lineTo(p.x, p.y); c.stroke(); c.fillStyle = 'rgba(11,26,46,.5)'; c.beginPath(); c.arc(p.it.sx, p.it.sy, 1.8, 0, 6.2832); c.fill(); }
    });
    let tag = null;
    P.forEach(p => {
      const id = p.it.id, on = id === selId || id === state.hov, n = pinNo(id), r = on ? 11 : 8.5;
      if (on) { tag = { p, label: p.it.label }; return; }
      c.fillStyle = '#1A5FBF'; c.strokeStyle = '#fff'; c.lineWidth = 1.4; c.beginPath(); c.arc(p.x, p.y, r, 0, 6.2832); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.font = '700 9.5px Inter, sans-serif'; c.fillText(n, p.x, p.y + .5);
    });
    if (tag) {                                                      // the active pin is drawn last, with its name beside it
      const { p, label } = tag, n = pinNo(p.it.id); c.font = '600 11px Inter, sans-serif'; const tw = c.measureText(label).width, left = p.x + 16 + tw + 16 > x1;
      c.fillStyle = '#FF6A00'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, 11, 0, 6.2832); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.font = '700 10.5px Inter, sans-serif'; c.fillText(n, p.x, p.y + .5);
      const bx = left ? p.x - 16 - tw - 14 : p.x + 16; c.fillStyle = dark ? 'rgba(12,12,12,.95)' : 'rgba(255,255,255,.96)'; c.strokeStyle = '#FF6A00'; c.lineWidth = 1.2;
      c.beginPath(); c.rect(bx, p.y - 10, tw + 14, 20, 3); c.fill(); c.stroke(); c.fillStyle = dark ? '#ECECEC' : '#0B1A2E'; c.textAlign = 'left'; c.font = '600 11px Inter, sans-serif'; c.fillText(label, bx + 7, p.y + .5);
    }
    c.textAlign = 'left';
  }
  const lblBox = el('label', 'lblall'); lblBox.innerHTML = '<input type="checkbox" id="tAllLbl"> Pin all bogie parts at once (bogie view)';
  const tl = $('tLabels'); tl && tl.parentElement.after(lblBox);
  let allLbl = false; $('tAllLbl').onchange = e => allLbl = e.target.checked;
  /* called by drawCallouts() in coach.js; returns true when it drew the labels itself */
  A.bogieLabels = (c, w, h) => {
    if (!(allLbl && state.preset === 'bogie') || state.run || cam.dist > 26) {      // default: a pin and name tag only for the selected part
      const solo = state.preset === 'bogie' && !state.run; if (!state.sel || state.run || !state.guides) return solo; const ms = picks.filter(m => m.userData.comp === state.sel && m.geometry && !m.isInstancedMesh); if (!ms.length) return solo;
      const items = anchorsFor(new Map([[state.sel, ms]]), A.getCamera(), cam.tTgt, w, h, 1e4); layoutLabels(c, items, w, h, 0, w, state.sel); return solo;
    }
    const items = anchorsFor(bogieMeshes(), A.getCamera(), cam.tTgt, w, h); if (!state.guides) return true;
    layoutLabels(c, items, w, h, 0, w, state.sel); return true;
  };

  /* ───── bogie-lab modal: clickable component list + labels over the model ───── */
  const CAT = [
    ['Frame and brackets', ['bogie_frame', 'transom', 'frame_hook', 'frame_pad', 'frame_pot', 'frame_bracket', 'bogie_plate', 'lifting_lug', 'wire_rope']],
    ['Wheelset and axle box', ['wheelset', 'wheel', 'axle', 'axlebox', 'axlebox_cover', 'ctrb_bearing', 'hot_box', 'speed_sensor', 'phonic_wheel', 'earthing', 'bogie_accel']],
    ['Primary suspension', ['control_arm', 'control_bush', 'control_plate', 'primary', 'primary_inner', 'spring_pad', 'primary_bump', 'primary_damper', 'lift_stop']],
    ['Secondary suspension', ['airspring', 'airspring_plate', 'emergency_spring', 'height_valve', 'install_lever', 'damper', 'yaw_damper', 'yaw_bracket', 'lateral_damper', 'bump_stop', 'bumper_plate', 'anti_roll', 'stab_lever', 'stab_link']],
    ['Traction link', ['center_pivot_base', 'center_pivot_pin', 'traction_link']],
    ['Brakes', ['disc', 'caliper', 'brake_pad', 'parking_brake', 'brake_hanger', 'brake_hose', 'bogie_piping', 'bc_cock', 'brake_test_point']],
    ['Drive (motor bogie)', ['motor', 'gearbox', 'motor_coupling', 'motor_fan', 'motor_tbox', 'gear_oil', 'motor_bellows', 'motor_bush', 'motor_pad', 'tm_pin', 'motor_eye', 'motor_catch', 'reaction_rod', 'gear_catch']],
    ['Signalling and cables', ['rfid_beam', 'apc_beam', 'btm_beam', 'bogie_cable']]
  ];
  const tint = (m, key, mk) => { const u = m.userData; if (!u.cl) u.cl = {}; if (!u.cl[key]) { const b = (u.m0 || m.material).clone(); mk(b); u.cl[key] = b; } return u.cl[key]; };
  const glow = (col, k) => b => { if (b.emissive) { b.emissive = new THREE.Color(col); b.emissiveIntensity = k; } };
  const paintId = (root, id, key, col, k) => root.traverse(o => { if (o.isMesh && o.userData.comp === id) o.material = key ? tint(o, key, glow(col, k)) : (o.userData.m0 || o.material); });
  let labSel = null;
  A.labParts = info => {
    const ids = new Set(); lab.scene.children.forEach(r => { if (r.userData.lab) r.traverse(o => { if (o.isMesh && o.userData.comp) ids.add(o.userData.comp); }); });
    const used = new Set(); let h = '<h4>Every component in this view (hover to find it, click to study it)</h4><div id="labcard" class="note" style="margin:0 0 8px">Click a component below to see it pinned and explained here.</div><label class="lblall"><input type="checkbox" id="labLbl"> Pin every part at once</label>';
    const grp = (name, list) => { const ok = list.filter(i => ids.has(i) && COMP_MAP[i]); ok.forEach(i => used.add(i)); if (ok.length) h += `<div class="gh">${name} · ${ok.length}</div>` + ok.map(i => `<div class="pr lp" data-id="${i}"><em>${COMP_MAP[i].code}</em><span>${esc(COMP_MAP[i].name)}</span></div>`).join(''); };
    CAT.forEach(([n, l]) => grp(n, l)); grp('Other', [...ids].filter(i => !used.has(i)));
    info.insertAdjacentHTML('beforeend', h);
    info.querySelectorAll('.lp').forEach(r => {
      r.onmouseenter = () => lab.scene.children.forEach(o => o.userData.lab && paintId(o, r.dataset.id, 'hv', 0xFFAA00, .7));
      r.onmouseleave = () => lab.scene.children.forEach(o => o.userData.lab && paintId(o, r.dataset.id, labSel === r.dataset.id ? 'sel' : null, 0xFF6A00, .9));
      r.onclick = () => labPick(r.dataset.id, info);
    });
    $('labLbl').onchange = e => lab.labels = e.target.checked; lab.labels = false; labSel = null;
    $('m2d').style.pointerEvents = 'none';
  };
  function labPick(id, info) {
    if (labSel) lab.scene.children.forEach(o => o.userData.lab && paintId(o, labSel, null));
    labSel = id; lab.scene.children.forEach(o => o.userData.lab && paintId(o, id, 'sel', 0xFF6A00, .9));
    const c = COMP_MAP[id];
    $('labcard').innerHTML = `<b>${esc(c.code)} · ${esc(c.name)}</b><br><span style="font-size:11.5px">${esc(c.desc)}</span><div class="kv" style="margin-top:6px">${c.kv.map(k => `<div><b>${esc(k[0])}</b><span>${esc(k[1])}</span></div>`).join('')}</div><p class="t" style="margin-top:6px"><b>How it works.</b> ${esc(c.how)}</p>`;
    info.querySelectorAll('.lp').forEach(r => r.classList.toggle('sel', r.dataset.id === id)); lab.hov = id;
    $('labcard').scrollIntoView({ block: 'nearest' });
  }
  function drawLabLabels() {
    const cv = $('m2d'); if (!lab.type || lab.type !== 'bogie' || !lab.r || !$('modal').classList.contains('open')) return;
    const a = document.querySelector('.mcv'), w = a.clientWidth, h = a.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    cv.style.display = 'block'; cv.style.pointerEvents = 'none'; if (cv.width !== Math.floor(w * dpr)) { cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h); if (!lab.labels && !labSel) return;
    const map = new Map(); lab.scene.children.forEach(r => { if (r.userData.lab) r.traverse(o => { if (o.isMesh && o.userData.comp && COMP_MAP[o.userData.comp]) { if (!map.has(o.userData.comp)) map.set(o.userData.comp, []); map.get(o.userData.comp).push(o); } }); });
    let items = anchorsFor(map, lab.camera, lab.cam.tTgt, w, h, 1e4); if (!lab.labels) items = items.filter(it => it.id === labSel);
    const keepSel = state.sel; state.sel = labSel;                // reuse the highlight colour logic
    layoutLabels(c, items, w, h, 0, w, labSel); state.sel = keepSel;
  }

  /* ═════════════════════ 3. compare bogies (MC vs TC, or any two) ═════════════════════ */
  const BOGIE_SPEC = {
    _common: [['Wheelbase', '2,700 mm'], ['Wheel diameter', '952 mm new / 877 mm condemning'], ['Axle capacity', '17 t'], ['Axle bearing', 'Cartridge taper roller (CTRB)'], ['Axle guidance', 'Control arms with elastomeric bush'], ['Primary suspension', 'Nested flexi-coil springs + vertical damper + bump stop'], ['Secondary suspension', 'Air spring, 2 vertical + 2 lateral + 2 yaw dampers, stabiliser'], ['Frame', 'Bolsterless welded H frame, box transoms'], ['Brake', 'Wheel-mounted discs, calipers at frame ends, 50 % spring parking brakes'], ['Air spring height', '300–305 mm']],
    MC: { 'Bogie role': 'Motor bogie', 'Bogie weight': '10.50 t', 'Unsupported mass': '3.945 t', 'Traction motors': '2 per bogie (4 per coach), frame-suspended', 'Gear units': '2 per bogie (one per axle, 19:98)', 'Flexible couplings': '2 per bogie', 'Primary spring pad': '11 mm', 'Braking': 'Regenerative (motors) + friction', 'Safety catches': 'Motor 9 mm each side, gearbox 12 mm each side', 'Frame brackets': 'Motor brackets (3 per motor) + reaction-rod brackets in use', 'Signalling hardware': 'None' },
    TC: { 'Bogie role': 'Trailer bogie', 'Bogie weight': '7.21 t', 'Unsupported mass': '3.765 t', 'Traction motors': 'None', 'Gear units': 'None', 'Flexible couplings': 'None', 'Primary spring pad': '9 mm', 'Braking': 'Friction only', 'Safety catches': 'None', 'Frame brackets': 'Motor brackets absent / unused', 'Signalling hardware': 'None' },
    DTC: { 'Bogie role': 'Trailer bogie (driving coach)', 'Bogie weight': '7.21 t (trailer bogie)', 'Unsupported mass': '3.765 t (trailer bogie)', 'Traction motors': 'None', 'Gear units': 'None', 'Flexible couplings': 'None', 'Primary spring pad': '3 mm', 'Braking': 'Friction only', 'Safety catches': 'None', 'Frame brackets': 'Motor brackets absent / unused', 'Signalling hardware': 'RFID reader beam (both bogies) + APC receiver beam (front bogie)' },
    NDTC: { 'Bogie role': 'Trailer bogie', 'Bogie weight': '7.21 t (trailer bogie)', 'Unsupported mass': '3.765 t (trailer bogie)', 'Traction motors': 'None', 'Gear units': 'None', 'Flexible couplings': 'None', 'Primary spring pad': '3 mm', 'Braking': 'Friction only', 'Safety catches': 'None', 'Frame brackets': 'Motor brackets absent / unused', 'Signalling hardware': 'None' }
  };
  const cmp = { num: {}, r: null, sL: null, sR: null, cL: null, cR: null, cam: mkCam(-.7, .38, 13.5, 0, .55, 0), L: null, R: null, tl: 'MC', tr: 'TC', ex: 0, ghost: false, onlyDiff: false, hv: null, ids: { L: new Set(), R: new Set() } };
  const ov = el('div'); ov.id = 'cmp';
  ov.innerHTML = `<div class="cm-h"><h2>Compare bogies</h2><label>Left <select id="cmL"></select></label><label>Right <select id="cmR"></select></label>
    <label>Explode <input type="range" id="cmX" min="0" max="100" value="0" style="width:90px"></label><label><input type="checkbox" id="cmG"> Grey out identical parts</label><label><input type="checkbox" id="cmD"> Differences only in table</label>
    <span class="cmv"><button data-v="plan">Plan view</button><button data-v="side">Side</button><button data-v="iso">3D</button></span><button id="cmSwap">Swap</button><button id="cmClose">Close</button></div>
    <div class="cm-b"><div class="cm-v"><canvas id="cmgl"></canvas><canvas id="cmlb"></canvas><div class="cm-t l"></div><div class="cm-t r"></div><div class="cm-k"><i class="d"></i> numbered orange parts exist on only this bogie (see the list) &nbsp; <i class="g"></i> tick "Grey out identical parts" to dim what is the same</div></div><div class="cm-i" id="cmTable"></div></div>`;
  document.body.appendChild(ov);
  ['cmL', 'cmR'].forEach(id => $(id).innerHTML = TYPES.map(t => `<option value="${t}">${t} · ${TYPE_NAME[t]}</option>`).join(''));
  $('cmL').value = 'MC'; $('cmR').value = 'TC';
  const openBtn = el('button', 'inset', '<b>Compare MC vs TC bogie</b><span>differences highlighted</span>'); openBtn.id = 'openCmp'; $('insets').appendChild(openBtn);

  function build(side) {
    const type = side === 'L' ? cmp.tl : cmp.tr, sc = side === 'L' ? cmp.sL : cmp.sR;
    for (let i = sc.children.length - 1; i >= 0; i--) if (sc.children[i].userData.cmp) sc.remove(sc.children[i]);
    const root = new THREE.Group(); root.userData.cmp = true; sc.add(root);
    const res = buildBogie(root, { noPick: true, trailer: type !== 'MC', dtc: type === 'DTC', front: true });
    cmp[side] = { root, comps: res.comps, spin: res.spin, type }; cmp.ids[side] = new Set(); root.traverse(o => { if (o.isMesh && o.userData.comp && COMP_MAP[o.userData.comp]) cmp.ids[side].add(o.userData.comp); });
  }
  function restyle() {
    const L = cmp.ids.L, R = cmp.ids.R;
    ['L', 'R'].forEach(s => { const other = s === 'L' ? R : L; cmp[s].root.traverse(o => {
      if (!o.isMesh || !o.userData.comp) return; const id = o.userData.comp, diff = !other.has(id), hv = cmp.hv === id;
      o.material = hv ? tint(o, 'hv', glow(0x00B4FF, .9)) : diff ? tint(o, 'diff', glow(0xFF6A00, .4)) : cmp.ghost ? tint(o, 'mute', b => { if (b.color) b.color.lerp(new THREE.Color(0x7F8DA6), .6); b.metalness = .05; b.roughness = .9; if (b.emissive) b.emissive = new THREE.Color(0x000000); }) : (o.userData.m0 || o.material);
    }); });
  }
  function diffTable() {
    const L = cmp.ids.L, R = cmp.ids.R, nm = id => COMP_MAP[id], BQ = { motor: '2 per bogie', gearbox: '2 per bogie', motor_tbox: '2 per bogie', motor_coupling: '2 per bogie', motor_fan: '2 per bogie', gear_oil: '2 per bogie', motor_bellows: '2 per bogie', rfid_beam: '1 per bogie', apc_beam: '1 (front bogie only)' }, qty = (id, t) => BQ[id] || (QTY_BY[id] && QTY_BY[id][t]) || nm(id).qty;
    const onlyL = [...L].filter(i => !R.has(i)), onlyR = [...R].filter(i => !L.has(i)), both = [...L].filter(i => R.has(i));
    const sL = BOGIE_SPEC[cmp.tl], sR = BOGIE_SPEC[cmp.tr], rows = Object.keys(sL).map(k => [k, sL[k], sR[k], sL[k] !== sR[k]]);
    cmp.num = {}; onlyL.concat(onlyR).forEach((id, i) => cmp.num[id] = i + 1);
    const partRow = (id, a, b) => `<tr class="pr2 d" data-id="${id}"><td><b class="nb">${cmp.num[id]}</b> ${esc(nm(id).name)} <em>${nm(id).code}</em></td><td>${a}</td><td>${b}</td></tr>`;
    let h = `<div class="cm-s"><b>${onlyL.length + onlyR.length}</b> parts differ · <b>${rows.filter(r => r[3]).length}</b> values differ · ${both.length} parts identical</div>`;
    h += `<h4>Parts present on only one bogie</h4>` + (onlyL.length + onlyR.length ? `<table class="st"><thead><tr><th>Part</th><th>${cmp.tl}</th><th>${cmp.tr}</th></tr></thead><tbody>${onlyL.map(i => partRow(i, esc(qty(i, cmp.tl)), '<span class="no">absent</span>')).join('')}${onlyR.map(i => partRow(i, '<span class="no">absent</span>', esc(qty(i, cmp.tr)))).join('')}</tbody></table>` : '<p class="t">None: both bogies carry the same parts.</p>');
    h += `<h4>Values</h4><table class="st"><thead><tr><th>Item</th><th>${cmp.tl}</th><th>${cmp.tr}</th></tr></thead><tbody>${rows.filter(r => r[3]).map(r => `<tr class="d"><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}${rows.filter(r => !r[3] && !cmp.onlyDiff).map(r => `<tr><td>${esc(r[0])}</td><td colspan="2" class="same">${esc(r[1])} (same)</td></tr>`).join('')}</tbody></table>`;
    if (!cmp.onlyDiff) h += `<h4>Same on both</h4><table class="st"><tbody>${BOGIE_SPEC._common.map(r => `<tr><td>${esc(r[0])}</td><td class="same">${esc(r[1])}</td></tr>`).join('')}</tbody></table><h4>Identical parts (${both.length})</h4><p class="t cm-same">${both.map(i => `<span class="pill pr2" data-id="${i}">${esc(nm(i).name)}</span>`).join('')}</p>`;
    $('cmTable').innerHTML = h;
    $('cmTable').querySelectorAll('.pr2').forEach(r => { r.onmouseenter = () => { cmp.hv = r.dataset.id; restyle(); }; r.onmouseleave = () => { cmp.hv = null; restyle(); }; r.onclick = () => cmpFocus(r.dataset.id); });
  }
  function cmpFocus(id) {
    const c0 = new THREE.Vector3(); let hit = null;
    ['L', 'R'].forEach(s => { if (!hit) cmp[s].root.traverse(o => { if (!hit && o.isMesh && o.userData.comp === id) hit = o; }); });
    if (hit) { const b = new THREE.Box3().setFromObject(hit); b.getCenter(c0); cmp.cam.tTgt.copy(c0); cmp.cam.tDist = Math.max(3.4, b.getSize(new THREE.Vector3()).length() * 2.2 + 2); }
  }
  function rebuild() {
    cmp.tl = $('cmL').value; cmp.tr = $('cmR').value; build('L'); build('R'); restyle(); diffTable();
    $('cmgl').parentElement.querySelector('.cm-t.l').innerHTML = `<b>${cmp.tl}</b> ${TYPE_NAME[cmp.tl]} bogie`; $('cmgl').parentElement.querySelector('.cm-t.r').innerHTML = `<b>${cmp.tr}</b> ${TYPE_NAME[cmp.tr]} bogie`;
  }
  function openCmp() {
    if (!cmp.r) {
      cmp.r = new THREE.WebGLRenderer({ canvas: $('cmgl'), antialias: true, alpha: true }); cmp.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); cmp.r.outputEncoding = THREE.sRGBEncoding; cmp.r.toneMapping = THREE.ACESFilmicToneMapping;
      const env = makeEnv(cmp.r); cmp.sL = new THREE.Scene(); cmp.sR = new THREE.Scene(); [cmp.sL, cmp.sR].forEach(s => { s.environment = env; addLights(s, false); });
      cmp.cL = new THREE.PerspectiveCamera(32, 1, .1, 100); cmp.cR = new THREE.PerspectiveCamera(32, 1, .1, 100); attachOrbit($('cmgl'), cmp.cam);
      $('cmL').onchange = $('cmR').onchange = rebuild; $('cmX').oninput = e => cmp.ex = e.target.value / 100;
      $('cmG').onchange = e => { cmp.ghost = e.target.checked; restyle(); }; $('cmD').onchange = e => { cmp.onlyDiff = e.target.checked; diffTable(); };
      const VIEWS = { plan: [-1.5708, 1.5, 9.8, 0, .4, 0], side: [0, .06, 12.8, 0, .5, 0], iso: [-.7, .4, 14, 0, .55, 0] }; ov.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { const v = VIEWS[b.dataset.v]; Object.assign(cmp.cam, { tYaw: v[0], tPitch: v[1], tDist: v[2] }); cmp.cam.tTgt.set(v[3], v[4], v[5]); });
      $('cmSwap').onclick = () => { const a = $('cmL').value; $('cmL').value = $('cmR').value; $('cmR').value = a; rebuild(); };
      $('cmClose').onclick = () => { ov.classList.remove('open'); };
    }
    ov.classList.add('open'); rebuild(); Object.assign(cmp.cam, { tYaw: -1.5708, tPitch: 1.5, tDist: 9.8 }); cmp.cam.tTgt.set(0, .4, 0); requestAnimationFrame(cmpFrame);
  }
  openBtn.onclick = openCmp;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ov.classList.contains('open')) ov.classList.remove('open'); });
  let last = performance.now();
  function cmpFrame(t) {
    if (!ov.classList.contains('open')) return; requestAnimationFrame(cmpFrame); const dt = Math.min(.05, (t - last) / 1000); last = t;
    const a = $('cmgl').parentElement, w = a.clientWidth, h = a.clientHeight; if (!w || !h) return;
    cmp.r.setSize(w, h, false); stepCam(cmp.cam, .14);
    ['L', 'R'].forEach(s => { cmp[s].comps.forEach(c => c.g.position.set(c.vec[0] * cmp.ex * 1.6, c.vec[1] * cmp.ex * 1.6, c.vec[2] * cmp.ex * 1.6)); });
    const hw = Math.floor(w / 2); cmp.r.setScissorTest(true);
    [[cmp.sL, cmp.cL, 0], [cmp.sR, cmp.cR, hw]].forEach(([sc, ca, x]) => { ca.aspect = hw / h; ca.updateProjectionMatrix(); placeCam(ca, cmp.cam); cmp.r.setViewport(x, 0, hw, h); cmp.r.setScissor(x, 0, hw, h); cmp.r.render(sc, ca); });
    cmp.r.setScissorTest(false);
    /* labels on the parts that are only on one side */
    const cv = $('cmlb'), dpr = Math.min(devicePixelRatio || 1, 2); if (cv.width !== Math.floor(w * dpr)) { cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    [['L', cmp.cL, 0], ['R', cmp.cR, hw]].forEach(([s, ca, x]) => {
      const other = cmp.ids[s === 'L' ? 'R' : 'L'], map = new Map(); cmp[s].root.traverse(o => { if (o.isMesh && o.userData.comp && !other.has(o.userData.comp)) { if (!map.has(o.userData.comp)) map.set(o.userData.comp, []); map.get(o.userData.comp).push(o); } });
      anchorsFor(map, ca, cmp.cam.tTgt, hw, h).forEach(it => {      // one numbered marker per part that exists on only this bogie
        const n = cmp.num[it.id]; if (!n) return; const on = cmp.hv === it.id, px = it.sx + x, r = on ? 12 : 9;
        c.fillStyle = on ? '#0090E0' : '#FF6A00'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(px, it.sy, r, 0, 6.2832); c.fill(); c.stroke();
        c.fillStyle = '#fff'; c.font = '700 ' + (on ? 12 : 10.5) + 'px Inter, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, px, it.sy + .5);
      });
    });
  }
  window.__coachCompare = { open: openCmp, rebuild, cmp, diff: () => ({ L: [...cmp.ids.L], R: [...cmp.ids.R] }) };

  /* keep the lab overlay drawing */
  (function loop() { drawLabLabels(); requestAnimationFrame(loop); })();
  window.__coachSearch = { search, go };
};
