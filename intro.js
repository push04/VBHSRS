/* Welcome screen: plays once when someone first enters the site in a browser tab.
   Not shown on refresh, back/forward, later page changes in the same tab, phones/tablets in portrait, touch devices, or inside the Android app.
   Add  ?nointro  to a link to skip it. Press Esc / Enter / Space or click "Skip" to close it early. */
(function () {
  'use strict';
  var d = document, de = d.documentElement, KEY = 'rvd_intro_seen';
  try {
    if (window.VBHSRS_APP || /(^|[?&])nointro(&|$)/.test(location.search)) return;
    var nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
    if (nav.type === 'reload' || nav.type === 'back_forward') return;
    if (sessionStorage.getItem(KEY)) return;
    if (window.matchMedia && (matchMedia('(max-width: 900px)').matches || matchMedia('(pointer: coarse)').matches)) return;
    sessionStorage.setItem(KEY, '1');
  } catch (e) { return; }

  var src = (d.currentScript && d.currentScript.src) || '', logo = src ? new URL('images/indian-railways-logo.png', src).href : 'images/indian-railways-logo.png';
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SHOW = still ? 1600 : 4000, OUT = 600;

  var css = '' +
    '#rvdIntro{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;background:#fff;' +
    'font-family:Inter,"Noto Sans","Noto Sans Devanagari",system-ui,sans-serif;color:#0A1628;opacity:1;transition:opacity ' + OUT + 'ms ease}' +
    '#rvdIntro.out{opacity:0}' +
    '#rvdIntro:not(.go) *{animation-play-state:paused!important}' +
    '#rvdIntro .top{position:absolute;left:0;right:0;top:0;height:4px;background:#003FA5}' +
    '#rvdIntro .pg{position:absolute;left:0;right:0;top:4px;height:2px;background:#6FA3E6;transform-origin:left;transform:scaleX(0);animation:rvdBar ' + (SHOW - 250) + 'ms linear forwards}' +
    '#rvdIntro img{height:128px;width:auto;opacity:0;transform:scale(.95);animation:rvdLogo 1s cubic-bezier(.2,.7,.2,1) .15s forwards}' +
    '#rvdIntro .rl{display:flex;margin:26px 0 24px;height:3px;width:0;animation:rvdRule .8s cubic-bezier(.4,0,.2,1) .95s forwards}' +
    '#rvdIntro .rl i{flex:1;background:#003FA5}#rvdIntro .rl i+i{flex:0 0 22%;background:#E8920A}' +
    '#rvdIntro .hi{font-size:clamp(17px,1.7vw,22px);font-weight:600;color:#003FA5;opacity:0;transform:translateY(8px);animation:rvdUp .7s ease-out 1.25s forwards}' +
    '#rvdIntro h1{margin:8px 0 0;font-size:clamp(28px,3.2vw,44px);font-weight:600;letter-spacing:-.015em;line-height:1.15;text-align:center;padding:0 24px;opacity:0;transform:translateY(8px);animation:rvdUp .7s ease-out 1.5s forwards}' +
    '#rvdIntro .s{margin-top:14px;font-size:clamp(14px,1.2vw,16px);font-weight:500;color:#3A5270;text-align:center;line-height:1.6;opacity:0;transform:translateY(8px);animation:rvdUp .7s ease-out 1.85s forwards}' +
    '#rvdIntro .s b{font-weight:500;color:#6B7F99;margin:0 8px}' +
    '#rvdIntro .s span{display:block;font-size:.92em;color:#6B7F99}' +
    '#rvdIntro svg.tk{position:absolute;left:50%;bottom:0;width:min(980px,96vw);height:21vh;transform:translateX(-50%);pointer-events:none;' +
    '-webkit-mask-image:linear-gradient(to top,#000 35%,transparent 100%);mask-image:linear-gradient(to top,#000 35%,transparent 100%)}' +
    '#rvdIntro .tk .rail{fill:none;stroke:#B8C7DD;stroke-width:2;stroke-dasharray:300;stroke-dashoffset:300;animation:rvdRail 1.6s cubic-bezier(.3,0,.2,1) .8s forwards}' +
    '#rvdIntro .tk .sl{stroke:#D5DEEC;opacity:0;animation:rvdFade .5s ease-out forwards}' +
    '#rvdIntro button{position:absolute;right:28px;bottom:24px;border:0;background:none;color:#6B7F99;font:500 13px/1 Inter,system-ui,sans-serif;padding:8px 4px;cursor:pointer;opacity:0;animation:rvdFade .5s ease 1s forwards}' +
    '#rvdIntro button:hover{color:#003FA5;text-decoration:underline}#rvdIntro button:focus-visible{outline:2px solid #0055CC;outline-offset:2px}' +
    '@keyframes rvdLogo{to{opacity:1;transform:none}}@keyframes rvdRule{to{width:132px}}@keyframes rvdUp{to{opacity:1;transform:none}}' +
    '@keyframes rvdFade{to{opacity:1}}@keyframes rvdBar{to{transform:scaleX(1)}}@keyframes rvdRail{to{stroke-dashoffset:0}}' +
    (still ? '#rvdIntro *{animation-duration:.01s!important;animation-delay:0s!important}' : '');

  /* two rails running away from the viewer, sleepers appear from far to near */
  var tk = '<svg class="tk" viewBox="0 0 800 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path class="rail" pathLength="300" d="M398 0 L120 220"/><path class="rail" pathLength="300" d="M402 0 L680 220"/>';
  for (var k = 1; k <= 12; k++) {
    var t = Math.pow(k / 12, 1.55), y = (t * 220).toFixed(1), hw = (4 + 280 * t * 0.99).toFixed(1), x1 = (400 - hw).toFixed(1), x2 = (400 + +hw).toFixed(1);
    tk += '<line class="sl" x1="' + x1 + '" y1="' + y + '" x2="' + x2 + '" y2="' + y + '" stroke-width="' + (1 + t * 3.2).toFixed(1) + '" style="animation-delay:' + (1.0 + k * 0.09).toFixed(2) + 's"/>';
  }
  tk += '</svg>';

  var st = d.createElement('style'); st.id = 'rvdIntroCss'; st.textContent = css;
  var el = d.createElement('div'); el.id = 'rvdIntro'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Welcome to Rajendra Nagar Coaching Depot, Danapur Division, East Central Railway');
  el.innerHTML = '<div class="top"></div><div class="pg"></div>' + tk +
    '<img alt="Indian Railways" src="' + logo + '"><div class="rl"><i></i><i></i></div>' +
    '<div class="hi" lang="hi">राजेन्द्र नगर कोचिंग डिपो में आपका स्वागत है</div>' +
    '<h1>Welcome to Rajendra Nagar Coaching Depot</h1>' +
    '<div class="s">Danapur Division<b>|</b>East Central Railway<span lang="hi">दानापुर मंडल<b>|</b>पूर्व मध्य रेलवे</span></div>' +
    '<button type="button">Skip</button>';

  var prevOv = '', closed = false;
  function close() {
    if (closed) return; closed = true; d.removeEventListener('keydown', key, true);
    el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); if (st.parentNode) st.parentNode.removeChild(st); de.style.overflow = prevOv; }, OUT + 80);
  }
  function key(e) { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); close(); } }
  prevOv = de.style.overflow; de.style.overflow = 'hidden';
  de.appendChild(st); de.appendChild(el);
  el.querySelector('button').onclick = close; el.addEventListener('click', close); d.addEventListener('keydown', key, true);
  /* start the clock after the first paint, so a busy page load cannot cut the animation short */
  requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('go'); setTimeout(close, SHOW); }); });
  setTimeout(function () { if (!el.classList.contains('go')) { el.classList.add('go'); setTimeout(close, SHOW); } }, 1500);
})();
