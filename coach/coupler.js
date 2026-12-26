/* Front coupler study view (DTC): takes the nose cone off, makes the cab shell see-through, opens and closes the knuckle,
   and explains the tight-lock coupler. Facts are from the Vande Bharat maintenance manual, section 5.2. */
(function () {
  const V = window.__coach; if (!V) return;
  const $ = id => document.getElementById(id), stage = $('stage'); if (!stage) return;
  let panel = null, open = false, manual = true;
  const figMats = new Map();
  /* show the coupler in the colours of the manual's figures, or as steel */
  function paint(on) {
    V.parts.forEach(p => { if (/^cbc_/.test(p.id)) p.g.traverse(m => {
      const hex = m.userData.fig; if (hex === undefined || !m.userData.m0) return;
      if (!m.userData.steel) m.userData.steel = m.userData.m0;
      if (on && !figMats.has(hex)) figMats.set(hex, new THREE.MeshStandardMaterial({ color: new THREE.Color(hex).convertSRGBToLinear(), metalness: .15, roughness: .55 }));
      m.userData.m0 = on ? figMats.get(hex) : m.userData.steel;
    }); });
    V.applyMaterials(); V.wake(800);
  }

  const PARTS = [['cbc_body', 'Head and shank'], ['cbc_knuckle', 'Knuckle'], ['cbc_lock', 'Lock'], ['cbc_thrower', 'Knuckle thrower'], ['cbc_lift', 'Lock lifter and rod'], ['cbc_pins', 'Pins'],
    ['cbc_support', 'Support device'], ['cbc_wear', 'Wear plate'], ['cbc_draft', 'Draft gear'], ['cbc_silent', 'Silent block'], ['front_coupler', 'Pocket and hoses'], ['nose_cone', 'Nose cone']];

  const HTML = `
    <div class="cph"><b>Front coupler</b><span>Tight-lock centre buffer coupler, AAR type H</span><button data-a="close" aria-label="Close the coupler guide">Close</button></div>
    <div class="cpb">
      <div class="cpr"><button data-a="cone" class="pri"></button><button data-a="knuckle"></button><button data-a="colour"></button></div>
      <div class="cpr"><button data-a="couple">Play coupling</button><button data-a="uncouple">Play uncoupling</button></div>
      <p data-a="step" aria-live="polite"></p>
      <p class="cps" data-a="note"></p>
      <p><b>What it is for.</b> Think of two hands hooking their fingers together. This is the hand at the very front of the train. It lets a locomotive, or another train set, hook on and pull it. Inside the train the coaches use a different, semi-permanent coupler.</p>
      <p><b>How it holds.</b> The curved finger is the <b>knuckle</b>. It turns on an upright pin. When two couplers meet, the knuckles swing shut around each other and a <b>lock</b> drops behind each one. "Tight lock" means there is very little play, so there is very little jerk.</p>
      <p class="cps">Tap a part to see it</p>
      <div class="cpc">${PARTS.map(p => `<button data-p="${p[0]}">${p[1]}</button>`).join('')}</div>
      <details open><summary>Coupling</summary><ol>
        <li>Bring the vehicles together slowly, about 2 to 3 km/h, and stop 1 to 2 m apart.</li>
        <li>Check that the two couplers line up. They can find each other if they are within 110 mm sideways and 90 mm up or down.</li>
        <li>Make sure at least one knuckle is open. <b>Two closed knuckles cannot couple.</b></li>
        <li>Move in at 3 to 5 km/h.</li>
        <li>Check the tell-tale: the double rib of the rotary lock lifter should stand upright.</li>
        <li>Lock the uncoupling handle, then pull the vehicles apart gently to prove the joint holds.</li></ol></details>
      <details><summary>Uncoupling</summary><ol>
        <li>Make sure the coupler is not being pulled. It helps to push the vehicles together with the parking brake applied on one.</li>
        <li>Unlock the handle of the operating rod with the special key.</li>
        <li>Lift it and turn it clockwise to horizontal, at least 90 degrees.</li>
        <li>Draw the vehicles apart.</li></ol></details>
      <details><summary>For maintenance staff</summary><ul>
        <li>Centre height above rail: 1,105 mm, inspection range down to 1,030 mm.</li>
        <li>Draft gear: elastomer pads held pre-compressed, taking both pull and push.</li>
        <li>Draft gear bottom wedge bolts: 400 to 500 Nm, secured with locking wire.</li>
        <li>Base and support plate M16 bolts: 180 to 200 Nm.</li>
        <li>Support device: four compression springs under a beam with a wear plate. A broken spring changes the coupler height.</li></ul>
        <p>Always work from the current maintenance manual; this page is for learning.</p></details>
    </div>`;

  const part = id => V.parts.find(p => p.id === id);
  function labels() {
    if (!panel) return;
    panel.querySelector('[data-a=cone]').textContent = V.state.noCone ? 'Fit the nose cone' : 'Remove the nose cone';
    panel.querySelector('[data-a=knuckle]').textContent = open ? 'Close the knuckle' : 'Open the knuckle';
    panel.querySelector('button[data-a=colour]').textContent = manual ? 'Show as steel' : 'Show manual colours';
    panel.querySelector('[data-a=note]').textContent = manual ? 'Colours follow the figures in the maintenance manual, to tell the parts apart. They are not the paint on the train.' : '';
  }
  function setCone(off) {
    V.state.noCone = off;
    const c = part('nose_cone'); if (c) c.hide = off;
    V.applyMaterials(); V.wake(1500); labels();
  }
  /* ── coupling and uncoupling, played as in manual 5.2.4 ──
     The second coupler is a copy of this one turned 180° about a point 150 px behind the tip on the traced plan view, which is where the
     two outlines interlock. d: gap to the coupled position (m). a, b: knuckle angle, this one and the other. la, lb: lock raised 0 to 1. h: handle raised 0 to 1. */
  const OPEN = -.75, XC = 12.0, MATE_IDS = ['cbc_body', 'cbc_knuckle', 'cbc_lock', 'cbc_pins'];
  let mate = null, seqRaf = 0;
  const S = { d: 1.2, a: 0, b: 0, la: 0, lb: 0, h: 0 };
  const mateMats = new Map();
  const mateMat = m => { if (!mateMats.has(m)) { const c = m.clone(); c.color.lerp(new THREE.Color(0x7A3A12).convertSRGBToLinear(), .72); mateMats.set(m, c); } return mateMats.get(m); };
  function copy(o) {                                                    // meshes only: the selection outlines and pick data stay behind
    const n = o.isMesh ? new THREE.Mesh(o.geometry, mateMat(o.userData.m0 || o.material)) : new THREE.Group();
    n.name = o.name; n.position.copy(o.position); n.quaternion.copy(o.quaternion); n.scale.copy(o.scale);
    o.children.forEach(k => { if (!k.userData.hl) n.add(copy(k)); });
    return n;
  }
  function buildMate() {
    dropMate();
    const first = part(MATE_IDS[0]); if (!first) return false;
    mate = new THREE.Group(); mate.rotation.y = Math.PI;
    MATE_IDS.forEach(id => { const g = copy(part(id).g); g.userData.id = id; g.position.set(0, 0, 0); g.visible = true; mate.add(g); });
    first.g.parent.add(mate); return true;
  }
  function dropMate() { if (mate && mate.parent) mate.parent.remove(mate); mate = null; mateMats.forEach(m => m.dispose()); mateMats.clear(); }
  const lockAt = (g, v) => g && g.children.forEach(m => { if (m.userData.y0 === undefined) m.userData.y0 = m.position.y; m.position.y = m.userData.y0 + v * .085; });
  function handleAt(v) {                                                 // operating rod turns about its own axis; the rods it drives rise with it
    const p = part('cbc_lift'); if (!p) return;
    p.g.children.forEach(m => {
      const c = m.userData.handle;
      if (c) { const t = v * Math.PI / 2, co = Math.cos(t), si = Math.sin(t); m.rotation.z = t; m.position.set(c[0] - (co * c[0] - si * c[1]), c[1] - (si * c[0] + co * c[1]), 0); }
      else if (m.userData.slide) m.position.y = v * m.userData.slide;
    });
  }
  function pose() {
    const k = part('cbc_knuckle'), mine = k && k.g.children.find(o => o.name === 'knuckle'); if (mine) mine.rotation.y = S.a;
    const lk = part('cbc_lock'); if (lk) lockAt(lk.g, S.la);
    handleAt(S.h);
    if (mate) {
      mate.position.x = 2 * XC + S.d;
      mate.traverse(o => { if (o.name === 'knuckle') o.rotation.y = S.b; });
      lockAt(mate.children.find(g => g.userData.id === 'cbc_lock'), S.lb);
    }
    V.wake(300);
  }
  /* each step: [seconds, what it says, end values, 'lin' for steady motion] */
  const HI = {"Stop 1 to 2 m apart and check that the two couplers are in line.": "1 से 2 मीटर दूर रुकें और जाँचें कि दोनों कपलर एक सीध में हैं।", "Open the knuckles. At least one must be open: two closed knuckles cannot couple.": "नकल खोलें। कम से कम एक खुली होनी चाहिए: दो बंद नकल कपल नहीं हो सकतीं।", "Move in slowly (shown slowed down). The guard arm of each head is led into the slot of the other.": "धीरे-धीरे पास लाएँ (यहाँ धीमा दिखाया गया है)। हर हेड की गार्ड आर्म दूसरे के खाँचे में जाती है।", "The knuckles strike each other and swing shut, hooking one behind the other.": "नकल आपस में टकराकर बंद हो जाती हैं और एक-दूसरे के पीछे फँस जाती हैं।", "The locks drop behind the knuckles. Coupling is automatic.": "नकल के पीछे लॉक गिर जाते हैं। कपलिंग अपने-आप होती है।", "The draft gear pads take the knock.": "ड्राफ्ट गियर पैड झटका सोख लेते हैं।", "Pull test: draw the vehicles apart gently. The knuckles hold.": "पुल टेस्ट: वाहनों को धीरे से अलग खींचें। नकल पकड़े रहती हैं।", "Coupled. Check the tell-tale and that the handle is down and locked.": "कपल हो गया। टेल-टेल देखें और पक्का करें कि हैंडल नीचे और लॉक है।", "Coupled. The coupler must not be pulling before it is released.": "कपल अवस्था। खोलने से पहले कपलर पर खिंचाव नहीं होना चाहिए।", "Push the vehicles together, with the parking brake applied on one, to take the load off the lock.": "एक वाहन पर पार्किंग ब्रेक लगाकर दोनों को आपस में दबाएँ, ताकि लॉक पर भार न रहे।", "Unlock the handle with the special key, lift it and turn it clockwise to horizontal, at least 90°.": "विशेष चाबी से हैंडल खोलें, उठाएँ और घड़ी की दिशा में क्षैतिज तक, कम से कम 90°, घुमाएँ।", "The lifter raises the lock. This knuckle is now free to turn.": "लिफ्टर लॉक को ऊपर उठाता है। अब यह नकल घूम सकती है।", "Draw the vehicles apart. The free knuckle swings open and lets the other one out.": "वाहनों को अलग करें। खुली नकल घूमकर दूसरी को निकलने देती है।", "Apart. This coupler is left with its knuckle open, ready to couple again.": "अलग हो गए। इस कपलर की नकल खुली है, दोबारा कपलिंग के लिए तैयार।", "Return the handle.": "हैंडल वापस करें।", "Lift the uncoupling handle and turn it to horizontal.": "अनकपलिंग हैंडल उठाकर क्षैतिज तक घुमाएँ।", "The lock is lifted clear of the knuckle.": "लॉक नकल से ऊपर हट जाता है।", "The knuckle swings open on its pin.": "नकल अपने पिन पर घूमकर खुलती है।", "Knuckle open, ready to couple.": "नकल खुली है, कपलिंग के लिए तैयार।", "The knuckle is swung shut.": "नकल को घुमाकर बंद किया जाता है।", "The lock drops behind it: closed and locked.": "उसके पीछे लॉक गिरता है: बंद और लॉक।"};
  const tr = t => document.documentElement.lang === 'hi' && HI[t] || t;
  const COUPLE = { start: { d: 1.2, a: 0, b: 0, la: 0, lb: 0, h: 0 }, steps: [
    [1.6, 'Stop 1 to 2 m apart and check that the two couplers are in line.', {}],
    [1.4, 'Open the knuckles. At least one must be open: two closed knuckles cannot couple.', { a: OPEN, b: OPEN, la: 1, lb: 1 }],
    [3.6, 'Move in slowly (shown slowed down). The guard arm of each head is led into the slot of the other.', { d: .12 }, 'lin'],
    [1.4, 'The knuckles strike each other and swing shut, hooking one behind the other.', { d: 0, a: 0, b: 0 }, 'lin'],
    [.9, 'The locks drop behind the knuckles. Coupling is automatic.', { la: 0, lb: 0 }],
    [.25, 'The draft gear pads take the knock.', { d: -.012 }], [.35, 'The draft gear pads take the knock.', { d: 0 }],
    [1.1, 'Pull test: draw the vehicles apart gently. The knuckles hold.', { d: .014 }],
    [.9, 'Coupled. Check the tell-tale and that the handle is down and locked.', { d: 0 }]] };
  const UNCOUPLE = { start: { d: 0, a: 0, b: 0, la: 0, lb: 0, h: 0 }, steps: [
    [1.5, 'Coupled. The coupler must not be pulling before it is released.', {}],
    [1.1, 'Push the vehicles together, with the parking brake applied on one, to take the load off the lock.', { d: -.012 }],
    [1.8, 'Unlock the handle with the special key, lift it and turn it clockwise to horizontal, at least 90°.', { h: 1 }],
    [1.0, 'The lifter raises the lock. This knuckle is now free to turn.', { la: 1 }],
    [1.4, 'Draw the vehicles apart. The free knuckle swings open and lets the other one out.', { d: .12, a: OPEN }, 'lin'],
    [3.0, 'Apart. This coupler is left with its knuckle open, ready to couple again.', { d: 1.2 }, 'lin'],
    [.9, 'Return the handle.', { h: 0 }]] };
  function stopSeq(reset) {
    cancelAnimationFrame(seqRaf); seqRaf = 0;
    if (mate) dropMate();
    if (reset) { Object.assign(S, { d: 0, a: 0, b: 0, la: 0, lb: 0, h: 0 }); open = false; pose(); if (panel) panel.querySelector('[data-a=step]').textContent = ''; }
  }
  function run(seq) {
    cancelAnimationFrame(seqRaf); Object.assign(S, seq.start || {});
    const say = panel && panel.querySelector('[data-a=step]'), n = seq.steps.length;
    let i = 0, t0 = performance.now(), from = Object.assign({}, S);
    const tick = now => {
      const [sec, text, to, lin] = seq.steps[i], u = Math.min(1, Math.max(0, (now - t0) / (sec * 1000))), e = lin ? u : u * u * (3 - 2 * u);
      for (const k in to) S[k] = from[k] + (to[k] - from[k]) * e;
      if (say && say.textContent !== tr(text)) say.textContent = tr(text);
      pose();
      if (u >= 1) { i++; t0 = now; from = Object.assign({}, S); if (i >= n) { seqRaf = 0; open = S.a < -.1; labels(); return; } }
      seqRaf = requestAnimationFrame(tick);
    };
    pose(); seqRaf = requestAnimationFrame(tick);
  }
  function play(seq) {
    stopSeq(true);
    if (V.state.run) V.setRun(false);
    V.setMode('assembled'); if (!V.state.noCone) setCone(true);
    if (!buildMate()) return;
    const c = V.cam; c.tYaw = .28; c.tPitch = 1.18; c.tDist = 5.2; c.tTgt.set(XC + .1, 1.1, 0);
    run(seq); labels();
  }
  /* the single-coupler button: the handle lifts the lock before the knuckle can open */
  const OPENING = [[.8, 'Lift the uncoupling handle and turn it to horizontal.', { h: 1 }], [.4, 'The lock is lifted clear of the knuckle.', { la: 1 }],
    [.9, 'The knuckle swings open on its pin.', { a: OPEN }], [.8, 'Knuckle open, ready to couple.', { h: 0 }]];
  const CLOSING = [[1.0, 'The knuckle is swung shut.', { a: 0, h: 0 }], [.5, 'The lock drops behind it: closed and locked.', { la: 0 }]];
  function knuckle(want) {
    stopSeq(false); open = want; S.d = 0; run({ steps: want ? OPENING : CLOSING }); labels();
  }
  function frameCoupler() { const c = V.cam; c.tYaw = 1.25; c.tPitch = .92; c.tDist = 4.3; c.tTgt.set(11.75, 1.1, -.12); V.wake(3000); }   // looking down on the head, so the knuckle and its swing can be seen
  function show() {
    if (V.state.run) V.setRun(false);
    if (V.state.type !== 'DTC') V.setCoach('DTC');
    if (!panel) {
      panel = document.createElement('aside'); panel.id = 'cbcPanel'; panel.innerHTML = HTML; stage.appendChild(panel);
      panel.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.a === 'close') hide();
        else if (b.dataset.a === 'cone') setCone(!V.state.noCone);
        else if (b.dataset.a === 'colour') { stopSeq(true); manual = !manual; paint(manual); labels(); }
        else if (b.dataset.a === 'couple') play(COUPLE);
        else if (b.dataset.a === 'uncouple') play(UNCOUPLE);
        else if (b.dataset.a === 'knuckle') { if (!V.state.noCone) setCone(true); knuckle(!open); }
        else if (b.dataset.p) { setCone(b.dataset.p !== 'nose_cone'); V.select(b.dataset.p, true); }
      });
    }
    panel.hidden = false; V.deselect(); setCone(true); paint(manual); frameCoupler();
  }
  function hide() { stopSeq(true); if (panel) panel.hidden = true; setCone(false); paint(false); }

  const btn = document.createElement('button'); btn.className = 'inset'; btn.id = 'openCbc'; btn.innerHTML = '<b>Front coupler</b><span>nose cone off · how it works</span>'; btn.onclick = show;
  const at = $('openBD'); if (at) at.parentNode.insertBefore(btn, at); else stage.appendChild(btn);
  /* picking a coupler part anywhere takes the cone off so that the part can be seen; leaving the DTC resets the view */
  document.addEventListener('coach:select', e => { if (e.detail && /^cbc_/.test(e.detail.id || '') && !V.state.noCone) setCone(true); });
  document.addEventListener('coach:type', () => { stopSeq(true); if (panel) panel.hidden = true; });
})();
