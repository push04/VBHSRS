/* Component figures for the neutral-section viewer.
   Every figure is drawn in a 120 x 64 box with stroke="currentColor" so the viewer can tint it by state.
   Figures are schematic illustrations of the kind of device, not scale drawings of the Train-18 hardware [GENERAL]. */
(function (root) {
  'use strict';
  const W = 120, H = 64;
  const ln = (a, b, c, d, x) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}"${x ? ' ' + x : ''}/>`;
  const rc = (x, y, w, h, x2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${x2 ? ' ' + x2 : ''}/>`;
  const pa = (d, x) => `<path d="${d}"${x ? ' ' + x : ''}/>`;
  const ci = (x, y, r, x2) => `<circle cx="${x}" cy="${y}" r="${r}"${x2 ? ' ' + x2 : ''}/>`;
  const tx = (x, y, s, a, sz) => `<text x="${x}" y="${y}" class="ft" text-anchor="${a || 'middle'}"${sz ? ` font-size="${sz}"` : ''}>${s}</text>`;
  const FILL = 'fill="var(--ns-card)"';
  const SOLID = 'fill="currentColor"';
  /* IGBT switch symbol, vertical, centred at x, spanning y..y+h; diode alongside */
  const igbt = (x, y, h) => {
    const m = y + h / 2;
    return ln(x, y, x, m - 5) + ln(x - 5, m - 5, x + 5, m - 5) + ln(x - 5, m + 5, x + 5, m + 5) + ln(x, m + 5, x, y + h) +
      pa(`M${x + 9} ${y + 3}V${y + h - 3}`) + pa(`M${x + 9} ${m - 3}l-3 5h6z`, SOLID) + ln(x, y + 2, x + 9, y + 2) + ln(x, y + h - 2, x + 9, y + h - 2);
  };
  const coil = (x, y, n, vertical, r) => {
    let d = ''; r = r || 3;
    for (let i = 0; i < n; i++) d += vertical ? `M${x} ${y + i * r * 2}a${r} ${r} 0 0 1 0 ${r * 2}` : `M${x + i * r * 2} ${y}a${r} ${r} 0 0 1 ${r * 2} 0`;
    return pa(d);
  };

  const FIG = {
    ohe: () => ln(0, 12, 120, 12, 'stroke-width="2"') + pa('M0 4Q30 14 60 4T120 4', 'fill="none"') + [15, 45, 75, 105].map(x => ln(x, 6 + (x % 60 === 45 ? 2 : 0), x, 12)).join('') +
      rc(104, 14, 3, 46, FILL) + ln(84, 18, 108, 18) + ln(84, 18, 84, 26) + ci(84, 29, 3, FILL) + ln(0, 60, 120, 60) + tx(30, 40, '25 kV'),
    neutral: () => ln(0, 12, 38, 12, 'stroke-width="2"') + ln(82, 12, 120, 12, 'stroke-width="2"') + ln(38, 12, 82, 12, 'stroke-width="2" stroke-dasharray="4 3"') +
      rc(34, 8, 4, 8, FILL) + rc(82, 8, 4, 8, FILL) + rc(40, 24, 40, 20, 'fill="url(#nsHatch)" stroke-dasharray="2 2"') + ln(38, 20, 38, 48) + ln(82, 20, 82, 48) +
      tx(18, 32, 'φ A') + tx(102, 32, 'φ B') + tx(60, 58, 'dead section', 'middle', 8) + ln(0, 62, 120, 62),
    panto: (st) => rc(0, 56, 120, 6, FILL) + rc(40, 50, 6, 6, FILL) + rc(70, 50, 6, 6, FILL) + ln(42, 50, 42, 46) + ln(73, 50, 73, 46) + ln(40, 46, 78, 46, 'stroke-width="2"') +
      ln(46, 46, 66, 22, 'stroke-width="2.5"') + ln(66, 22, 44, 8, 'stroke-width="2.5"') + ln(60, 28, 74, 46) + ci(66, 22, 2.5, FILL) +
      ln(26, 6, 66, 6, 'stroke-width="3"') + ln(0, st === 'off' ? 3 : 4, 120, st === 'off' ? 3 : 4, 'stroke-width="1.5"') + tx(100, 30, 'TC roof', 'middle', 8),
    vcb: (st) => {
      const open = st === 'off', gy = open ? 27 : 31;
      /* input wire (left) -> fixed contact at top of the vacuum bottle; moving stem -> output wire (right); earthing switch in parallel to earth */
      return ln(0, 10, 60, 10) + ln(60, 10, 60, 14) + rc(46, 14, 28, 36, FILL + ' rx="5"') + ln(60, 14, 60, gy - 2, 'stroke-width="3"') + rc(53, gy - 3, 14, 3, SOLID) +
        rc(53, gy + (open ? 4 : 0), 14, 3, SOLID) + ln(60, gy + 4 + (open ? 3 : 0), 60, 41, 'stroke-width="3"') + pa('M54 41l12 2l-12 2l12 2', 'fill="none" stroke-width="1"') + ln(60, 47, 60, 54) + ln(60, 54, 120, 54) +
        ci(60, 10, 2, SOLID) + ci(60, 54, 2, SOLID) + ln(14, 10, 14, 24) + ln(14, 24, open ? 9 : 14, 38, 'stroke-width="1.6"') + ln(14, 40, 14, 44) + ln(7, 44, 21, 44) + ln(9, 48, 19, 48) + ln(11, 52, 17, 52) + tx(30, 32, 'ES', 'middle', 8) +
        tx(96, 30, open ? 'OPEN' : 'CLOSED', 'middle', 9) + tx(96, 42, 'VCB', 'middle', 8);
    },
    xfmr: () => rc(34, 6, 52, 52, FILL) + rc(46, 16, 28, 32, 'fill="var(--ns-bg)"') + ln(60, 6, 60, 58, 'stroke-width="0"') +
      coil(34, 12, 8, true, 2.8) + coil(86, 10, 4, true, 2.4) + coil(86, 30, 2, true, 2.4) + pa('M34 20h-14M34 40h-14', 'fill="none"') + ln(20, 20, 20, 40, 'stroke-width="0"') +
      pa('M20 20v20', 'fill="none"') + tx(12, 34, '1', 'middle', 8) + ln(90, 15, 108, 15) + ln(90, 25, 108, 25) + ln(90, 34, 108, 34) + ln(90, 42, 108, 42) + ln(90, 50, 108, 50, 'stroke-dasharray="3 2"') + ln(90, 56, 108, 56, 'stroke-dasharray="3 2"') +
      tx(113, 20, '4', 'middle', 8) + tx(113, 53, '2', 'middle', 8),
    lineconv: () => ln(0, 32, 30, 32) + ln(120, 32, 90, 32) + tx(8, 28, '1~', 'start', 8) + ln(30, 32, 30, 32) + ln(30, 6, 90, 6) + ln(30, 58, 90, 58) +
      ln(40, 32, 30, 32) + ln(40, 6, 40, 58) + ln(80, 6, 80, 58, 'stroke-width="0"') + igbt(48, 8, 22) + igbt(48, 36, 22) + igbt(80, 8, 22) + igbt(80, 36, 22) + ln(48, 32, 80, 32, 'stroke-width="0"') +
      ln(30, 32, 48, 32) + ln(80, 32, 90, 32) + ci(48, 32, 2, SOLID) + ci(80, 32, 2, SOLID) + tx(116, 10, '+', 'middle', 9) + tx(116, 62, '−', 'middle', 9),
    dclink: () => ln(0, 12, 120, 12) + ln(0, 54, 120, 54) + [34, 60, 86].map(x => ln(x, 12, x, 28) + ln(x - 9, 28, x + 9, 28, 'stroke-width="2.5"') + ln(x - 9, 38, x + 9, 38, 'stroke-width="2.5"') + ln(x, 38, x, 54) + ci(x, 12, 2, SOLID) + ci(x, 54, 2, SOLID)).join('') + tx(60, 8, '1800 V', 'middle', 8),
    inverter: () => ln(0, 6, 90, 6) + ln(0, 58, 90, 58) + [20, 48, 76].map((x, i) => ln(x, 6, x, 10) + igbt(x, 10, 20) + igbt(x, 34, 20) + ln(x, 54, x, 58) + ci(x, 32, 2, SOLID) + ln(x, 32, 100, 32 + (i - 1) * 8, 'stroke-width="0"')).join('') +
      ln(76, 32, 96, 32) + ln(48, 32, 48, 32) + tx(99, 30, 'U V W', 'start', 7) + tx(106, 12, 'VVVF', 'middle', 8),
    motor: () => ci(60, 32, 26, FILL) + ci(60, 32, 15) + Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return ln((60 + Math.cos(a) * 15).toFixed(1), (32 + Math.sin(a) * 15).toFixed(1), (60 + Math.cos(a) * 21).toFixed(1), (32 + Math.sin(a) * 21).toFixed(1)); }).join('') +
      ln(86, 32, 112, 32, 'stroke-width="3"') + ln(0, 24, 34, 24) + ln(0, 32, 34, 32) + ln(0, 40, 34, 40) + tx(60, 36, '3~ M', 'middle', 8) + rc(30, 54, 60, 5, FILL),
    chopper: () => ln(0, 6, 120, 6) + ln(0, 58, 120, 58) + ln(30, 6, 30, 14) + igbt(30, 14, 28) + ln(30, 42, 30, 58) + ln(70, 6, 70, 14) + pa('M70 14l-4 4l8 4l-8 4l8 4l-8 4l4 4v6', 'fill="none"') + ln(70, 50, 70, 58) + ln(30, 14, 70, 14, 'stroke-width="0"') +
      ln(30, 14, 30, 14) + ln(30, 14, 52, 14, 'stroke-width="0"') + ci(30, 6, 2, SOLID) + ci(70, 6, 2, SOLID) + ci(30, 58, 2, SOLID) + ci(70, 58, 2, SOLID) + pa('M92 14v10M86 24h12l-6 9z', 'fill="none"') + ln(92, 33, 92, 40) + ln(86, 33, 98, 33) + ln(92, 40, 92, 58, 'stroke-width="0"') + tx(4, 18, 'DC+', 'start', 7) + tx(4, 54, 'DC−', 'start', 7),
    resistor: () => rc(14, 8, 92, 40, FILL) + pa('M20 16h10l4 8l8 -8l8 8l8 -8l8 8l8 -8l8 8l8 -8h6', 'fill="none"') + pa('M20 28h10l4 8l8 -8l8 8l8 -8l8 8l8 -8l8 8l8 -8h6', 'fill="none"') + pa('M20 40h80', 'fill="none"') +
      ln(0, 28, 14, 28) + ln(106, 28, 120, 28) + [24, 44, 64, 84].map(x => ln(x, 48, x, 54) + ln(x - 3, 54, x + 3, 54)).join('') + tx(60, 62, 'grid + cooling air', 'middle', 7),
    acu: () => rc(6, 4, 108, 56, FILL) + rc(12, 10, 30, 18, 'fill="var(--ns-bg)"') + rc(48, 10, 30, 18, 'fill="var(--ns-bg)"') + rc(84, 10, 24, 18, 'fill="var(--ns-bg)"') + tx(27, 22, 'AC1', 'middle', 8) + tx(63, 22, 'AC2', 'middle', 8) + tx(96, 22, 'DC', 'middle', 8) +
      ln(27, 28, 27, 36) + ln(63, 28, 63, 36) + ln(96, 28, 96, 36) + ln(12, 36, 108, 36) + ln(12, 46, 108, 46, 'stroke-dasharray="3 2"') + tx(40, 56, '415 V 3~', 'middle', 7) + tx(92, 56, '110 V DC', 'middle', 7) + ln(0, 20, 6, 20),
    bus415: () => ln(4, 18, 116, 18, 'stroke-width="2"') + ln(4, 32, 116, 32, 'stroke-width="2"') + ln(4, 46, 116, 46, 'stroke-width="2"') + tx(60, 10, '415 V 3-phase', 'middle', 8) + tx(60, 60, '50 Hz', 'middle', 8),
    bus110: () => ln(4, 22, 116, 22, 'stroke-width="3"') + ln(4, 42, 116, 42, 'stroke-width="3" stroke-dasharray="6 3"') + tx(10, 16, '+', 'middle', 9) + tx(10, 56, '−', 'middle', 9) + tx(70, 12, '110 V DC', 'middle', 8) + tx(70, 60, 'BN bus', 'middle', 8),
    battery: () => rc(8, 12, 100, 40, FILL) + [20, 40, 60, 80].map((x, i) => ln(x, 20, x, 44, 'stroke-width="3"') + ln(x + 8, 26, x + 8, 38, 'stroke-width="2"')).join('') + rc(24, 6, 8, 6, SOLID) + rc(84, 6, 8, 6, SOLID) + tx(28, 62, '+', 'middle', 8) + tx(88, 62, '−', 'middle', 8) + tx(58, 62, 'cells', 'middle', 7),
    charger: () => rc(12, 8, 54, 44, FILL) + ln(12, 52, 66, 8) + tx(28, 24, '~', 'middle', 11) + tx(52, 46, '=', 'middle', 11) + ln(0, 30, 12, 30) + ln(66, 30, 84, 30) + pa('M80 25l8 5l-8 5z', SOLID) + ln(92, 18, 92, 42, 'stroke-width="3"') + ln(100, 24, 100, 36, 'stroke-width="2"') + ln(100, 30, 120, 30) + tx(39, 62, 'PWM IGBT', 'middle', 7),
    tcms: () => rc(14, 10, 70, 44, FILL) + rc(26, 20, 46, 24, 'fill="var(--ns-bg)"') + [20, 32, 44].map(y => ln(8, y, 14, y) + ln(84, y, 90, y)).join('') + tx(49, 36, 'TCMS', 'middle', 8) + pa('M96 18h18v28h-18z', FILL) + ln(100, 26, 110, 26) + ln(100, 32, 110, 32) + ln(100, 38, 110, 38) + ln(84, 32, 96, 32),
    compressor: () => ci(32, 32, 16, FILL) + tx(32, 35, 'M', 'middle', 10) + rc(56, 22, 20, 20, FILL) + ln(56, 28, 76, 28) + ln(66, 28, 66, 10) + rc(60, 6, 12, 4, SOLID) + ln(48, 32, 56, 32) + rc(84, 20, 28, 28, FILL + ' rx="8"') + ln(76, 36, 84, 36) + tx(98, 38, 'air', 'middle', 8),
    fan: () => ci(60, 32, 24, FILL) + `<g class="spin" style="transform-origin:60px 32px">${[0, 120, 240].map(a => pa('M60 32C58 22 62 12 70 12C72 20 68 30 60 32', `transform="rotate(${a} 60 32)" ${SOLID}`)).join('')}</g>` + ci(60, 32, 3, FILL),
    rmpu: () => rc(6, 28, 108, 24, FILL + ' rx="5"') + ci(34, 40, 10, 'fill="var(--ns-bg)"') + `<g class="spin" style="transform-origin:34px 40px">${[0, 120, 240].map(a => pa('M34 40C33 34 36 30 40 30C41 34 39 39 34 40', `transform="rotate(${a} 34 40)" ${SOLID}`)).join('')}</g>` + pa('M62 32v16M70 32v16M78 32v16M86 32v16M94 32v16', 'fill="none"') + ln(0, 56, 120, 56) + tx(60, 20, 'roof-mounted AC', 'middle', 8) + pa('M20 24q6-6 12 0', 'fill="none"'),
    pump: () => ci(52, 34, 20, FILL) + `<g class="spin" style="transform-origin:52px 34px">${ln(52, 20, 52, 48)}${ln(38, 34, 66, 34)}</g>` + ln(0, 34, 32, 34) + ln(52, 14, 52, 4) + ln(52, 4, 120, 4) + pa('M96 20q-6 10 0 14q6-4 0-14', SOLID) + tx(96, 50, 'water', 'middle', 8),
    door: () => rc(20, 6, 80, 52, FILL) + rc(24, 10, 36, 44, 'fill="var(--ns-bg)"') + rc(60, 10, 36, 44, 'fill="var(--ns-bg)"') + pa('M30 32l-8 0m0 0l4-3m-4 3l4 3', 'fill="none"') + pa('M90 32l8 0m0 0l-4-3m4 3l-4 3', 'fill="none"') + ln(60, 10, 60, 54) + ln(10, 60, 110, 60),
    lamp: () => pa('M60 8a18 18 0 0 1 8 34v6h-16v-6a18 18 0 0 1 8-34z', FILL) + ln(54, 52, 66, 52) + ln(56, 57, 64, 57) + pa('M54 34l3-10l3 6l3-6l3 10', 'fill="none"') + [[24, 12, 34, 20], [96, 12, 86, 20], [14, 34, 28, 34], [106, 34, 92, 34]].map(a => ln(...a)).join(''),
    camera: () => ci(60, 30, 20, FILL) + ci(60, 30, 9, 'fill="var(--ns-bg)"') + ci(60, 30, 3.5, SOLID) + rc(36, 50, 48, 8, FILL) + pa('M18 20q-6 10 0 20M102 20q6 10 0 20', 'fill="none"')
  };

  /* figure with optional state; returns an SVG fragment drawn in the 120 x 64 box */
  const fig = (name, st) => {
    const f = FIG[name] || FIG.tcms;
    return f(st);
  };

  /* coach side view for the top-down train strip (a to-scale-ish cartoon, not a drawing of the real coach) */
  const coach = (type, x, y, w, h, st, o) => {
    o = o || {};
    const nose = o.nose || '';
    const pad = 1.5;
    const bodyPath = nose === 'L' ? `M${x + w * .22} ${y}H${x + w - pad}V${y + h}H${x + pad}Q${x + pad} ${y + h * .35} ${x + w * .22} ${y}Z` :
      nose === 'R' ? `M${x + pad} ${y}H${x + w * .78}Q${x + w - pad} ${y + h * .35} ${x + w - pad} ${y + h}H${x + pad}Z` : `M${x + pad} ${y}H${x + w - pad}V${y + h}H${x + pad}Z`;
    let s = `<g class="coach s-${st}${o.hatch ? ' hatch' : ''}" color="currentColor">`;
    s += `<path d="${bodyPath}" class="cbody"/>`;
    const nw = Math.max(3, Math.floor((w - 12) / 9));
    for (let i = 0; i < nw; i++) s += `<rect x="${x + 7 + i * ((w - 14) / nw)}" y="${y + h * .22}" width="${Math.max(2, (w - 14) / nw - 2.4)}" height="${h * .22}" class="cwin"/>`;
    /* bogies */
    s += `<circle cx="${x + w * .2}" cy="${y + h + 3.5}" r="3" class="cwh"/><circle cx="${x + w * .8}" cy="${y + h + 3.5}" r="3" class="cwh"/>`;
    /* equipment hints: roof and underframe */
    if (type === 'TC') {
      const px = x + w / 2;
      s += o.lowered ? `<line class="cpan-h" x1="${px - 7}" y1="${y - 2}" x2="${px + 7}" y2="${y - 2}"/>` : `<g class="cpan"><line x1="${px}" y1="${y}" x2="${px + 5}" y2="${y - 7}"/><line x1="${px + 5}" y1="${y - 7}" x2="${px - 2}" y2="${y - 13}"/><line x1="${px - 8}" y1="${y - 13}" x2="${px + 5}" y2="${y - 13}" class="cpan-h"/></g>`;
      s += `<rect x="${x + w * .42 - 8}" y="${y - 3.5}" width="9" height="3.5" class="cvcb"/>`;
      s += `<rect x="${x + w * .18}" y="${y + h - 5}" width="${w * .26}" height="5" class="cuf"/><rect x="${x + w * .52}" y="${y + h - 5}" width="${w * .26}" height="5" class="cuf2"/>`;
    } else if (type === 'MC') {
      s += `<rect x="${x + w * .12}" y="${y + h - 5}" width="${w * .3}" height="5" class="cuf"/><rect x="${x + w * .5}" y="${y + h - 5}" width="${w * .12}" height="5" class="cuf3"/><circle cx="${x + w * .2}" cy="${y + h + 3.5}" r="1.3" class="cmot"/><circle cx="${x + w * .8}" cy="${y + h + 3.5}" r="1.3" class="cmot"/>`;
    } else {
      s += `<rect x="${x + w * .3}" y="${y + h - 5}" width="${w * .22}" height="5" class="cuf4"/>`;
    }
    s += `<text x="${x + w / 2}" y="${y + h * .88}" class="clab" text-anchor="middle">${type === 'NDTC' ? 'NDTC' : type}</text></g>`;
    return s;
  };

  const defs = () => `<defs>
    <pattern id="nsHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-width="1.2" opacity=".55"/></pattern>
    <pattern id="nsDots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" fill="currentColor" opacity=".5"/></pattern>
    ${['ac25kv', 'ac_secondary', 'dc_link', 'ac3ph', 'dc110', 'ac415', 'braking', 'signal'].map(k => `<marker id="mk-${k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1L9 5L0 9z" class="mk mk-${k}"/></marker>`).join('')}
  </defs>`;

  root.NSF = { W, H, fig, coach, defs, names: Object.keys(FIG) };
})(typeof window !== 'undefined' ? window : globalThis);
