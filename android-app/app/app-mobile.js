/* Android app only: bottom bar (Controls / Info), slide-over panels, auto-open of the info panel when a part is picked. */
(function () {
  function ready(f) { if (document.readyState !== 'loading') f(); else document.addEventListener('DOMContentLoaded', f); }
  ready(function () {
    var stage = document.getElementById('stage'), side = document.getElementById('side'), insets = document.getElementById('insets');
    if (!stage || !side) return;
    var dock = document.getElementById('dock'), app = document.getElementById('app'); if (dock && app) app.appendChild(dock);   // panels sit beside the 3D view in the layout
    var bar = document.createElement('div'); bar.id = 'appbar';
    function mk(label, svg) { var x = document.createElement('button'); x.className = 'bb'; x.type = 'button'; x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + svg + '</svg><span>' + label + '</span>'; return x; }
    var bc = mk('Controls', '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>');
    var bi = mk('Info', '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>');
    var bl = mk('Labs', '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/>');
    var bq = mk('Ask AI', '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>'); bq.hidden = true;
    bar.appendChild(bc); bar.appendChild(bi); bar.appendChild(bl); bar.appendChild(bq); stage.appendChild(bar);
    var menu = document.createElement('div'); menu.id = 'labmenu'; if (insets) menu.appendChild(insets); stage.appendChild(menu);
    bl.onclick = function () { var on = !menu.classList.contains('open'); menu.classList.toggle('open', on); bl.classList.toggle('on', on); };
    menu.addEventListener('click', function () { menu.classList.remove('open'); bl.classList.remove('on'); });
    if (!insets) bl.hidden = true;
    /* camera tools: move mode (one finger slides the view) and reset */
    var tools = document.createElement('div'); tools.id = 'camtools';
    var tm = document.createElement('button'); tm.type = 'button'; tm.setAttribute('aria-label', 'Move the view with one finger'); tm.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg>';
    var tr = document.createElement('button'); tr.type = 'button'; tr.setAttribute('aria-label', 'Reset the view'); tr.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5"/></svg>';
    tm.onclick = function () { var c = window.__coach && __coach.cam; if (!c) return; c.panMode = !c.panMode; tm.classList.toggle('on', c.panMode); toast(c.panMode ? 'One finger now moves the view' : 'One finger rotates the view'); };
    tr.onclick = function () { if (window.__coach) { __coach.preset(__coach.state.preset || 'assembled'); } };
    tools.appendChild(tm); tools.appendChild(tr); stage.appendChild(tools);
    var tt = null; function toast(m) { var t = document.getElementById('apptoast'); if (!t) { t = document.createElement('div'); t.id = 'apptoast'; stage.appendChild(t); } t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('on'); }, 3200); }
    try { if (!localStorage.getItem('app_hint')) { localStorage.setItem('app_hint', '1'); setTimeout(function () { toast('Drag to rotate \u00b7 pinch to zoom \u00b7 two fingers to move'); }, 1500); } } catch (e) {}
    var B = document.body;
    function set(name, on) { menu.classList.remove('open'); bl.classList.remove('on'); B.classList.toggle(name, on); bc.classList.toggle('on', B.classList.contains('app-dock')); bi.classList.toggle('on', B.classList.contains('app-info')); }
    bc.onclick = function () { var on = !B.classList.contains('app-dock'); set('app-dock', on); if (on) set('app-info', false); };
    bi.onclick = function () { var on = !B.classList.contains('app-info'); set('app-info', on); if (on) set('app-dock', false); };
    /* Ask AI: fourth bar item, shown only when the assistant is switched on */
    function openAsk() { set('app-dock', false); set('app-info', true); if (window.__cv && __cv.tab) __cv.tab('tutor'); }
    bq.onclick = openAsk;
    var tries = 0, iv = setInterval(function () { if (document.querySelector('.tabs [data-tab="tutor"]')) { bq.hidden = false; clearInterval(iv); } else if (++tries > 20) clearInterval(iv); }, 500);
    var gl = document.getElementById('gl');
    if (gl) gl.addEventListener('pointerdown', function () { if (B.classList.contains('app-dock')) set('app-dock', false); });
    var sub = document.getElementById('brandSub'), SUB = 'Danapur Division \u00b7 East Central Railways';
    if (sub) { var fixSub = function () { if (sub.textContent !== SUB) sub.textContent = SUB; }; fixSub(); new MutationObserver(fixSub).observe(sub, { childList: true, characterData: true, subtree: true }); }
    var touched = false; document.addEventListener('pointerdown', function () { touched = true; }, true);
    var last = null, t = null;
    new MutationObserver(function () {
      clearTimeout(t); t = setTimeout(function () {
        var s = window.__coach && window.__coach.state ? window.__coach.state.sel : null;
        if (touched && s && s !== last && window.innerWidth <= 1000) { set('app-info', true); set('app-dock', false); }
        last = s;
      }, 60);
    }).observe(side, { childList: true, subtree: true });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { set('app-info', false); set('app-dock', false); } });
  });
})();
