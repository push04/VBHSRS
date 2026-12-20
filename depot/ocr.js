/* OCR for photographed gauge readouts, job cards and logbook pages.
   Reads text in the browser; the photo never leaves the device. */
(function (g) {
  'use strict';
  const ALIAS = {
    wheel_dia: ['wheel dia', 'wheel diameter', 'tyre dia', 'tread dia', 'wd'],
    flange_th: ['flange th', 'flange thick', 'flange'],
    brake_pad: ['brake pad', 'pad thick', 'pad', 'lining'],
    brake_pipe: ['brake pipe', 'bp pressure', 'bp', 'pipe pressure'],
    axlebox_temp: ['axle box', 'axlebox', 'axle-box', 'bearing temp', 'hot box'],
    bogie_lat: ['lateral', 'lat acc', 'bogie vib', 'vibration'],
    tm_temp: ['motor temp', 'winding', 'tm temp', 'traction motor temp'],
    tm_ir: ['insulation', 'megger', 'ir value', 'tm ir'],
    gear_oil_temp: ['gear oil', 'gearbox', 'gear box'],
    panto_carbon: ['carbon', 'strip', 'panto thick'],
    panto_force: ['contact force', 'panto force', 'static force'],
    battery_v: ['battery', 'batt', 'bat volt'],
    hvac_dt: ['hvac', 'delta t', 'dt', 'supply return', 'ac dt']
  };
  const NUM = /-?\d+(?:[.,]\d+)?/g;
  const num = s => parseFloat(String(s).replace(',', '.'));

  async function prep(file) {
    const url = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, 2000 / Math.max(img.width, img.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
    const d = cx.getImageData(0, 0, cv.width, cv.height), a = d.data; let lo = 255, hi = 0;
    for (let i = 0; i < a.length; i += 4) { const y = .299 * a[i] + .587 * a[i + 1] + .114 * a[i + 2]; a[i] = a[i + 1] = a[i + 2] = y; if (y < lo) lo = y; if (y > hi) hi = y; }
    const sc = hi > lo ? 255 / (hi - lo) : 1;                    // contrast stretch
    for (let i = 0; i < a.length; i += 4) { const y = Math.max(0, Math.min(255, (a[i] - lo) * sc)); a[i] = a[i + 1] = a[i + 2] = y; }
    cx.putImageData(d, 0, 0); return cv;
  }

  /* map recognised text to parameters. Returns {matches:[{code,value,line}], loose:[numbers], coachNo} */
  function parse(text, params, coaches) {
    const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const matches = [], used = new Set(), loose = [];
    lines.forEach(line => {
      const low = line.toLowerCase().replace(/[_:=]/g, ' ');
      const nums = (line.match(NUM) || []).map(num).filter(v => isFinite(v));
      if (!nums.length) return;
      let best = null;
      params.forEach(p => {
        const al = (ALIAS[p.code] || []).concat([p.name.toLowerCase(), p.code.replace(/_/g, ' ')]);
        al.forEach(w => { if (low.includes(w) && (!best || w.length > best.len)) best = { p, len: w.length }; });
      });
      if (best && !used.has(best.p.code)) {
        // prefer the number closest to the parameter's expected magnitude
        const b = best.p.baseline; const v = nums.slice().sort((x, y) => Math.abs(Math.log((Math.abs(x) + 1) / (Math.abs(b) + 1))) - Math.abs(Math.log((Math.abs(y) + 1) / (Math.abs(b) + 1))))[0];
        used.add(best.p.code); matches.push({ code: best.p.code, value: v, line });
      } else nums.forEach(v => loose.push(v));
    });
    let coachNo = null;
    const flat = text.toUpperCase().replace(/\s+/g, '');
    (coaches || []).forEach(c => { if (!coachNo && flat.includes(c.coach_no.toUpperCase().replace(/\s+/g, ''))) coachNo = c.coach_no; });
    return { matches, loose, coachNo, lines };
  }

  async function run(file, params, coaches, onProgress) {
    if (!g.Tesseract) throw new Error('OCR engine could not be loaded (needs internet on first use).');
    const cv = await prep(file);
    const r = await g.Tesseract.recognize(cv, 'eng', Object.assign({ logger: m => { if (m.status === 'recognizing text' && onProgress) onProgress(m.progress); } }, g.RVD_TESS || {}));
    return Object.assign({ text: r.data.text, confidence: r.data.confidence }, parse(r.data.text, params, coaches));
  }
  g.DOCR = { run, parse };
})(window);
