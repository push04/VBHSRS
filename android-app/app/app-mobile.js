/* Android app only: bottom bar (Controls / Info), slide-over panels, auto-open of the info panel when a part is picked. */
(function () {
  function ready(f) { if (document.readyState !== 'loading') f(); else document.addEventListener('DOMContentLoaded', f); }
  ready(function () {
    var stage = document.getElementById('stage'), side = document.getElementById('side'), insets = document.getElementById('insets');
    if (!stage || !side) return;
    var bar = document.createElement('div'); bar.id = 'appbar';
    var bc = document.createElement('button'); bc.className = 'bb'; bc.type = 'button'; bc.textContent = 'Controls';
    var bi = document.createElement('button'); bi.className = 'bb'; bi.type = 'button'; bi.textContent = 'Info';
    bar.appendChild(bc); bar.appendChild(bi); if (insets) bar.appendChild(insets); stage.appendChild(bar);
    var x = document.createElement('button'); x.className = 'sheetx'; x.type = 'button'; x.textContent = 'Close'; side.appendChild(x);
    var B = document.body;
    function set(name, on) { B.classList.toggle(name, on); bc.classList.toggle('on', B.classList.contains('app-dock')); bi.classList.toggle('on', B.classList.contains('app-info')); }
    bc.onclick = function () { var on = !B.classList.contains('app-dock'); set('app-dock', on); if (on) set('app-info', false); };
    bi.onclick = function () { var on = !B.classList.contains('app-info'); set('app-info', on); if (on) set('app-dock', false); };
    x.onclick = function () { set('app-info', false); };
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
