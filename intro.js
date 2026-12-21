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
  var SHOW = still ? 1600 : 4300, OUT = 650;

  var css = '' +
    '#rvdIntro{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;flex-direction:column;overflow:hidden;' +
    'background:#F0F4F8;font-family:Inter,"Noto Sans",system-ui,sans-serif;color:#0A1628;clip-path:inset(0 0 0 0);transition:clip-path ' + OUT + 'ms cubic-bezier(.76,0,.24,1)}' +
    '#rvdIntro.out{clip-path:inset(0 0 100% 0)}' +
    '#rvdIntro:before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(0,63,165,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(0,63,165,.06) 1px,transparent 1px);background-size:48px 48px;' +
    '-webkit-mask-image:radial-gradient(ellipse at 50% 45%,#000 20%,transparent 75%);mask-image:radial-gradient(ellipse at 50% 45%,#000 20%,transparent 75%)}' +
    '#rvdIntro .mk{position:relative;width:168px;height:168px;margin-bottom:26px}' +
    '#rvdIntro .mk svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}' +
    '#rvdIntro .mk circle{fill:none;stroke:#003FA5;stroke-width:2;stroke-linecap:round;stroke-dasharray:452;stroke-dashoffset:452;animation:rvdRing 1.25s cubic-bezier(.6,0,.2,1) .1s forwards}' +
    '#rvdIntro .mk circle.b{fill:#fff;stroke:#C8D4E8;stroke-width:1;stroke-dashoffset:0;animation:none}' +
    '#rvdIntro:not(.go) *{animation-play-state:paused!important}' +
    '#rvdIntro .mk img{position:absolute;left:50%;top:50%;height:96px;width:auto;transform:translate(-50%,-50%) scale(.82);opacity:0;animation:rvdLogo .8s cubic-bezier(.2,.8,.2,1) .35s forwards}' +
    '#rvdIntro .w{font-size:12px;font-weight:600;letter-spacing:.32em;text-transform:uppercase;color:#B45309;opacity:0;transform:translateY(10px);animation:rvdUp .6s ease 1.1s forwards}' +
    '#rvdIntro h1{margin:10px 0 0;font-size:clamp(26px,3.4vw,42px);font-weight:700;letter-spacing:-.01em;line-height:1.15;text-align:center;padding:0 24px;clip-path:inset(0 100% 0 0);animation:rvdWipe .95s cubic-bezier(.65,0,.2,1) 1.3s forwards}' +
    '#rvdIntro .s{margin-top:12px;font-size:13px;font-weight:500;letter-spacing:.16em;text-transform:uppercase;color:#3A5270;opacity:0;transform:translateY(10px);animation:rvdUp .6s ease 2.05s forwards}' +
    '#rvdIntro .s i{display:inline-block;width:4px;height:4px;border-radius:50%;background:#E8920A;margin:0 10px;vertical-align:middle}' +
    '#rvdIntro .trk{position:absolute;left:0;right:0;bottom:15%;height:46px}' +
    '#rvdIntro .trk:before{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:#A8BEDC;transform-origin:left;transform:scaleX(0);animation:rvdTrack .9s ease .7s forwards}' +
    '#rvdIntro .trk:after{content:"";position:absolute;left:0;right:0;bottom:-7px;height:6px;opacity:0;background:repeating-linear-gradient(90deg,#C8D4E8 0 3px,transparent 3px 22px);animation:rvdFade .6s ease 1.2s forwards}' +
    '#rvdIntro .tr{position:absolute;bottom:3px;left:0;width:430px;height:42px;transform:translateX(-460px);animation:rvdRun 2.6s cubic-bezier(.45,.05,.3,1) 1.0s forwards}' +
    '#rvdIntro .bar{position:absolute;left:0;bottom:0;height:3px;width:100%;background:#003FA5;transform-origin:left;transform:scaleX(0);animation:rvdBar ' + (SHOW - 200) + 'ms linear forwards}' +
    '#rvdIntro button{position:absolute;right:24px;bottom:22px;border:1px solid #C8D4E8;background:#fff;color:#3A5270;font:600 12px/1 Inter,system-ui,sans-serif;letter-spacing:.06em;padding:9px 14px;border-radius:3px;cursor:pointer;opacity:0;animation:rvdFade .5s ease .8s forwards}' +
    '#rvdIntro button:hover{border-color:#003FA5;color:#003FA5}#rvdIntro button:focus-visible{outline:2px solid #0055CC;outline-offset:2px}' +
    '@keyframes rvdRing{to{stroke-dashoffset:0}}@keyframes rvdLogo{to{opacity:1;transform:translate(-50%,-50%) scale(1)}}' +
    '@keyframes rvdUp{to{opacity:1;transform:none}}@keyframes rvdWipe{to{clip-path:inset(0 0 0 0)}}@keyframes rvdFade{to{opacity:1}}' +
    '@keyframes rvdTrack{to{transform:scaleX(1)}}@keyframes rvdBar{to{transform:scaleX(1)}}' +
    '@keyframes rvdRun{to{transform:translateX(calc(100vw + 40px))}}' +
    (still ? '#rvdIntro *{animation-duration:.01s!important;animation-delay:0s!important}#rvdIntro .tr,#rvdIntro .trk{display:none}' : '');

  /* one coach in side view: white body, blue band, dark windows, saffron nose */
  function car(x, nose) {
    var s = '<g transform="translate(' + x + ' 0)"><rect x="1" y="6" width="126" height="26" rx="4" fill="#fff" stroke="#003FA5" stroke-width="1.5"/>' +
      '<rect x="2" y="21" width="124" height="4" fill="#003FA5"/>';
    for (var i = 0; i < 6; i++) s += '<rect x="' + (12 + i * 18) + '" y="11" width="11" height="7" rx="1.5" fill="#1B2B4A"/>';
    s += '<rect x="2" y="30" width="124" height="2" fill="#E8920A"/></g>';
    return s;
  }
  var train = '<svg viewBox="0 0 430 42" width="430" height="42" aria-hidden="true">' +
    '<path d="M388 38 L388 8 Q388 6 391 6 L396 6 Q420 10 428 28 L428 32 Q428 34 425 34 L391 34 Q388 34 388 32Z" fill="#E8920A" stroke="#003FA5" stroke-width="1.5" transform="translate(-2 0)"/>' +
    '<path d="M398 11 Q414 14 420 25 L398 25Z" fill="#1B2B4A"/>' +
    car(0) + car(131) + car(262) +
    '<circle cx="30" cy="36" r="4" fill="#3A5270"/><circle cx="100" cy="36" r="4" fill="#3A5270"/><circle cx="161" cy="36" r="4" fill="#3A5270"/><circle cx="231" cy="36" r="4" fill="#3A5270"/><circle cx="292" cy="36" r="4" fill="#3A5270"/><circle cx="362" cy="36" r="4" fill="#3A5270"/></svg>';

  var st = d.createElement('style'); st.id = 'rvdIntroCss'; st.textContent = css;
  var el = d.createElement('div'); el.id = 'rvdIntro'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Welcome to Rajendra Nagar Coaching Depot, Danapur Division, East Central Railway');
  el.innerHTML = '<div class="mk"><svg viewBox="0 0 160 160" aria-hidden="true"><circle class="b" cx="80" cy="80" r="72"/><circle cx="80" cy="80" r="72"/></svg><img alt="Indian Railways" src="' + logo + '"></div>' +
    '<div class="w">Welcome to</div><h1>Rajendra Nagar Coaching Depot</h1>' +
    '<div class="s">Danapur Division<i></i>East Central Railway</div>' +
    '<div class="trk"><div class="tr">' + train + '</div></div><div class="bar"></div><button type="button">Skip &rsaquo;</button>';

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
