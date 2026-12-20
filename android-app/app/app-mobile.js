/* Android app only: bottom bar (Controls / Info), slide-over panels, auto-open of the info panel when a part is picked. */
(function () {
  function ready(f) { if (document.readyState !== 'loading') f(); else document.addEventListener('DOMContentLoaded', f); }
  ready(function () {
    var stage = document.getElementById('stage'), side = document.getElementById('side'), insets = document.getElementById('insets');
    if (!stage || !side) return;
    var dock = document.getElementById('dock'), app = document.getElementById('app'); if (dock && app) app.appendChild(dock);   // panels sit beside the 3D view in the layout
    var bar = document.createElement('div'); bar.id = 'appbar';
    var bc = document.createElement('button'); bc.className = 'bb'; bc.type = 'button'; bc.textContent = 'Controls';
    var bi = document.createElement('button'); bi.className = 'bb'; bi.type = 'button'; bi.textContent = 'Info';
    bar.appendChild(bc); bar.appendChild(bi); if (insets) bar.appendChild(insets); stage.appendChild(bar);
    var B = document.body;
    function set(name, on) { B.classList.toggle(name, on); bc.classList.toggle('on', B.classList.contains('app-dock')); bi.classList.toggle('on', B.classList.contains('app-info')); }
    bc.onclick = function () { var on = !B.classList.contains('app-dock'); set('app-dock', on); if (on) set('app-info', false); };
    bi.onclick = function () { var on = !B.classList.contains('app-info'); set('app-info', on); if (on) set('app-dock', false); };
    /* Ask AI: small button at the bottom-right of the 3D view (and a mic for voice questions); shown only when the assistant is switched on */
    var fab = document.createElement('div'); fab.id = 'askfab'; fab.hidden = true;
    var fa = document.createElement('button'); fa.type = 'button'; fa.className = 'fa'; fa.setAttribute('aria-label', 'Ask AI about this coach');
    fa.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg><span>Ask AI</span>';
    var fm = document.createElement('button'); fm.type = 'button'; fm.className = 'fm'; fm.setAttribute('aria-label', 'Ask by voice');
    fm.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/></svg>';
    fab.appendChild(fa); fab.appendChild(fm); stage.appendChild(fab);
    function openAsk(voice) { set('app-dock', false); set('app-info', true); if (window.__cv && __cv.tab) __cv.tab('tutor'); if (voice) setTimeout(function () { if (window.__voiceAsk) __voiceAsk(); }, 250); }
    fa.onclick = function () { openAsk(false); }; fm.onclick = function () { openAsk(true); };
    var tries = 0, iv = setInterval(function () { if (document.querySelector('.tabs [data-tab="tutor"]')) { fab.hidden = false; clearInterval(iv); } else if (++tries > 20) clearInterval(iv); }, 500);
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
