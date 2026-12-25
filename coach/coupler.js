/* Front coupler study view (DTC): takes the nose cone off, makes the cab shell see-through, opens and closes the knuckle,
   and explains the tight-lock coupler. Facts are from the Vande Bharat maintenance manual, section 5.2. */
(function () {
  const V = window.__coach; if (!V) return;
  const $ = id => document.getElementById(id), stage = $('stage'); if (!stage) return;
  let panel = null, open = false, turn = 0, anim = 0, manual = true;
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
  function knuckle(want) {
    open = want; cancelAnimationFrame(anim);
    const p = part('cbc_knuckle'), k = p && p.g.children.find(o => o.name === 'knuckle'); if (!k) return;
    const to = open ? -.75 : 0;
    const lock = part('cbc_lock'), base = k.parent; if (!base) return;
    const step = () => { turn += (to - turn) * .16; if (Math.abs(to - turn) < .004) turn = to; k.rotation.y = turn; if (lock) lock.g.children.forEach(m => { if (m.userData.y0 === undefined) m.userData.y0 = m.position.y; m.position.y = m.userData.y0 + turn / -.75 * .085; });   /* the lock is up while the knuckle is open */ V.wake(300); if (turn !== to) anim = requestAnimationFrame(step); };
    step(); labels();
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
        else if (b.dataset.a === 'colour') { manual = !manual; paint(manual); labels(); }
        else if (b.dataset.a === 'knuckle') { if (!V.state.noCone) setCone(true); knuckle(!open); }
        else if (b.dataset.p) { setCone(b.dataset.p !== 'nose_cone'); V.select(b.dataset.p, true); }
      });
    }
    panel.hidden = false; V.deselect(); setCone(true); paint(manual); frameCoupler();
  }
  function hide() { if (panel) panel.hidden = true; knuckle(false); setCone(false); paint(false); }

  const btn = document.createElement('button'); btn.className = 'inset'; btn.id = 'openCbc'; btn.innerHTML = '<b>Front coupler</b><span>nose cone off · how it works</span>'; btn.onclick = show;
  const at = $('openBD'); if (at) at.parentNode.insertBefore(btn, at); else stage.appendChild(btn);
  /* picking a coupler part anywhere takes the cone off so that the part can be seen; leaving the DTC resets the view */
  document.addEventListener('coach:select', e => { if (e.detail && /^cbc_/.test(e.detail.id || '') && !V.state.noCone) setCone(true); });
  document.addEventListener('coach:type', () => { cancelAnimationFrame(anim); turn = 0; open = false; if (panel) panel.hidden = true; });
})();
