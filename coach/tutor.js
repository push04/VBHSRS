/* tutor.js - Coach 3D viewer add-on: collapsible left panel + wider/resizable right panel, English / Hindi,
   per-part deep dive, tutor chat, listen (TTS), quiz, guided tour and study progress.
   Server calls go to /api/assist (key stays on the server). RULE: part / component / equipment names stay English in Hindi text. */
(function () {
  'use strict';
  const V = window.__cv; if (!V) return;
  const API = window.RVD_API || '/api/assist';
  const LS = (function () { try { return window.localStorage; } catch (e) { return { getItem() { return null; }, setItem() {} }; } })();
  const $ = id => document.getElementById(id), Q = (s, r) => (r || document).querySelector(s), QA = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  /* custom line icons (inline SVG, drawn for this viewer; they take the colour of the text around them) */
  const IC = {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>',
    listen: '<path d="M4 9.5v5h3.5l4.5 3.5V6L7.5 9.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    deep: '<path d="M3.5 6c2.8-1.2 5.9-1 8.5.8 2.6-1.8 5.7-2 8.5-.8v12.5c-2.8-1.2-5.9-1-8.5.8-2.6-1.8-5.7-2-8.5-.8z"/><path d="M12 6.8v12.5"/>',
    ask: '<path d="M4 5.5h16v10.5H10l-4.5 3.5V16H4z"/><path d="M8.5 10h7"/>',
    print: '<path d="M7 9V4h10v5"/><path d="M7 17H4.5v-7.5h15V17H17"/><path d="M7 14h10v6H7z"/>',
    tour: '<path d="M6 21V3.5"/><path d="M6 4.5h11.5L15 8.5l2.5 4H6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>',
    play: '<path d="M7 4.5v15l12-7.5z" class="fl"/>', pause: '<path d="M8 5v14M16 5v14"/>', stop: '<path d="M7 7h10v10H7z" class="fl"/>',
    star: '<path d="M12 4l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7z"/>', check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="M15 15l5 5"/>'
  };
  const ico = n => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + '</svg>';
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  let lang = LS.getItem('cv_lang') === 'hi' ? 'hi' : 'en', apiDown = false, creditsOut = false;
  const st = V.state;
  let AI = true;   // admin switch (Depot portal > Setup > Coach 3D assistant); false = every assistant feature stays hidden
  async function aiEnabled() {
    const C = window.DEPOT_CONFIG || {}; if (!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY)) return true;
    const c = LS.getItem('cv_ai_flag'), cached = c === null ? null : c === '1';
    const get = fetch(C.SUPABASE_URL + '/rest/v1/site_settings?key=eq.coach_ai&select=value', { headers: { apikey: C.SUPABASE_ANON_KEY } }).then(r => r.ok ? r.json() : Promise.reject(new Error('x'))).then(a => { const on = !(a[0] && a[0].value && a[0].value.enabled === false); LS.setItem('cv_ai_flag', on ? '1' : '0'); return on; });
    if (cached !== null) { get.then(on => { if (on !== cached && sessionStorage.getItem('cv_flag_reload') !== (on ? '1' : '0')) { sessionStorage.setItem('cv_flag_reload', on ? '1' : '0'); location.reload(); } }).catch(() => {}); return cached; }
    return Promise.race([get.catch(() => true), new Promise(r => setTimeout(() => r(true), 1500))]);
  }

  /* ============================================================ strings */
  const U = {
    resetL: ['Reset learning', 'सीखना रीसेट करें'], resetAsk: ['Clear your studied parts, quiz and tour progress on this device?', 'इस डिवाइस पर आपके पढ़े हुए parts, quiz और tour की progress मिटानी है?'], resetDone: ['Learning progress cleared.', 'सीखने की progress मिट गई।'],
    prep: ['Preparing voice...', 'आवाज़ तैयार हो रही है...'], listen: ['Listen', 'सुनें'], stop: ['Stop', 'रोकें'], deep: ['Deep dive', 'विस्तार से'], ask: ['Ask tutor', 'ट्यूटर से पूछें'], studied: ['Mark studied', 'पढ़ लिया'], studiedOn: ['Studied', 'पढ़ लिया'],
    simple: ['Simple', 'आसान'], standard: ['Standard', 'मानक'], expert: ['Expert', 'विशेषज्ञ'], regen: ['Regenerate', 'दोबारा'], close: ['Close', 'बंद'], thinking: ['Thinking…', 'सोच रहा है…'],
    tutorTab: ['Tutor', 'ट्यूटर'], learnTab: ['Learn', 'सीखें'], send: ['Send', 'भेजें'], ph: ['Ask about the selected part, this coach, or maintenance…', 'चुने गए part, इस कोच या रखरखाव के बारे में पूछें…'],
    aiNote: ['Prepared from the viewer data. Verify against the manual before relying on it.', 'viewer के डेटा से तैयार किया गया। भरोसा करने से पहले मैनुअल से जाँच लें।'],
    err: ['Could not get an answer', 'उत्तर नहीं मिल सका'], novoice: ['This device has no Hindi voice installed. Install one in system settings, or use English.', 'इस डिवाइस में हिंदी आवाज़ इंस्टॉल नहीं है। सिस्टम सेटिंग्स में जोड़ें, या English चुनें।'], credits: ['The assistant is unavailable (quota used up). Built-in labels and saved translations still work.', 'सहायक अभी उपलब्ध नहीं है (quota समाप्त)। अंतर्निहित लेबल और सहेजे गए अनुवाद काम करेंगे।'], busy: ['The assistant is busy. Wait a minute and try again.', 'सहायक व्यस्त है। एक मिनट रुककर फिर कोशिश करें।'], retry: ['Try again', 'फिर कोशिश करें'], offline: ['The assistant is unavailable right now. Built-in Hindi labels and saved translations still work.', 'सहायक अभी उपलब्ध नहीं है। अंतर्निहित हिंदी लेबल और सहेजे गए अनुवाद काम करेंगे।'],
    xlate: ['Translating to Hindi', 'हिंदी में अनुवाद'], ctl: ['Controls', 'नियंत्रण'], hideCtl: ['Hide controls (press [ )', 'नियंत्रण छिपाएँ ( [ दबाएँ )'], showCtl: ['Show controls (press [ )', 'नियंत्रण दिखाएँ ( [ दबाएँ )'],
    tour: ['Guided tour', 'गाइडेड टूर'], fitted: ['Fitted on', 'लगा है'], same: ['More in this layer', 'इसी layer के और parts'], progress: ['parts studied on this coach', 'parts इस कोच पर पढ़े गए'],
    quiz: ['Quiz', 'क्विज़'], startQuiz: ['Start quiz (6 questions)', 'क्विज़ शुरू करें (6 प्रश्न)'], next: ['Next', 'अगला'], again: ['Try again', 'फिर से'], why: ['Why?', 'क्यों?'], score: ['Score', 'स्कोर'],
    startTour: ['Start guided tour', 'गाइडेड टूर शुरू करें'], auto: ['Auto-play with voice', 'आवाज़ के साथ ऑटो-प्ले'], step: ['Step', 'चरण'], prev: ['Previous', 'पिछला'], pause: ['Pause', 'रोकें'], play: ['Play', 'चलाएँ'],
    selExp: ['Ask tutor about selection', 'चयन के बारे में पूछें'], equation: ['', ''], sugg: [['Why is this part needed?', 'What happens if it fails?', 'What does the depot check on it?', 'How is it different on a LHB coach?'], ['यह part क्यों ज़रूरी है?', 'यह खराब हो जाए तो क्या होता है?', 'डिपो इसमें क्या जाँचता है?', 'LHB coach में यह कैसे अलग है?']]
  };
  const T = k => U[k][lang === 'hi' ? 1 : 0];

  /* ============================================================ built-in Hindi for the viewer's own labels */
  const UI = {
    'Inspector': 'निरीक्षक', 'Parts': 'पुर्ज़े', 'Train': 'ट्रेन', 'Specs': 'विनिर्देश', 'Field notes': 'फ़ील्ड नोट्स', 'Sources': 'स्रोत',
    'Platform': 'प्लेटफ़ॉर्म', 'Docs': 'दस्तावेज़', 'Learning Modules': 'लर्निंग मॉड्यूल', 'Coach 3D': 'Coach 3D', 'Depot Portal': 'Depot Portal',
    'Coach type': 'कोच का प्रकार', 'Explode': 'अलग-अलग दिखाएँ', 'Appearance': 'रूप', 'Interior': 'आंतरिक भाग', 'Lights & motion': 'लाइट और गति', 'Layers': 'Layers', 'Camera': 'कैमरा',
    'click: show/hide · ISO: isolate': 'क्लिक: दिखाएँ/छिपाएँ · ISO: अलग करें', 'Classic': 'क्लासिक', 'Saffron': 'केसरिया', 'X-ray': 'X-ray', 'Blueprint': 'ब्लूप्रिंट', 'Day': 'दिन', 'Night': 'रात',
    'Lights on': 'लाइट चालू', 'Leading end': 'अग्र सिरा', 'Callouts': 'कॉलआउट', 'Guide lines': 'गाइड लाइन', 'Motion': 'गति', 'Edges': 'किनारे', 'Dark': 'डार्क', 'Pantograph up': 'Pantograph ऊपर',
    'Run train (assembled view)': 'ट्रेन चलाएँ (जुड़ा दृश्य)', 'Speed': 'गति', '2D GA drawing view': '2D GA ड्रॉइंग दृश्य', 'assembled view only': 'केवल जुड़े दृश्य में',
    'Exploded': 'अलग-अलग', 'Assembled': 'जुड़ा हुआ', 'Elevation': 'पार्श्व दृश्य', 'Saloon': 'सैलून', 'Roof': 'छत', 'Plan': 'ऊपरी दृश्य', 'CC 78 seats': 'CC 78 सीटें', 'EC 52 seats': 'EC 52 सीटें',
    'Motor bogie lab': 'Motor bogie लैब', 'Trailer bogie lab': 'Trailer bogie लैब', '3D · explode · speed': '3D · explode · गति', 'cutaway · rpm': 'कटअवे · rpm', 'Power & neutral section': 'Power और neutral section', 'what stays on': 'क्या चालू रहता है',
    'Drag: orbit · Wheel: zoom · Shift-drag: pan · Click a part: explain · Esc / empty space: deselect · I: info panel': 'ड्रैग: घुमाएँ · व्हील: ज़ूम · Shift-ड्रैग: खिसकाएँ · Part पर क्लिक: समझें · Esc / खाली जगह: चयन हटाएँ · I: जानकारी पैनल',
    'What it is': 'यह क्या है', 'How it works': 'यह कैसे काम करता है', 'Key data': 'मुख्य जानकारी', 'Sub-components': 'Sub-components', 'Depot field note.': 'डिपो फ़ील्ड नोट।', 'Deselect': 'चयन हटाएँ',
    'NOTHING SELECTED': 'कुछ चुना नहीं गया', 'Click a part to explain it': 'समझने के लिए किसी part पर क्लिक करें', 'No part matches.': 'कोई part मेल नहीं खाता।', 'Basic units': 'Basic units',
    'Where': 'कहाँ', 'Seats': 'सीटें', 'Location': 'स्थान', 'Maintenance': 'रखरखाव', 'Control': 'नियंत्रण', 'Close': 'बंद करें'
  };
  const PAT = [
    [/^On this coach \((\w+)\)\.$/, (m) => 'इस कोच (' + m[1] + ') पर।'],
    [/^(\d+) parts explained on this coach \((\d+) in the whole train\)$/, m => m[1] + ' parts इस कोच पर समझाए गए हैं (पूरी ट्रेन में ' + m[2] + ')'],
    [/^(\d+)%$/, null], [/^(\d+) km\/h$/, null]
  ];
  function uiTr(t) {
    if (UI[t] != null) return UI[t];
    for (const p of PAT) { const m = p[0].exec(t); if (m && p[1]) return p[1](m); }
    return null;
  }
  const staticTr = uiTr;

  /* ============================================================ glossary: names that must stay English */
  function buildGlossary() {
    const set = new Set(['bogie', 'wheelset', 'wheel', 'axle', 'axle box', 'pantograph', 'transformer', 'converter', 'traction motor', 'gearbox', 'coupler', 'buffer', 'brake', 'brake disc', 'air spring', 'primary spring', 'secondary spring', 'damper', 'yaw damper', 'compressor', 'battery', 'battery charger',
      'circuit breaker', 'surge arrester', 'bus bar', 'contactor', 'inverter', 'chopper', 'resistor', 'pantograph', 'insulator', 'cab', 'cab nose', 'nose', 'saloon', 'underframe', 'carbody', 'body shell', 'roof', 'gangway', 'door', 'seat', 'seats', 'window', 'toilet', 'pantry', 'LED', 'CCTV', 'TCMS', 'HVAC', 'RMPU', 'VVVF', 'OHE', 'EMU', 'ICF', 'LHB', 'Vande Bharat', 'Train 18',
      'DTC', 'MC', 'TC', 'NDTC', 'GA', 'AC', 'DC', 'CBC', 'EP brake', 'ED brake', 'wheel slide protection', 'anti-skid', 'pneumatic', 'neutral section', 'catenary', 'contact wire', 'rail', 'track', 'ballast', 'sleeper']);
    try {
      COMPONENTS.forEach(c => {
        const n = c.name; set.add(n.replace(/\s*\(.*$/, '').trim());
        const m = /\(([^)]*)\)/.exec(n); if (m) m[1].split(/[,;]/).forEach(x => set.add(x.trim()));
        c.parts.forEach(p => p.replace(/\s*\(.*$/, '').split(/\s\+\s/).forEach(x => set.add(x.trim())));
      });
      Object.keys(COACH_TYPES).forEach(k => set.add(COACH_TYPES[k].name.replace(/\s*\(.*$/, '').trim()));
    } catch (e) { /* data not ready */ }
    const arr = Array.from(set).filter(t => t && t.length >= 2 && t.length <= 60 && /[A-Za-z]/.test(t) && !/^\d/.test(t)).sort((a, b) => b.length - a.length);
    const src = arr.map(t => t.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&')).join('|');
    const unit = '\\d[\\d,.]*\\s?(?:kV|kW|kVA|kN|kNm|km\\/h|km|mm|cm|kg|Hz|rpm|bar|kPa|MPa|°C|Ω|V|A|m|t|%)(?![A-Za-z])';
    const acr = '\\b[A-Z][A-Z0-9]+(?:[-\\/][A-Za-z0-9]+)*\\b';
    return { a: new RegExp('(\\$\\$[\\s\\S]+?\\$\\$)|(' + unit + ')|(' + acr + ')', 'g'), g: new RegExp('\\b(?:' + src + ')(?:s|es)?\\b', 'gi') };
  }
  let PROTECT = null;

  /* ============================================================ server calls */
  // Free tier: roughly 15 requests/min per model for chat and translation, about 6/min for speech, shared by all visitors. Space our calls out and retry once on 429.
  let gate = Promise.resolve(), lastAt = 0;
  const slot = gap => { const p = gate.then(() => new Promise(r => { setTimeout(() => { lastAt = Date.now(); r(); }, Math.max(0, lastAt + gap - Date.now())); })); gate = p; return p; };
  async function api(body, tried) {
    let r;
    await slot(body.action === 'tts' ? 450 : 1300);
    try { r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { if (body.action !== 'tts') apiDown = true; throw new Error('network'); }
    if (r.status === 429 && !tried) { await new Promise(x => setTimeout(x, 6000)); return api(body, true); }
    let j = null; try { j = await r.json(); } catch (e) { /* ignore */ }
    if (!r.ok && body.action === 'tts') throw new Error((j && (j.message || j.error)) || ('HTTP ' + r.status));
    if (!r.ok) { if (r.status === 429) throw new Error(T('busy')); if (r.status === 402) { apiDown = true; creditsOut = true; throw new Error(T('credits')); } if (r.status === 503 || r.status === 404 || r.status === 405) apiDown = true; throw new Error((j && (j.message || j.error)) || ('HTTP ' + r.status)); }
    return j;
  }

  /* ============================================================ translation engine (Hindi) */
  let cache = Object.assign({}, window.COACH_HI || {}); try { Object.assign(cache, JSON.parse(LS.getItem('cv_tr_hi') || '{}')); } catch (e) { /* ignore */ }
  let saveT = 0; const saveCache = () => { clearTimeout(saveT); saveT = setTimeout(() => { const own = {}; const seed = window.COACH_HI || {}; for (const k in cache) if (!(k in seed)) own[k] = cache[k]; try { LS.setItem('cv_tr_hi', JSON.stringify(own)); } catch (e) { /* quota */ } }, 900); };
  const L2ROOTS = '#tab-inspect,#tab-train,#tab-specs,#tab-field,#tab-src,#coachBlurb';
  const SKIP = 'script,style,canvas,svg,code,pre,textarea,select,option,input,.rvd,.ttl,.tag,.conf,.cid,.desel,[data-notr],#tab-inspect .pl,#tab-train .form,.bar,.rk';
  const BLOCKY = /^(P|UL|OL|LI|TABLE|THEAD|TBODY|TR|TD|TH|DIV|SECTION|H1|H2|H3|H4|DL|DT|DD|ASIDE|MAIN|BUTTON)$/;
  const ATOM = 'img,svg,canvas,br,input,select,button,.rvd,.cid';
  const hasText = n => { for (const c of n.childNodes) if (c.nodeType === 3 && /[A-Za-z]{2,}/.test(c.nodeValue)) return true; return false; };
  function collect(root, out) { for (const ch of root.children) { if (ch.matches(SKIP)) continue; if (hasText(ch)) out.push(ch); else collect(ch, out); } return out; }
  function protectText(txt, tk) {
    const gloss = seg => { let o = '', last = 0, m; PROTECT.g.lastIndex = 0; while ((m = PROTECT.g.exec(seg))) { if (!m[0]) { PROTECT.g.lastIndex++; continue; } o += seg.slice(last, m.index); tk.push({ h: esc(m[0]) }); o += '[[' + (tk.length - 1) + ']]'; last = m.index + m[0].length; } return o + seg.slice(last); };
    let out = '', last = 0, m; PROTECT.a.lastIndex = 0;
    while ((m = PROTECT.a.exec(txt))) { if (!m[0]) { PROTECT.a.lastIndex++; continue; } out += gloss(txt.slice(last, m.index)); tk.push({ h: esc(m[0]) }); out += '[[' + (tk.length - 1) + ']]'; last = m.index + m[0].length; }
    return out + gloss(txt.slice(last));
  }
  function ser(el) {
    const tk = []; let s = '';
    (function walk(n) {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) s += protectText(c.nodeValue, tk);
        else if (c.nodeType === 1) {
          if (c.matches(ATOM) || BLOCKY.test(c.tagName) || !/[A-Za-z]{2,}/.test(c.textContent)) { tk.push({ h: c.outerHTML }); s += '[[' + (tk.length - 1) + ']]'; }
          else { const sh = c.cloneNode(false).outerHTML; tk.push({ o: sh.slice(0, sh.lastIndexOf('</')), c: '</' + c.tagName.toLowerCase() + '>' }); const i = tk.length - 1; s += '[[' + i + ']]'; walk(c); s += '[[/' + i + ']]'; }
        }
      }
    })(el);
    return { s: s.replace(/\s+/g, ' ').trim(), tk };
  }
  const TOK = /\[\[\s*(\/?)\s*(\d+)\s*[\])]{1,2}/g;
  function deser(t, tk) {
    const seen = {}; let m; TOK.lastIndex = 0; while ((m = TOK.exec(t))) seen[m[1] + m[2]] = 1;
    for (let i = 0; i < tk.length; i++) if (tk[i].h != null && !seen['' + i]) return null;
    return esc(t).replace(/\[\[\s*(\/?)\s*(\d+)\s*[\])]{1,2}/g, (x, sl, i) => { const o = tk[+i]; if (!o) return ''; if (o.h != null) return o.h; return seen['' + i] && seen['/' + i] ? (sl ? o.c : o.o) : ''; });
  }
  const needsTr = s => /[A-Za-z]{3,}/.test(s.replace(/\[\[\/?\d+\]\]/g, ''));
  const doneBlocks = new Set();
  function apply(el, hiStr, tk) {
    const h = deser(hiStr, tk); if (h == null) return false;
    if (!el.__hi || el.innerHTML !== el.__hi) el.__en = el.innerHTML;
    el.innerHTML = h; el.__hi = el.innerHTML; doneBlocks.add(el); return true;
  }
  async function trBatch(strs) {
    const text = strs.map((s, i) => (i ? '\n§§' + i + '§§\n' : '') + s).join('');
    const r = await api({ action: 'translate', text, from: 'en', to: 'hi' });
    const parts = String(r.text || '').split(/\s*§§\s*\d+\s*§§\s*/);
    return parts.length === strs.length ? parts.map(p => p.trim()) : null;
  }
  function pending(roots) {
    const out = [], seen = new Set();
    QA(roots).forEach(root => { const blocks = []; if (hasText(root)) blocks.push(root); collect(root, blocks); blocks.forEach(el => { if (seen.has(el) || (el.__hi && el.innerHTML === el.__hi)) return; seen.add(el); const { s, tk } = ser(el); if (needsTr(s)) out.push({ el, s, tk }); }); });
    return out;
  }
  async function fill(strings, onProgress) {      // translate unique strings into cache (batched)
    const todo = Array.from(new Set(strings)).filter(s => cache[s] == null && s.length <= 1800 && needsTr(s)); if (!todo.length) return;
    const batches = []; let cur = [], len = 0;
    todo.forEach(s => { if (len + s.length + 12 > 1750 && cur.length) { batches.push(cur); cur = []; len = 0; } cur.push(s); len += s.length + 12; }); if (cur.length) batches.push(cur);
    let fin = 0, qi = 0;
    const one = async s => { try { const r = await trBatch([s]); if (r && r[0]) cache[s] = r[0]; } catch (e) { /* skip */ } };
    const work = async b => {
      let res = null; try { res = await trBatch(b); } catch (e) { res = null; }
      if (res) b.forEach((s, i) => { if (res[i]) cache[s] = res[i]; }); else if (!apiDown) for (const s of b) await one(s);
      fin++; if (onProgress) onProgress(fin / batches.length); saveCache();
    };
    const worker = async () => { while (qi < batches.length && !apiDown) await work(batches[qi++]); };
    await Promise.all([worker(), worker(), worker()]);
  }
  let running = false, again = false, passT = 0;
  function schedulePass(ms) { clearTimeout(passT); passT = setTimeout(translatePanes, ms == null ? 250 : ms); }
  async function translatePanes() {
    if (lang !== 'hi') return; if (running) { again = true; return; } running = true;
    try {
      if (!PROTECT) PROTECT = buildGlossary();
      let list = pending(L2ROOTS), retry = [];
      const applyAll = lst => lst.forEach(x => { const hit = uiTr(x.el.textContent.trim()) || cache[x.s]; if (hit != null) { if (!apply(x.el, hit, uiTr(x.el.textContent.trim()) ? [] : x.tk)) retry.push(x); } else retry.push(x); });
      applyAll(list); list = retry; retry = [];
      if (!list.length) return setProg(null);
      if (apiDown) { toast(T(creditsOut ? 'credits' : 'offline'), 6000); return setProg(null); }
      setProg(0.05); await fill(list.map(x => x.s), p => setProg(p));
      applyAll(list.filter(x => !x.el.__hi || x.el.innerHTML !== x.el.__hi)); setProg(null);
      if (apiDown) toast(T(creditsOut ? 'credits' : 'offline'), 6000);
    } finally { running = false; if (again) { again = false; schedulePass(120); } }
  }
  /* L1: exact-match text nodes of the viewer chrome */
  const textOrig = new Map();
  const L1SKIP = '.rvd,script,style,canvas,#partlist,.ttl,.tag,.conf,#tab-inspect .pl,#gs,.cid';
  function l1(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; const nodes = [];
    while ((n = w.nextNode())) nodes.push(n);
    nodes.forEach(n => { const p = n.parentElement; if (!p || p.closest(L1SKIP)) return; const t = n.nodeValue.trim(); if (!t || t.length > 140) return; const hi = uiTr(t); if (hi != null && hi !== t) { if (!textOrig.has(n)) textOrig.set(n, n.nodeValue); n.nodeValue = n.nodeValue.replace(t, hi); } });
    if (root === document.body || root.id === 'app') { const q = $('q'); if (q) { if (!q.__en) q.__en = q.placeholder; q.placeholder = lang === 'hi' ? 'पुर्ज़े खोजें, जैसे brake, converter, door' : q.__en; } }
  }
  function l1Revert() { textOrig.forEach((v, n) => { if (n.isConnected) n.nodeValue = v; }); textOrig.clear(); const q = $('q'); if (q && q.__en) q.placeholder = q.__en; }
  function revertBlocks() { doneBlocks.forEach(el => { if (el.__en != null && el.isConnected) el.innerHTML = el.__en; delete el.__hi; }); doneBlocks.clear(); }

  /* ============================================================ small helpers */
  let toastEl, progEl;
  function toast(msg, ms) { if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'rvd cv-toast'; document.body.appendChild(toastEl); } toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastEl._t); if (ms) toastEl._t = setTimeout(() => toastEl.classList.remove('on'), ms); }
  function setProg(p) { if (!progEl) { progEl = document.createElement('div'); progEl.className = 'rvd cv-prog'; progEl.innerHTML = '<i></i>'; document.body.appendChild(progEl); } if (p == null) { progEl.classList.remove('on'); if (toastEl && /%$/.test(toastEl.textContent)) toastEl.classList.remove('on'); return; } progEl.classList.add('on'); progEl.firstChild.style.width = Math.round(p * 100) + '%'; toast(T('xlate') + ' … ' + Math.round(p * 100) + '%', 0); }
  function mdToHtml(src) {
    const s0 = String(src || '').replace(/<think>[\s\S]*?<\/think>/g, ''), out = []; let list = null;
    const inl = t => esc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
    const close = () => { if (list) { out.push('</' + list + '>'); list = null; } };
    s0.split(/\n/).forEach(line => { let m;
      if ((m = /^\s*#{1,6}\s+(.*)$/.exec(line))) { close(); out.push('<h4>' + inl(m[1]) + '</h4>'); }
      else if ((m = /^\s*[-*•]\s+(.*)$/.exec(line))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push('<li>' + inl(m[1]) + '</li>'); }
      else if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(line))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push('<li>' + inl(m[1]) + '</li>'); }
      else if (!line.trim()) close(); else { close(); out.push('<p>' + inl(line) + '</p>'); } });
    close(); return out.join('');
  }
  const aiCache = new Map();
  async function chat(body) { const k = JSON.stringify([body, lang]); if (aiCache.has(k)) return aiCache.get(k); const r = await api(Object.assign({ action: 'chat', lang }, body)); aiCache.set(k, r.text); return r.text; }

  /* ---- listen (TTS) ---- */
  let speakId = 0, player = null, activeBtn = null;
  const hasDev = s => /[\u0900-\u097F]/.test(s);
  function chunkText(t, max) {
    const sents = t.replace(/\*\*/g, '').match(/[^.!?।\n]+[.!?।\n]*\s*/g) || [t]; const out = []; let cur = '';
    sents.forEach(s => { if (cur.length + s.length > max && cur) { out.push(cur.trim()); cur = ''; } cur += s; if (cur.length > max * 1.5) { out.push(cur.trim()); cur = ''; } });
    if (cur.trim()) out.push(cur.trim()); return out.filter(x => /[A-Za-z\u0900-\u097F]/.test(x));
  }
  function setLoad(btn, on) { if (!btn) return; btn.classList.toggle('ld', on); const lb = btn.querySelector('.lb'); if (lb && btn.dataset.u && btn.classList.contains('on')) lb.textContent = on ? T('prep') : T('stop'); }
  function setPlay(btn, on) { if (!btn) return; btn.classList.toggle("on", on); const lb = btn.querySelector(".lb"); if (lb && btn.dataset.u) lb.textContent = on ? T("stop") : T(btn.dataset.u); }
  /* pause / resume / stop bar shown while anything is being read aloud */
  let paused = false, bar = null;
  const PL = (e, h) => (typeof lang !== 'undefined' && lang === 'hi') ? h : e;
  function barSet() { if (!bar) return; const pb = bar.querySelector('[data-p]'); pb.textContent = paused ? PL('Resume', 'फिर चलाएँ') : PL('Pause', 'रोकें'); pb.setAttribute('aria-label', pb.textContent); bar.querySelector('[data-s]').textContent = PL('Stop', 'बंद'); bar.querySelector('i').textContent = paused ? PL('Paused', 'रुका हुआ') : PL('Reading aloud', 'पढ़ा जा रहा है'); bar.classList.toggle('pz', paused); }
  function barShow(on) {
    if (on && !bar) { bar = document.createElement('div'); bar.className = 'rvd cv-pbar'; bar.setAttribute('role', 'group'); bar.innerHTML = '<i></i><button type="button" data-p></button><button type="button" data-s></button>'; document.body.appendChild(bar);
      bar.querySelector('[data-p]').onclick = () => togglePause(); bar.querySelector('[data-s]').onclick = () => { stopSpeech(); if (typeof tour !== 'undefined' && tour) tourStop(); }; }
    if (bar) { bar.classList.toggle('on', on); if (on) { paused = false; barSet(); } }
  }
  function togglePause() {
    if (!bar || !bar.classList.contains('on')) return; paused = !paused;
    try { if (player) { paused ? player.pause() : player.play(); } else if (window.speechSynthesis) { paused ? speechSynthesis.pause() : speechSynthesis.resume(); } } catch (e) { /* ignore */ }
    barSet();
  }
  window.__cvTogglePause = togglePause;
  function stopSpeech() { speakId++; paused = false; barShow(false); setLoad(activeBtn, false); try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* ignore */ } if (player) { try { player.pause(); } catch (e) { /* ignore */ } player = null; } setPlay(activeBtn, false); activeBtn = null; }
  const ttsMem = new Map();      // replaying the same text costs no speech quota
  /* ---- follow along: when the narration names a part, select it and move the camera to it ---- */
  let nameIdx = null;
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function buildNames() {
    const list = [];
    COMPONENTS.forEach(c => {
      const full = c.name.replace(/\s+/g, ' ').trim(), sh = short(c.name), ac = (c.name.match(/\(([A-Z][A-Z0-9\/ -]{2,9})\)/) || [])[1];
      new Set([full, sh]).forEach(n => { if (n.length >= 5) list.push([n, c.id, false]); });
      if (ac) list.push([ac, c.id, true]);
    });
    list.sort((a, b) => b[0].length - a[0].length);
    return list.map(x => ({ id: x[1], re: new RegExp('(?<![A-Za-z])' + escRe(x[0]) + '(?![A-Za-z])', x[2] ? 'g' : 'gi') }));
  }
  function mentions(text) {
    if (!nameIdx) nameIdx = buildNames(); const taken = [], out = [];
    nameIdx.forEach(n => { n.re.lastIndex = 0; let m; while ((m = n.re.exec(text))) { const a = m.index, b = a + m[0].length; if (!taken.some(t => a < t[1] && b > t[0])) { taken.push([a, b]); out.push({ pos: a, id: n.id }); } if (m[0].length === 0) n.re.lastIndex++; } });
    return out.sort((a, b) => a.pos - b.pos);
  }
  function followFor(text, on) {
    if (!on || !window.__cv || !window.__cv.focus) return null;
    const ms = mentions(text); if (!ms.length) return null; let cur = -1;
    return pos => { let k = -1; for (let i = 0; i < ms.length; i++) if (ms[i].pos <= pos + 6) k = i; if (k >= 0 && k !== cur) { cur = k; try { window.__cv.focus(ms[k].id); } catch (e) { /* ignore */ } } };
  }
  let ttsOff = 0;      // server voice is skipped until this time after it fails (credits used up, offline); the browser's own voice is used instead
  function browserSay(text, l, onPos) {
    return new Promise(res => {
      const ss = window.speechSynthesis; if (!ss || !window.SpeechSynthesisUtterance) return res('none');
      const want = l === 'hi' ? 'hi' : 'en', vs = ss.getVoices(), low = v => v.lang.toLowerCase().replace('_', '-');
      const v = vs.find(x => low(x).startsWith(want === 'hi' ? 'hi' : 'en-in')) || vs.find(x => low(x).startsWith(want));
      if (want === 'hi' && !v) return res('novoice');
      const u = new SpeechSynthesisUtterance(text); if (v) u.voice = v; u.lang = v ? v.lang : 'en-IN'; u.rate = 0.95;
      u.onend = () => res('ok'); u.onerror = () => res('err'); if (onPos) u.onboundary = e => onPos(e.charIndex); ss.speak(u);
    });
  }
  /* click the speaker at the right edge of a paragraph to hear just that paragraph */
  const PARA = '#tab-inspect p.t, #tab-inspect .note, .ai-b p, .ai-b li';
  document.addEventListener('mousemove', e => { const p = e.target.closest && e.target.closest(PARA); if (p) p.style.cursor = e.clientX > p.getBoundingClientRect().right - 30 ? 'pointer' : ''; });
  document.addEventListener('click', e => {
    const p = e.target.closest && e.target.closest(PARA); if (!p || e.target.closest('button,a,input')) return;
    if (e.clientX < p.getBoundingClientRect().right - 30) return;
    e.preventDefault(); speak(p.textContent, p);
  });
  async function speak(text, btn) {            // resolves true when it played to the end
    const was = btn && activeBtn === btn; stopSpeech(); if (was || !text) return false;
    const chunks = chunkText(text, 450); if (!chunks.length) return false; const me = speakId; activeBtn = btn || null; setPlay(btn, true); barShow(true);
    const L = i => lang === 'hi' && hasDev(chunks[i]) ? 'hi' : 'en', get = i => { const k = L(i) + '|' + chunks[i]; if (ttsMem.has(k)) return Promise.resolve(ttsMem.get(k)); return api({ action: 'tts', text: chunks[i], lang: L(i) }).then(r => { if (r && r.audio) { if (ttsMem.size > 24) ttsMem.delete(ttsMem.keys().next().value); ttsMem.set(k, r); } return r; }); };
    try {
      let next = Date.now() < ttsOff ? null : get(0); if (next) next.catch(() => {});
      for (let i = 0; i < chunks.length; i++) {
        let r = null;
        if (next) { setLoad(btn, true); try { r = await next; } catch (e) { ttsOff = Date.now() + 300000; next = null; } }
        if (me !== speakId) return false;
        if (r && r.audio) {
          if (i + 1 < chunks.length) { next = get(i + 1); next.catch(() => {}); }
          const a = new Audio('data:' + (r.mime || 'audio/mpeg') + ';base64,' + r.audio); player = a; a.onplaying = () => setLoad(btn, false); const fol = followFor(chunks[i], !!btn); if (fol) { fol(0); a.ontimeupdate = () => { if (a.duration) fol(a.currentTime / a.duration * chunks[i].length); }; }
          await new Promise((res, rej) => { a.onended = res; a.onerror = rej; a.play().catch(rej); });
        } else {
          next = null; setLoad(btn, false); const s = await browserSay(chunks[i], L(i), followFor(chunks[i], !!btn)); if (me !== speakId) return false;
          if (s !== 'ok') { toast(T(s === 'novoice' ? 'novoice' : 'err'), 4500); stopSpeech(); return false; }
        }
        if (me !== speakId) return false;
      }
    } catch (e) { if (me === speakId) toast(T('err') + ': ' + e.message, 4000); stopSpeech(); return false; }
    if (me === speakId) stopSpeech(); return true;
  }

  /* ============================================================ part context + studied */
  function partCtx(id) {
    const c = COMP_MAP[id]; if (!c) return ''; const L = LAYERS[c.layer - 1], qty = (QTY_BY[id] && QTY_BY[id][st.type]) || c.qty, oc = ON_COACH[id] && ON_COACH[id][st.type];
    return 'Part: ' + c.name + ' (' + c.code + '); layer ' + c.layer + ' ' + L.name + '; quantity on ' + st.type + ': ' + qty + '; source confidence: ' + CONF[c.conf].title + '\nWhat it is: ' + c.desc + '\nHow it works: ' + c.how + '\n' +
      (oc ? 'On this coach (' + st.type + '): ' + oc + '\n' : '') + 'Key data: ' + c.kv.map(k => k[0] + ': ' + k[1]).join('; ') + '\nSub-components: ' + c.parts.join('; ') + '\n' + (typeof PART_DATA !== 'undefined' && PART_DATA[c.id] ? 'Dimensions and torques (Nm): ' + [].concat(PART_DATA[c.id].dim || [], PART_DATA[c.id].torque || []).map(x => x[0] + ' ' + x[1]).join('; ') + '\n' : '') + (typeof DEPOT_CHECKS !== 'undefined' && DEPOT_CHECKS[c.id] ? 'Depot checks: ' + CHECK_SCHEDULES.filter(s => DEPOT_CHECKS[c.id][s[0]]).map(s => s[1] + ': ' + DEPOT_CHECKS[c.id][s[0]]).join(' ') + '\n' : '') + (c.note ? 'Depot field note: ' + c.note : '');
  }
  const coachName = () => COACH_TYPES[st.type].name + ' (' + st.type + ')';
  let studied = new Set(); try { studied = new Set(JSON.parse(LS.getItem('cv_studied') || '[]')); } catch (e) { /* ignore */ }
  const saveStudied = () => LS.setItem('cv_studied', JSON.stringify(Array.from(studied)));
  function markStudied(id, on) { if (on) studied.add(id); else studied.delete(id); saveStudied(); decorateParts(); refreshActions(); updateLearn(); }
  const onThis = () => COMPONENTS.filter(c => onCoach(c.id, st.type));

  /* ============================================================ answer box */
  function makeBox(host, key, title, params, opts) {
    opts = opts || {}; const ex = host.parentElement && host.parentElement.querySelector('.ai-box[data-k="' + key + '"]'); if (ex) { ex.remove(); return null; }
    const bx = document.createElement('div'); bx.className = 'rvd ai-box'; bx.dataset.k = key; bx.__p = params;
    bx.innerHTML = '<div class="ai-h"><b>' + esc(title) + '</b><span class="ai-tabs">' + (opts.depth ? ['simple', 'standard', 'expert'].map(d => '<button class="cv-b" data-act="depth" data-d="' + d + '">' + esc(T(d)) + '</button>').join('') : '') + '</span><span class="sp"></span>' +
      '<button class="cv-b" data-act="boxlisten" title="Listen">' + ico('listen') + '</button><button class="cv-b" data-act="regen">' + esc(T('regen')) + '</button><button class="cv-b" data-act="boxclose">' + ico('close') + '</button></div><div class="ai-b"></div><div class="ai-f">' + esc(T('aiNote')) + '</div>';
    host.after(bx); bx.__depth = opts.depth ? 'standard' : null; markDepth(bx); runBox(bx); return bx;
  }
  const markDepth = bx => QA('[data-d]', bx).forEach(b => b.classList.toggle('on', b.dataset.d === bx.__depth));
  async function runBox(bx, fresh) {
    const body = Q('.ai-b', bx); body.innerHTML = '<div class="ai-wait"><i></i><i></i><i></i> <span>' + esc(T('thinking')) + '</span></div>';
    const p = Object.assign({}, bx.__p, bx.__depth ? { depth: bx.__depth } : {}, fresh ? { n: Date.now() } : {});
    try { const t = await chat(p); body.innerHTML = mdToHtml(t); bx.__text = t; }
    catch (e) { body.innerHTML = '<p class="ai-err">' + esc(T('err')) + (apiDown ? ' - ' + esc(creditsOut ? T('credits') : 'API offline') : ': ' + esc(e.message)) + '</p><button class="cv-b" data-act="regen">' + esc(T('retry')) + '</button>'; }
  }

  /* ============================================================ inspector actions */
  const btn = (act, ic, u, extra) => "<button class=\"cv-b\" data-act=\"" + act + "\" data-u=\"" + u + "\"" + (extra || "") + ">" + ico(ic) + "<span class=\"lb\">" + esc(T(u)) + "</span></button>";
  function decorateInspector() {
    if (!AI) return;
    const pane = $('tab-inspect'), id = st.sel; if (!pane || !id || !COMP_MAP[id]) return; const hd = Q('.hd', pane); if (!hd || Q('.cv-actions', pane)) return;
    const c = COMP_MAP[id], same = onThis().filter(x => x.layer === c.layer && x.id !== id).slice(0, 5), types = Object.keys(COACH_TYPES).filter(t => onCoach(id, t));
    const wrap = document.createElement('div'); wrap.className = 'rvd cv-actions';
    wrap.innerHTML = '<div class="cv-row">' + btn('listenpart', 'listen', 'listen') + btn('askpart', 'ask', 'ask') + '<details class="cv-more"><summary class="cv-b">More</summary><div class="cv-row2">' + btn('deep', 'deep', 'deep') + btn('printcard', 'print', 'printcard') + '<button class="cv-b st" data-act="studiedtog"></button></div></details></div>' +
      '<div class="cv-chips"><span class="cv-l">' + esc(T('fitted')) + '</span>' + types.map(t => '<button class="cv-chip' + (t === st.type ? ' on' : '') + '" data-act="gotype" data-t="' + t + '">' + t + '</button>').join('') + '</div>' +
      (same.length ? '<div class="cv-chips"><span class="cv-l">' + esc(T('same')) + '</span>' + same.map(x => '<button class="cv-chip" data-act="gopart" data-id="' + x.id + '" title="' + esc(x.name) + '">' + esc(short(x.name)) + '</button>').join('') + '</div>' : '');
    hd.after(wrap); refreshActions();
  }
  function refreshActions() { const b = Q('.cv-actions .st'); if (!b) return; const on = studied.has(st.sel); b.classList.toggle('on', on); b.innerHTML = ico(on ? 'check' : 'star') + '<span class="lb">' + esc(T(on ? 'studiedOn' : 'studied')) + '</span>'; }
  function inspectorText() { const pane = $('tab-inspect'); const t = []; const n = Q('.ttl', pane); if (n) t.push(n.textContent + '.'); QA('p.t, .note', pane).forEach(p => t.push(p.textContent)); return t.join('\n'); }
  let studyT = 0;
  document.addEventListener('coach:select', e => {
    clearTimeout(studyT); const id = e.detail && e.detail.id; if (!id) return;
    setTimeout(() => { decorateInspector(); if (lang === 'hi') { l1($('tab-inspect')); schedulePass(30); } }, 0);
    studyT = setTimeout(() => { if (st.sel === id && !studied.has(id)) { studied.add(id); saveStudied(); decorateParts(); refreshActions(); updateLearn(); } }, 12000);   // auto-credit after 12 s on a part
  });
  document.addEventListener('coach:type', () => { setTimeout(() => { decorateParts(); updateLearn(); if (lang === 'hi') schedulePass(60); }, 0); });
  function decorateParts() { QA('#partlist .pr').forEach(r => r.classList.toggle('done', studied.has(r.dataset.id))); }

  /* ============================================================ tutor chat */
  let hist = []; try { hist = JSON.parse(sessionStorage.getItem('cv_chat') || '[]'); } catch (e) { hist = []; }
  function buildTutorTab() {
    const tabs = Q('.tabs'), body = Q('.tbody');
    [['fault', 'faultTab'], ['tutor', 'tutorTab'], ['learn', 'learnTab']].forEach(x => { const b = document.createElement('button'); b.dataset.tab = x[0]; b.dataset.u2 = x[1]; b.textContent = T(x[1]); b.onclick = () => V.tab(x[0]); tabs.appendChild(b); const s = document.createElement('section'); s.id = 'tab-' + x[0]; s.className = 'pane'; body.appendChild(s); });
    $('tab-tutor').innerHTML = '<div class="cv-chat"><div class="cv-ctx"></div><div class="tmsgs"></div><div class="tchips"></div><form><textarea rows="2" maxlength="600"></textarea><button class="cv-b mic" type="button" id="cvMic" aria-label="Speak your question" title="Speak your question">' + ico('mic') + '</button><button class="cv-b pri" type="submit" data-u="send">' + esc(T('send')) + '</button></form></div>';
    $('tab-tutor').querySelector('textarea').placeholder = T('ph');
    hist.forEach(m => addMsg(m.role, m.content)); chips();
    Q('#tab-tutor form').addEventListener('submit', e => { e.preventDefault(); const ta = Q('#tab-tutor textarea'), q = ta.value.trim(); if (q) { ta.value = ''; ask(q); } });
    Q('#tab-tutor textarea').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); Q('#tab-tutor form').requestSubmit(); } e.stopPropagation(); });
    initMic(); refreshCtx();
  }

  /* ---- voice questions: speak, the words fill the box and are sent, the answer is read aloud ---- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let mic = null;       // { stop() } while listening
  function wavB64(chunks, rate) {      // mono 16-bit PCM at 16 kHz -> base64 WAV
    let n = 0; chunks.forEach(c => n += c.length); const all = new Float32Array(n); let o = 0; chunks.forEach(c => { all.set(c, o); o += c.length; });
    const k = rate / 16000, len = Math.floor(n / k), buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf), W = (i, t) => { for (let j = 0; j < t.length; j++) v.setUint8(i + j, t.charCodeAt(j)); };
    W(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); W(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); W(36, 'data'); v.setUint32(40, len * 2, true);
    for (let i = 0; i < len; i++) { const a = all[Math.floor(i * k)] || 0, x = Math.max(-1, Math.min(1, a)); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    let bin = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(bin);
  }
  function micUi(on, msg) {
    const b = $('cvMic'), ta = Q('#tab-tutor textarea'); if (b) { b.classList.toggle('rec', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    if (ta) ta.placeholder = on ? LL('Listening... speak now', 'सुन रहा हूँ... बोलिए') : (msg || T('ph'));
  }
  function micDone(text, ok) {
    mic = null; micUi(false); const ta = Q('#tab-tutor textarea');
    if (text && text.trim()) { ta.value = ''; ask(text.trim(), true); } else if (ok !== false) { micUi(false, LL('Did not catch that. Tap the mic and try again.', 'सुनाई नहीं दिया। माइक दबाकर दोबारा बोलिए।')); setTimeout(() => micUi(false), 3500); }
  }
  async function listenRecord() {
    const AC = window.AudioContext || window.webkitAudioContext; let stream, ctx, proc, src, done = false, heard = false, voiced = 0, quiet = 0, t0 = Date.now(); const chunks = [];
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { mic = null; micUi(false, LL('Microphone access was blocked. Allow it in app settings.', 'माइक की अनुमति नहीं मिली। सेटिंग में अनुमति दें।')); return; }
    ctx = new AC(); src = ctx.createMediaStreamSource(stream); proc = ctx.createScriptProcessor(4096, 1, 1); const sink = ctx.createGain(); sink.gain.value = 0;
    const finish = async cancel => {
      if (done) return; done = true; try { proc.disconnect(); src.disconnect(); sink.disconnect(); } catch (e) { /* ignore */ } stream.getTracks().forEach(t => t.stop()); const rate = ctx.sampleRate; try { ctx.close(); } catch (e) { /* ignore */ }
      if (cancel || !heard) { micDone('', true); return; }
      micUi(false, LL('Understanding...', 'समझ रहा हूँ...')); mic = { stop() {} };
      try { const r = await api({ action: 'stt', lang, audio: wavB64(chunks, rate) }); micDone(r.text, true); }
      catch (e) { mic = null; micUi(false, LL('Could not understand the audio: ', 'आवाज़ समझ नहीं सका: ') + e.message); setTimeout(() => micUi(false), 4000); }
    };
    proc.onaudioprocess = ev => {
      if (done) return; const d = new Float32Array(ev.inputBuffer.getChannelData(0)); chunks.push(d); let e = 0; for (let i = 0; i < d.length; i += 8) e += d[i] * d[i]; const rms = Math.sqrt(e / (d.length / 8));
      if (rms > 0.02) { voiced += d.length / ctx.sampleRate; quiet = 0; if (voiced > 0.4) heard = true; } else if (heard) { quiet += d.length / ctx.sampleRate; if (quiet > 1.6) finish(); }
      if (!heard && Date.now() - t0 > 8000) finish(true); if (Date.now() - t0 > 28000) finish();
    };
    src.connect(proc); proc.connect(sink); sink.connect(ctx.destination); mic = { stop() { finish(); } }; micUi(true);
  }
  function listenNative() {      // browsers that have the built-in recogniser (Chrome): free and instant
    const r = new SR(); r.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'; r.interimResults = true; r.maxAlternatives = 1; let txt = '', ended = false;
    r.onresult = ev => { txt = Array.prototype.map.call(ev.results, x => x[0].transcript).join(' '); Q('#tab-tutor textarea').value = txt; };
    r.onerror = ev => { if (ended) return; ended = true; mic = null; micUi(false, ev.error === 'not-allowed' ? LL('Microphone access was blocked.', 'माइक की अनुमति नहीं मिली।') : null); };
    r.onend = () => { if (ended) return; ended = true; micDone(txt, true); };
    mic = { stop() { try { r.stop(); } catch (e) { /* ignore */ } } }; micUi(true); try { r.start(); } catch (e) { mic = null; micUi(false); }
  }
  function initMic() {
    const b = $('cvMic'); if (!b) return;
    if (!SR && !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext))) { b.hidden = true; return; }
    b.onclick = () => { if (mic) { mic.stop(); return; } stopSpeech(); mic = {}; if (SR && !window.VBHSRS_APP) listenNative(); else listenRecord(); };
  }
  window.__voiceAsk = () => { V.tab('tutor'); const b = $('cvMic'); if (b && !mic) b.click(); };
  function chips() { Q('#tab-tutor .tchips').innerHTML = U.sugg[lang === 'hi' ? 1 : 0].map(t => '<button type="button" class="cv-chip" data-act="chip">' + esc(t) + '</button>').join(''); }
  function refreshCtx() { const c = COMP_MAP[st.sel], el = Q('#tab-tutor .cv-ctx'); if (el) el.innerHTML = (c ? '<b>' + esc(c.name.replace(/\s*\(.*$/, '')) + '</b> · ' : '') + esc(COACH_TYPES[st.type].short) + ''; }
  document.addEventListener('coach:select', refreshCtx); document.addEventListener('coach:type', refreshCtx);
  function addMsg(role, text) { const m = document.createElement('div'); m.className = 'tm-' + role; m.innerHTML = role === 'user' ? '<p>' + esc(text) + '</p>' : mdToHtml(text) + '<button class="cv-b sm" data-act="msglisten" title="Listen">' + ico('listen') + '</button>'; const box = Q('#tab-tutor .tmsgs'); box.appendChild(m); box.scrollTop = 1e6; return m; }
  async function ask(q, byVoice) {
    V.tab('tutor'); addMsg('user', q);
    const w = document.createElement('div'); w.className = 'tm-assistant'; w.innerHTML = '<div class="ai-wait"><i></i><i></i><i></i></div>'; const box = Q('#tab-tutor .tmsgs'); box.appendChild(w); box.scrollTop = 1e6;
    const ctx = 'Coach: ' + coachName() + '\n' + (st.sel ? partCtx(st.sel) : '');
    try {
      const r = await api({ action: 'chat', lang, task: 'ask', question: q, context: ctx, history: hist.slice(-8), voice: !!byVoice });
      w.remove(); const am = addMsg('assistant', r.text); if (byVoice) speak(r.text, am.querySelector('[data-act=msglisten]')); hist.push({ role: 'user', content: q }, { role: 'assistant', content: r.text }); hist = hist.slice(-20);
      try { sessionStorage.setItem('cv_chat', JSON.stringify(hist)); } catch (e) { /* ignore */ }
    } catch (e) { w.innerHTML = '<p class="ai-err">' + esc(T('err')) + ': ' + esc(e.message) + '</p>'; }
  }

  /* ============================================================ learn tab: progress, quiz, tour */
  const rnd = n => Math.floor(Math.random() * n), shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  const short = n => n.replace(/\s*\(.*$/, '').trim();
  const LL = (e, h) => lang === 'hi' ? h : e;
  const PRE = () => window.COACH_PRE || {};
  let lastMiss = [], quiz = null, tour = null, qn = +(LS.getItem('cv_qn') || 10) || 10;
  function buildLearnTab() {
    $('tab-learn').innerHTML = '<div class="hd" style="border-left-color:#B45309"><span class="tag" data-notr>' + esc(T('learnTab')).toUpperCase() + '</span><div class="ttl" id="cvProg"></div><div class="lyl"><div class="cv-bar"><i id="cvBar"></i></div></div></div>' +
      '<h4>' + esc(T('tour')) + '</h4><div id="cvTourHost"></div>' +
      '<h4>' + esc(T('quiz')) + '</h4><div id="cvQuiz"></div>' +
      '<h4>' + esc(T('resetL')) + '</h4><button class="cv-b" data-act="learnreset">' + ico('close') + esc(T('resetL')) + '</button>';
    updateLearn();
  }
  function updateLearn() {
    const el = $('cvProg'); if (!el) return; const mine = onThis(), n = mine.filter(c => studied.has(c.id)).length;
    el.textContent = n + ' / ' + mine.length + ' ' + T('progress'); $('cvBar').style.width = Math.round(100 * n / Math.max(1, mine.length)) + '%';
    if (!tour) tourHome(); if (!quiz) quizHome();
  }
  /* quiz (questions built from the viewer's own data, so they work without the API) */
  function mkQuiz() {
    const pool = shuf(onThis()), qs = []; const lay = LAYERS.map(l => l.name), types = Object.keys(COACH_TYPES);
    const names = pool.map(c => short(c.name)); const used = new Set();
    const take = f => { for (const c of pool) { if (used.has(c.id)) continue; const q = f(c); if (q) { used.add(c.id); return q; } } return null; };
    const mc = (stem, stemHi, ans, wrong, id, extra) => { const opts = shuf([ans].concat(shuf(wrong.filter(w => w !== ans)).slice(0, 3))); return Object.assign({ stem: [stem, stemHi], ans, opts, id }, extra || {}); };
    const gens = [
      c => mc('Which layer is "' + short(c.name) + '" in?', '"' + short(c.name) + '" किस layer में है?', lay[c.layer - 1], lay, c.id),
      c => { const s = (c.desc.match(/^[^.]{30,190}\./) || [''])[0].replace(new RegExp(short(c.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), '…'); if (!s) return null; return mc('Which part is described?\n“' + s + '”', 'यह विवरण किस part का है?\n“' + s + '”', short(c.name), names.filter(n => n !== short(c.name)), c.id); },
      c => { if (c.parts.length < 2) return null; const a = short(c.parts[rnd(c.parts.length)]), other = [].concat.apply([], pool.filter(x => x.id !== c.id).map(x => x.parts.map(short))).filter(x => c.parts.map(short).indexOf(x) < 0); return mc('Which of these is a sub-component of "' + short(c.name) + '"?', 'इनमें से कौन "' + short(c.name) + '" का sub-component है?', a, other, c.id); },
      c => { const q = (QTY_BY[c.id] && QTY_BY[c.id][st.type]) || c.qty; if (!q || q.length > 26) return null; const all = COMPONENTS.map(x => x.qty).filter(x => x && x.length <= 26 && x !== q); return mc('How many "' + short(c.name) + '" does a ' + st.type + ' carry?', st.type + ' में "' + short(c.name) + '" कितने होते हैं?', q, all, c.id); },
      c => { const t = types.filter(x => onCoach(c.id, x)); if (t.length !== 1) return null; return mc('Which coach type carries "' + short(c.name) + '"?', '"' + short(c.name) + '" किस coach type में लगा होता है?', COACH_TYPES[t[0]].name, types.map(x => COACH_TYPES[x].name), c.id); }
    ];
    for (let k = 0; qs.length < 6 && k < 40; k++) { const q = take(gens[k % gens.length]); if (q) qs.push(q); }
    return qs;
  }
  /* ---- quiz: questions written ahead of time (pre.js) and fresh ones on request, mixed with questions built from the viewer data ---- */
  const QKIND = { ai: ['Concept', 'अवधारणा'], spot: ['Spot the part', 'part पहचानें'], fact: ['Quick fact', 'त्वरित तथ्य'], fresh: ['New question', 'नया प्रश्न'] };
  const normFact = q => ({ kind: 'fact', id: q.id, stem: q.stem, opts: q.opts.map(o => [o, o]), a: q.opts.indexOf(q.ans), why: null });
  const reorder = q => { const ix = shuf(q.opts.map((_, i) => i)); return Object.assign({}, q, { opts: ix.map(i => q.opts[i]), a: ix.indexOf(q.a) }); };
  function bankQs(n) {
    const P = PRE(), out = [];
    shuf(onThis().filter(c => P[c.id] && P[c.id].q && P[c.id].q.length)).slice(0, n).forEach(c => { const q = P[c.id].q[rnd(P[c.id].q.length)]; out.push(reorder({ kind: 'ai', id: c.id, stem: q.q, opts: q.o, a: q.a, why: q.w })); });
    return out;
  }
  function spotQs(n) {
    const pool = shuf(onThis()), out = [];
    for (const c of pool) {
      if (out.length >= n) break;
      const same = shuf(pool.filter(x => x.id !== c.id && x.layer === c.layer && short(x.name) !== short(c.name))), others = same.length >= 3 ? same : same.concat(shuf(pool.filter(x => x.layer !== c.layer)));
      const names = [short(c.name)].concat(others.slice(0, 3).map(x => short(x.name))); if (new Set(names).size < 4) continue;
      const first = (c.desc.match(/^[^.]+\./) || [c.desc])[0];
      out.push(reorder({ kind: 'spot', id: c.id, stem: ['Which part is highlighted in the 3D view?', '3D view में कौन सा part हाइलाइट है?'], opts: names.map(x => [x, x]), a: 0, why: [first, first] }));
    }
    return out;
  }
  function factQs(n) { const out = [], seen = new Set(); for (let k = 0; k < 4 && out.length < n; k++) mkQuiz().forEach(q => { if (out.length < n && !seen.has(q.stem[0])) { seen.add(q.stem[0]); out.push(normFact(q)); } }); return out; }
  function buildQuiz(n) {
    const hasBank = Object.keys(PRE()).length > 0, nb = hasBank ? Math.round(n * 0.6) : 0, ns = Math.round(n * 0.25), nf = Math.max(0, n - nb - ns);
    const qs = bankQs(nb).concat(spotQs(ns), factQs(nf)); const need = n - qs.length; if (need > 0) qs.push.apply(qs, spotQs(need + 8).filter(q => !qs.some(x => x.id === q.id)).slice(0, need));
    return shuf(qs).slice(0, n);
  }
  async function freshQs(n) {
    const pool = shuf(onThis()).slice(0, 6), ctx = pool.map(c => 'PART_ID: ' + c.id + '\n' + partCtx(c.id)).join('\n---\n');
    const r = await api({ action: 'chat', lang, task: 'quiz', n, context: ctx, nonce: Date.now() });
    const j = JSON.parse(String(r.text).replace(/^[\s\S]*?(\{[\s\S]*\})[^}]*$/, '$1'));
    return (j.qs || []).filter(q => q && q.q && Array.isArray(q.o) && q.o.length === 4 && q.a >= 0 && q.a < 4 && COMP_MAP[q.part]).map(q => reorder({ kind: 'fresh', id: q.part, stem: [q.q, q.q], opts: q.o.map(o => [String(o), String(o)]), a: +q.a, why: q.w ? [q.w, q.w] : null }));
  }
  function quizHome() {
    const h = $('cvQuiz'); if (!h) return; const best = LS.getItem('cv_qbest');
    h.innerHTML = '<p class="t">' + esc(LL('Mixed questions: concepts, spotting the highlighted part in 3D, and quick facts. Every answer comes with a short explanation.', 'मिले-जुले प्रश्न: concepts, 3D में हाइलाइट part पहचानना और त्वरित तथ्य। हर उत्तर के साथ छोटी व्याख्या।')) + '</p>' +
      '<div class="cv-seg">' + [5, 10, 15].map(k => '<button class="cv-b' + (k === qn ? ' on' : '') + '" data-act="qlen" data-n="' + k + '">' + k + '</button>').join('') + '<span class="cv-l">' + esc(LL('questions', 'प्रश्न')) + '</span></div>' +
      '<div class="cv-row"><button class="cv-b pri" data-act="quizstart">' + ico('play') + esc(LL('Start quiz', 'क्विज़ शुरू करें')) + '</button><button class="cv-b" data-act="quizfresh">' + ico('ask') + esc(LL('New questions', 'नए प्रश्न')) + '</button></div>' +
      (best ? '<p class="cv-note">' + esc(LL('Best score', 'सर्वश्रेष्ठ स्कोर')) + ': ' + esc(best) + '</p>' : '');
  }
  function quizShow() {
    if (!quiz) return quizHome(); if (quiz.i >= quiz.qs.length) return quizEnd();
    const host = $('cvQuiz'), q = quiz.qs[quiz.i], L = lang === 'hi' ? 1 : 0;
    if (V.highlight) { if (q.kind === 'spot') { V.preset(TOUR_CAM[COMP_MAP[q.id].layer] || 'iso'); V.highlight([q.id]); } else V.highlight([]); }
    const dots = quiz.qs.map((x, k) => '<i class="' + (k < quiz.i ? (x.right ? 'ok' : 'bad') : k === quiz.i ? 'cur' : '') + '"></i>').join('');
    host.innerHTML = '<div class="cv-q"><div class="cv-dots">' + dots + '</div><div class="cv-qh"><span class="cv-qk">' + esc(QKIND[q.kind][L]) + '</span><span class="cv-qn">' + (quiz.i + 1) + ' / ' + quiz.qs.length + '</span>' +
      (quiz.streak > 1 ? '<span class="cv-streak">' + esc(LL('Streak', 'लगातार')) + ' ' + quiz.streak + '</span>' : '') + '</div><div class="cv-qs">' + esc(q.stem[L]).replace(/\n/g, '<br>') + '</div>' +
      q.opts.map((o, i) => '<button class="cv-opt" data-act="qopt" data-i="' + i + '"><b>' + 'ABCD'[i] + '</b><span>' + esc(o[L]) + '</span></button>').join('') + '<div class="cv-qf"></div></div>';
  }
  function quizPick(i) {
    const q = quiz && quiz.qs[quiz.i]; if (!q || q.done) return; q.done = true; q.right = i === q.a; const L = lang === 'hi' ? 1 : 0, last = quiz.i + 1 >= quiz.qs.length;
    if (q.right) quiz.score++; quiz.streak = q.right ? quiz.streak + 1 : 0; quiz.best = Math.max(quiz.best, quiz.streak);
    QA('.cv-opt', $('cvQuiz')).forEach((o, k) => { o.disabled = true; if (k === q.a) o.classList.add('ok'); else if (k === i) o.classList.add('bad'); });
    const c = COMP_MAP[q.id]; if (q.right && c && !studied.has(c.id)) { studied.add(c.id); saveStudied(); decorateParts(); refreshActions(); const el = $('cvProg'); if (el) { const mine = onThis(); el.textContent = mine.filter(x => studied.has(x.id)).length + ' / ' + mine.length + ' ' + T('progress'); $('cvBar').style.width = Math.round(100 * mine.filter(x => studied.has(x.id)).length / Math.max(1, mine.length)) + '%'; } }
    Q('.cv-qf', $('cvQuiz')).innerHTML = '<div class="' + (q.right ? 'okt' : 'badt') + '">' + (q.right ? esc(LL('Correct', 'सही')) : esc(LL('Not quite. Answer: ', 'सही उत्तर: ')) + esc(q.opts[q.a][L])) + '</div>' +
      (q.why ? '<p class="cv-why">' + esc(q.why[L]) + '</p>' : '<div class="cv-qw"></div>') + '<div class="cv-row">' + (q.why ? '' : '<button class="cv-b" data-act="qwhy">' + esc(T('why')) + '</button>') +
      '<button class="cv-b" data-act="qshow" data-id="' + q.id + '">' + esc(LL('Show in 3D', '3D में दिखाएँ')) + '</button><button class="cv-b pri" data-act="qnext">' + esc(last ? LL('See result', 'परिणाम देखें') : T('next')) + '</button></div>';
  }
  async function quizWhy() {
    const q = quiz.qs[quiz.i], host = Q('.cv-qw', $('cvQuiz')); if (!host) return; host.innerHTML = '<div class="ai-wait"><i></i><i></i><i></i></div>';
    try { const t = await chat({ task: 'why', question: q.stem[0], answer: q.opts[q.a][0], chosen: q.opts[q.pick === undefined ? q.a : q.pick][0], context: partCtx(q.id) }); host.innerHTML = '<div class="ai-b">' + mdToHtml(t) + '</div>'; } catch (e) { host.innerHTML = '<p class="ai-err">' + esc(T('err')) + '</p>'; }
  }
  function quizEnd() {
    const host = $('cvQuiz'), n = quiz.qs.length, pct = Math.round(100 * quiz.score / n), miss = quiz.qs.filter(q => !q.right), L = lang === 'hi' ? 1 : 0;
    if (V.highlight) V.highlight([]);
    const prev = LS.getItem('cv_qbestp'); if (!prev || pct > +prev) { LS.setItem('cv_qbestp', String(pct)); LS.setItem('cv_qbest', quiz.score + ' / ' + n); }
    lastMiss = miss.slice(); const by = {}; quiz.qs.forEach(q => { const l = COMP_MAP[q.id].layer; (by[l] = by[l] || [0, 0])[1]++; if (q.right) by[l][0]++; });
    const msg = pct >= 90 ? LL('Excellent. You know this coach well.', 'बहुत बढ़िया। आप इस coach को अच्छी तरह जानते हैं।') : pct >= 70 ? LL('Good work. Review the parts below.', 'अच्छा काम। नीचे दिए parts दोहराएँ।') : pct >= 40 ? LL('Getting there. Study the parts below and try again.', 'सही दिशा में हैं। नीचे दिए parts पढ़कर फिर कोशिश करें।') : LL('Take the guided tour first, then try again.', 'पहले गाइडेड टूर करें, फिर कोशिश करें।');
    host.innerHTML = '<div class="cv-score"><div class="cv-big">' + quiz.score + ' / ' + n + '</div><div class="cv-bar"><i style="width:' + pct + '%"></i></div><p>' + esc(msg) + (quiz.best > 1 ? ' ' + esc(LL('Longest streak', 'सबसे लंबी लगातार श्रृंखला')) + ': ' + quiz.best + '.' : '') + '</p></div>' +
      '<div class="cv-lay">' + Object.keys(by).map(l => '<div><span>' + esc(LAYERS[l - 1].name) + '</span><b>' + by[l][0] + ' / ' + by[l][1] + '</b></div>').join('') + '</div>' +
      (miss.length ? '<h4>' + esc(LL('Review these parts', 'इन parts को दोहराएँ')) + '</h4><div class="cv-chips">' + Array.from(new Set(miss.map(q => q.id))).map(id => '<button class="cv-chip" data-act="qstudy" data-id="' + id + '">' + esc(short(COMP_MAP[id].name)) + '</button>').join('') + '</div>' : '') +
      '<div class="cv-row">' + (miss.length ? '<button class="cv-b pri" data-act="qretry">' + esc(LL('Retry missed', 'छूटे प्रश्न फिर से')) + '</button>' : '') + '<button class="cv-b' + (miss.length ? '' : ' pri') + '" data-act="quizstart">' + esc(LL('New quiz', 'नया क्विज़')) + '</button><button class="cv-b" data-act="quizfresh">' + esc(LL('New questions', 'नए प्रश्न')) + '</button></div>';
    quiz = null;
  }
  async function quizFresh() {
    const host = $('cvQuiz'); host.innerHTML = '<div class="ai-wait"><i></i><i></i><i></i> <span>' + esc(LL('Writing new questions...', 'नए प्रश्न लिखे जा रहे हैं...')) + '</span></div>';
    let qs = []; try { qs = await freshQs(Math.min(qn, 6)); } catch (e) { qs = []; }
    if (!qs.length) { toast(LL('New questions are not available right now. Using the standard set.', 'नए प्रश्न अभी उपलब्ध नहीं हैं। सामान्य सेट इस्तेमाल हो रहा है।'), 4000); qs = buildQuiz(qn); }
    else qs = shuf(qs.concat(spotQs(Math.max(0, qn - qs.length)))).slice(0, qn);
    quiz = { qs, i: 0, score: 0, streak: 0, best: 0 }; quizShow();
  }
  document.addEventListener('keydown', e => {
    if (!quiz || /INPUT|TEXTAREA|SELECT/.test((e.target.tagName || ''))) return; const q = quiz.qs[quiz.i]; if (!q) return;
    if (!q.done && /^[1-4]$/.test(e.key) && q.opts[+e.key - 1]) quizPick(+e.key - 1);
  });
  /* guided tour: lives in the right-hand panel (Learn tab), so it never covers the 3D view */
  const TOUR_CAM = { 1: 'roof', 2: 'side', 3: 'interior', 4: 'under', 5: 'bogie' };
  function tourList(all) {
    const per = {}; onThis().forEach(c => { (per[c.layer] = per[c.layer] || []).push(c); });
    if (all) return LAYERS.reduce((a, l) => a.concat(per[l.id] || []), []).map(c => c.id);
    return [1, 2, 3, 4, 5].reduce((a, l) => a.concat((per[l] || []).slice().sort((x, y) => (x.conf === 'S' ? 0 : 1) - (y.conf === 'S' ? 0 : 1)).slice(0, 3)), []).map(c => c.id);
  }
  function tourHome() {
    const h = $('cvTourHost'); if (!h) return; const n = onThis().length;
    h.innerHTML = '<p class="t">' + esc(LL('The camera visits each part, highlights it and reads a short note about it. Voice is optional.', 'कैमरा हर part पर जाकर उसे हाइलाइट करता है और उसका छोटा विवरण देता है। आवाज़ वैकल्पिक है।')) + '</p>' +
      '<div class="cv-row"><button class="cv-b pri" data-act="tourstart" data-m="key">' + ico('tour') + esc(LL('Quick tour (15 key parts)', 'क्विक टूर (15 मुख्य parts)')) + '</button><button class="cv-b" data-act="tourstart" data-m="all">' + ico('tour') + esc(LL('Full lesson (all ' + n + ' parts)', 'पूरा पाठ (सभी ' + n + ' parts)')) + '</button></div>';
  }
  function tourBar() { let b = $('cvTour'); if (!b) { const h = $('cvTourHost'); h.innerHTML = '<div id="cvTour" class="tour-card"></div>'; b = $('cvTour'); } return b; }
  function tourStop() { if (tour) { tour.on = false; tour.run++; } tour = null; stopSpeech(); if (V.highlight) V.highlight([]); tourHome(); }
  const narr = id => { const c = COMP_MAP[id]; return chat({ task: 'narrate', title: c.name, coach: coachName(), context: partCtx(id) }); };
  async function tourGo(i) {
    if (!tour) return; tour.i = Math.max(0, Math.min(tour.list.length - 1, i)); const my = ++tour.run, id = tour.list[tour.i], c = COMP_MAP[id], b = tourBar(); stopSpeech();
    V.preset(TOUR_CAM[c.layer] || 'iso'); V.select(id, false); if (V.focus) V.focus(id);
    const pre = PRE()[id], key = lang === 'hi' ? 'hi' : 'en', ready = pre && pre.n && pre.n[key] ? String(pre.n[key]) : '', pct = Math.round(100 * (tour.i + 1) / tour.list.length);
    b.innerHTML = '<div class="tb-h"><b>' + esc(T('step')) + ' ' + (tour.i + 1) + ' / ' + tour.list.length + '</b><span>' + esc(LAYERS[c.layer - 1].name) + '</span><button class="cv-b" data-act="tourstop" title="' + esc(LL('End', 'समाप्त')) + '">' + ico('close') + '</button></div>' +
      '<div class="tb-bar"><i style="width:' + pct + '%"></i></div><div class="tb-name">' + esc(short(c.name)) + '</div><div class="tb-code">' + esc(c.code) + '</div>' +
      (ready ? '<div class="tb-t">' + esc(ready) + '</div>' : '<div class="tb-t ai-wait"><i></i><i></i><i></i></div>') +
      '<div class="tb-c"><button class="cv-b" data-act="tourprev">' + ico('prev') + esc(T('prev')) + '</button><button class="cv-b" data-act="tourplay">' + (tour.on ? ico('pause') + esc(T('pause')) : ico('play') + esc(T('play'))) + '</button><button class="cv-b" data-act="tournext">' + esc(T('next')) + ico('next') + '</button></div>' +
      '<label class="tb-v"><input type="checkbox" id="tourVoice"' + (tour.voice ? ' checked' : '') + '> ' + esc(T('auto')) + '</label>';
    $('tourVoice').onchange = e => { tour.voice = e.target.checked; };
    let text = ready; if (!text) { try { text = await narr(id); } catch (e) { text = (lang === 'hi' && Q('#tab-inspect p.t') ? Q('#tab-inspect p.t').textContent : c.desc).split(/(?<=[.।])\s/).slice(0, 2).join(' '); } }
    if (!tour || tour.run !== my) return; text = String(text).replace(/[#*`]+/g, '').replace(/\s*\n\s*/g, ' ').trim(); const tt = Q('.tb-t', b); tt.className = 'tb-t'; tt.textContent = text;
    if (tour.on) {
      const nxt = () => { if (tour && tour.run === my && tour.on) { if (tour.i + 1 < tour.list.length) tourGo(tour.i + 1); else { tour.on = false; tourGo(tour.i); } } };
      const later = tour.list[tour.i + 1]; if (later && !(PRE()[later] && PRE()[later].n)) narr(later).catch(() => {});   // fetch the next note while this one is read
      if (tour.voice) { const done = await speak(text, null); if (tour && tour.run === my && tour.on) setTimeout(nxt, done ? 1200 : 2500); }   // if the voice fails the tour still moves on
      else setTimeout(nxt, Math.max(6000, text.length * 55));
    }
  }

  /* ============================================================ panels: collapsible left dock, wider + resizable right panel */
  function sideWidth(off) { const k = LS.getItem('cv_sidew_' + (off ? 'off' : 'on')); const w = +k; if (w >= 320) return Math.min(w, window.innerWidth * 0.72); return off ? Math.max(480, Math.min(640, Math.round(window.innerWidth * 0.38))) : 410; }
  function applyWidth() { document.body.style.setProperty('--sidew', sideWidth(document.body.classList.contains('dockoff')) + 'px'); }
  function setDock(off) {
    document.body.classList.toggle('dockoff', off); LS.setItem('cv_dockoff', off ? '1' : '0'); applyWidth();
    const b = Q('.cv-dockbtn'); if (b) b.title = T('hideCtl'); const r = Q('.cv-rail [data-act=dock]'); if (r) r.title = T('showCtl');
  }
  function buildPanels() {
    const dock = $('dock'), stage = $('stage');
    const hide = document.createElement('button'); hide.className = 'rvd cv-dockbtn'; hide.dataset.act = 'dock'; hide.textContent = '«'; hide.title = T('hideCtl'); dock.insertBefore(hide, dock.firstChild);
    const rail = document.createElement('div'); rail.className = 'rvd cv-rail'; rail.innerHTML = '<button data-act="dock" title="' + esc(T('showCtl')) + '">' + ico('menu') + '</button>' + (AI ? '<button data-act="tourstart" title="' + esc(T('tour')) + '">' + ico('tour') + '</button><button data-act="tutorgo" title="' + esc(T('tutorTab')) + '">' + ico('ask') + '</button>' : ''); stage.appendChild(rail);
    const side = $('side'), rs = document.createElement('div'); rs.className = 'rvd cv-resize'; rs.title = 'Drag to resize'; side.appendChild(rs);
    let drag = false; rs.addEventListener('pointerdown', e => { drag = true; rs.setPointerCapture(e.pointerId); document.body.classList.add('resizing'); });
    rs.addEventListener('pointermove', e => { if (!drag) return; const w = Math.max(340, Math.min(window.innerWidth * 0.72, window.innerWidth - e.clientX)); document.body.style.setProperty('--sidew', Math.round(w) + 'px'); });
    rs.addEventListener('pointerup', () => { drag = false; document.body.classList.remove('resizing'); const w = parseInt(getComputedStyle(document.body).getPropertyValue('--sidew'), 10); if (w) LS.setItem('cv_sidew_' + (document.body.classList.contains('dockoff') ? 'off' : 'on'), w); });
    rs.addEventListener('dblclick', () => { LS.setItem('cv_sidew_' + (document.body.classList.contains('dockoff') ? 'off' : 'on'), ''); applyWidth(); });
    setDock(LS.getItem('cv_dockoff') === '1'); window.addEventListener('resize', applyWidth);
  }

  /* ============================================================ language */
  function langSwitch() {
    const nav = Q('.topnav'); if (!nav) return; const d = document.createElement('div'); d.className = 'rvd cv-lang'; d.setAttribute('role', 'group');
    d.innerHTML = '<button data-act="lang" data-l="en" aria-label="English">EN</button><button data-act="lang" data-l="hi" aria-label="हिंदी">हिं</button>'; nav.appendChild(d);
  }
  function setLang(l) {
    l = l === 'hi' ? 'hi' : 'en'; if (l === lang && textOrig.size + doneBlocks.size) return; lang = l; LS.setItem('cv_lang', lang); creditsOut = false; document.documentElement.lang = lang; document.documentElement.classList.toggle('hi', lang === 'hi'); stopSpeech();
    refreshLabels();
    if (lang === 'hi') { apiDown = false; l1(document.body); schedulePass(0); } else { l1Revert(); revertBlocks(); setProg(null); }
  }
  function refreshLabels() {
    QA('[data-u]').forEach(n => { const k = n.dataset.u; if (!U[k]) return; const lb = n.querySelector(".lb"); if (lb) { if (!n.classList.contains("on") || !/stop/i.test(lb.textContent)) lb.textContent = T(k); } else n.textContent = T(k); });
    QA('[data-u2]').forEach(n => { n.textContent = T(n.dataset.u2); });
    QA('.cv-lang [data-l]').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === lang ? 'true' : 'false'));
    const ta = Q('#tab-tutor textarea'); if (ta) ta.placeholder = T('ph'); if ($('tab-tutor')) chips(); if ($('tab-learn')) { buildLearnTab(); if (quiz && quiz.qs) quizShow(); } if ($('tab-fault')) buildFaultTab();
    refreshActions(); const h = Q('.cv-dockbtn'); if (h) h.title = T('hideCtl'); QA('.ai-f').forEach(f => { f.textContent = T('aiNote'); });
  }

  /* ============================================================ events */
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act, bx = b.closest('.ai-box');
    switch (act) {
      case 'lang': setLang(b.dataset.l); break;
      case 'dock': setDock(!document.body.classList.contains('dockoff')); break;
      case 'listenpart': speak(inspectorText(), b); break;
      case 'deep': { const c = COMP_MAP[st.sel]; if (c) { const ps = $('tab-inspect'); makeBox(Q('.cv-actions', ps), 'deep', T('deep') + ' - ' + short(c.name), { task: 'part', title: c.name, coach: coachName(), context: partCtx(c.id) }, { depth: true }); markStudied(c.id, true); } break; }
      case 'askpart': { const c = COMP_MAP[st.sel]; if (c) ask(lang === 'hi' ? '"' + short(c.name) + '" के बारे में बताइए: यह क्या करता है और डिपो में इसका ध्यान कैसे रखें?' : 'Tell me about "' + short(c.name) + '": what it does and how the depot looks after it.'); break; }
      case 'studiedtog': markStudied(st.sel, !studied.has(st.sel)); break;
      case 'gotype': V.setCoach(b.dataset.t); break;
      case 'gopart': V.select(b.dataset.id, true); break;
      case 'fpick': fQ = ''; showFault(b.dataset.id, [], ''); break;
      case 'fshow': V.select(b.dataset.id, false); break;
      case 'fclear': fSel = null; fQ = ''; V.highlight([]); buildFaultTab(); break;
      case 'fprint': printFault(); break;
      case 'fask': { const f = FAULTS.find(x => x.id === fSel); ask(f ? (lang === 'hi' ? 'लक्षण: "' + f.hi + '" (' + coachName() + ')। कौन से parts कारण हो सकते हैं और सबसे पहले क्या जाँचूँ?' : 'Symptom: "' + f.en + '" on ' + coachName() + '. Which parts could cause it and what should I check first?') : b.dataset.q); break; }
      case 'printcard': printCard(st.sel); break;
      case 'depth': if (bx) { bx.__depth = b.dataset.d; markDepth(bx); runBox(bx); } break;
      case 'regen': if (bx) runBox(bx, true); break;
      case 'boxclose': if (bx) bx.remove(); break;
      case 'boxlisten': if (bx && bx.__text) speak(bx.__text, b); break;
      case 'chip': ask(b.textContent); break;
      case 'tutorgo': V.tab('tutor'); if (document.body.classList.contains('noside')) document.body.classList.remove('noside'); break;
      case 'msglisten': speak(b.parentElement.textContent, b); break;
      case 'learnreset': { if (!window.confirm(T('resetAsk'))) break; tourStop(); quiz = null; studied = new Set(); try { LS.removeItem('cv_studied'); LS.removeItem('cv_qbest'); LS.removeItem('cv_qbestp'); } catch (e) { /* ignore */ } if (V.highlight) V.highlight([]); decorateParts(); refreshActions(); updateLearn(); toast(T('resetDone'), 3000); break; }
      case 'qlen': qn = +b.dataset.n || 10; LS.setItem('cv_qn', String(qn)); quizHome(); break;
      case 'quizstart': quiz = { qs: buildQuiz(qn), i: 0, score: 0, streak: 0, best: 0 }; quizShow(); break;
      case 'quizfresh': quizFresh(); break;
      case 'qopt': quizPick(+b.dataset.i); break;
      case 'qnext': if (quiz) { quiz.i++; quizShow(); } break;
      case 'qwhy': quizWhy(); break;
      case 'qshow': V.select(b.dataset.id, false); if (V.focus) V.focus(b.dataset.id); break;
      case 'qstudy': V.select(b.dataset.id, true); if (V.focus) V.focus(b.dataset.id); break;
      case 'qretry': { const miss = lastMiss; if (miss && miss.length) { quiz = { qs: miss.map(q => reorder(Object.assign({}, q, { done: false, right: undefined, pick: undefined }))), i: 0, score: 0, streak: 0, best: 0 }; quizShow(); } break; }
      case 'tourstart': { document.body.classList.remove('noside'); V.tab('learn'); tour = { list: tourList(b.dataset.m === 'all'), i: 0, on: true, run: 0, voice: false }; tourGo(0); break; }
      case 'tourstop': tourStop(); break;
      case 'tourprev': if (tour) { tour.on = false; tourGo(tour.i - 1); } break;
      case 'tournext': if (tour) { tour.on = false; tourGo(tour.i + 1); } break;
      case 'tourplay': if (tour) { tour.on = !tour.on; tourGo(tour.i); } break;
      case 'selask': { const t = b.__t; b.style.display = 'none'; if (t) ask((lang === 'hi' ? 'इसे समझाइए: ' : 'Explain this: ') + t.slice(0, 500)); break; }
    }
  });
  let selBtn;
  document.addEventListener('mouseup', () => setTimeout(() => {
    const s = window.getSelection(), t = s ? s.toString().trim() : ''; if (!selBtn) { selBtn = document.createElement('button'); selBtn.className = 'rvd cv-b pri cv-sel'; selBtn.dataset.act = 'selask'; document.body.appendChild(selBtn); }
    const p = s && s.anchorNode && (s.anchorNode.parentElement || null);
    if (!(t.length > 15 && t.length < 1200 && p && p.closest('#side .tbody') && !p.closest('.rvd'))) { selBtn.style.display = 'none'; return; }
    const r = s.getRangeAt(0).getBoundingClientRect(); selBtn.innerHTML = ico('ask') + '<span class="lb">' + esc(T('selExp')) + '</span>'; selBtn.style.display = 'block'; selBtn.style.left = Math.max(8, Math.min(window.innerWidth - 220, r.left)) + 'px'; selBtn.style.top = (r.bottom + 6) + 'px'; selBtn.__t = t;
  }, 10));
  document.addEventListener('keydown', e => {
    const t = e.target, typing = t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'checkbox' && t.type !== 'range';
    if (e.key === '[' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) setDock(!document.body.classList.contains('dockoff'));
    else if (e.key === 'Escape') { stopSpeech(); if (tour) tourStop(); }
  });

  /* ============================================================ one-time Hindi pack generator (?pregen=1): translates every part on every coach type, then downloads hi.js */
  async function pregen() {
    const b = Q('.cv-pregen'); b.disabled = true; const saved = st.type, savedSel = st.sel, strs = []; PROTECT = PROTECT || buildGlossary();
    const types = Object.keys(COACH_TYPES), seen = new Set();
    for (const t of types) for (const c of COMPONENTS) { if (!onCoach(c.id, t)) continue; st.type = t; V.select(c.id, false); pending('#tab-inspect').forEach(x => strs.push(x.s)); }
    st.type = saved; V.select(savedSel, false); pending('#tab-train,#tab-specs').forEach(x => strs.push(x.s));
    const uniq = Array.from(new Set(strs)).filter(s => cache[s] == null); b.textContent = uniq.length + ' strings to translate…';
    await fill(uniq, p => { b.textContent = 'Translating… ' + Math.round(p * 100) + '%'; });
    const out = {}; Object.keys(cache).forEach(k => { out[k] = cache[k]; });
    const blob = new Blob(['/* Pre-translated Hindi. Maps tokenised English block -> Hindi. */\nwindow.COACH_HI = ' + JSON.stringify(out) + ';\n'], { type: 'text/javascript' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'hi.js'; a.click(); b.textContent = 'Done: ' + Object.keys(out).length + ' entries saved as hi.js'; b.disabled = false;
  }

  /* ============================================================ fault finder + printable part card */
  Object.assign(U, {
    faultTab: ['Faults', 'खराबी'], faultTitle: ['Fault finder', 'खराबी खोजक'], faultHelp: ['What is wrong? Search, or pick from the list.', 'क्या खराबी है? खोजें, या सूची से चुनें।'],
    backL: ['All symptoms', 'सभी लक्षण'], runL: ['While running (RNCC handout)', 'चलती गाड़ी में (RNCC handout)'],
    faultPh: ['e.g. bogie vibration, AC not cooling', 'जैसे bogie vibration, AC not cooling'], find: ['Find', 'खोजें'], noMatch: ['No matching symptom. Pick one below or ask the tutor.', 'कोई मेल खाता लक्षण नहीं मिला। नीचे से चुनें या ट्यूटर से पूछें।'],
    alsoQ: ['Also possible:', 'यह भी हो सकता है:'], likelyParts: ['Likely parts (most likely first)', 'संभावित parts (सबसे संभावित पहले)'], firstChecks: ['First checks', 'पहले ये जाँचें'], safetyL: ['Safety', 'सुरक्षा'],
    clearHl: ['Clear highlight', 'highlight हटाएँ'], printList: ['Print checklist', 'सूची प्रिंट करें'], notFitted: ['part(s) of this list are not fitted on this coach type.', 'इस सूची के part(s) इस coach type में नहीं लगे हैं।'],
    faultNote: ['Guidance to point you at the right area. It does not replace the maintenance manual. The documents describe the Medha-propulsion chair car: confirm your set matches.', 'सही हिस्से तक पहुँचने के लिए मार्गदर्शन। यह maintenance manual का विकल्प नहीं है। दस्तावेज़ Medha-propulsion chair car के हैं: अपने set से मिलान करें।'],
    whyL: ['Why it happens', 'यह क्यों होता है'], whereL: ['Where', 'कहाँ'], gapL: ['Not found in the documents', 'दस्तावेज़ों में नहीं मिला'], codesL: ['Related Medha fault codes', 'संबंधित Medha fault code'], codeL: ['Medha code', 'Medha code'], srcL: ['Source', 'स्रोत'],
    codeNote: ['From the Medha IM-430 troubleshooting manual, TCMS chapter. Confirm against the manual for your set.', 'Medha IM-430 troubleshooting manual (TCMS अध्याय) से। अपने set के manual से मिलान करें।'],
    basisDoc: ['Based on IRCAMTECH and Medha documents', 'IRCAMTECH और Medha दस्तावेज़ों पर आधारित'], basisPart: ['Partly documented. Gaps are general guidance', 'आंशिक रूप से दस्तावेज़ित। बाकी सामान्य मार्गदर्शन'], basisGen: ['General guidance. No Vande Bharat document found', 'सामान्य मार्गदर्शन। Vande Bharat का दस्तावेज़ नहीं मिला'],
    printcard: ['Print card', 'कार्ड प्रिंट'], cardWait: ['Preparing the card…', 'कार्ड तैयार हो रहा है…']
  });
  const FAULTS = window.FAULTS || [], FSAFE = window.FAULT_SAFE || {}, li = a => a[lang === 'hi' ? 1 : 0];
  let fSel = null, fQ = '';
  function faultFind(q) {
    q = q.toLowerCase();
    return FAULTS.map(f => { let s = 0; f.kw.forEach(k => { if (q.includes(k.toLowerCase())) s += 2 + k.split(' ').length; }); (f.en + ' ' + f.hi).toLowerCase().split(/[^a-z0-9\u0900-\u097F]+/).forEach(w => { if (w.length > 3 && q.includes(w)) s += 1; }); return { f, s }; })
      .filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.f);
  }
  const fname = f => f[lang === 'hi' ? 'hi' : 'en'];
  const FGROUPS = [[['Brake and air', 'Brake और air'], ['brk_rel', 'brk_app', 'air']], [['Power', 'Power'], ['pan', 'trac', 'aux', 'batt']], [['Bogie and wheels', 'Bogie और wheel'], ['vib', 'noise', 'hotbox', 'wheel', 'height']],
    [['Coach and saloon', 'Coach और saloon'], ['door', 'ac', 'water', 'coup', 'fire']], [['Cab and information', 'Cab और information'], ['lamp', 'pis']]];
  const faultList = () => { const used = FGROUPS.reduce((a, g) => a.concat(g[1]), []), rest = FAULTS.filter(f => !used.includes(f.id)).map(f => f.id);
    return FGROUPS.concat(rest.length ? [[['Other', 'अन्य'], rest]] : []).map(g => '<h5 class="cv-fg">' + esc(li(g[0])) + '</h5><div class="cv-fl">' + g[1].map(id => FAULTS.find(f => f.id === id)).filter(Boolean).map(f => '<button type="button" data-act="fpick" data-id="' + f.id + '">' + esc(fname(f)) + '</button>').join('') + '</div>').join(''); };
  const faultView = detail => { const l = $('cvFpick'), h = $('cvFhelp'); if (l) l.hidden = detail; if (h) h.hidden = detail; };
  const BACK = () => '<button type="button" class="cv-back" data-act="fclear">‹ ' + esc(T('backL')) + '</button>';
  function buildFaultTab() {
    const el = $('tab-fault'); if (!el) return;
    el.innerHTML = '<div class="hd" style="border-left-color:#B42318"><span class="tag" data-notr>' + esc(T('faultTab')).toUpperCase() + '</span><div class="ttl">' + esc(T('faultTitle')) + '</div></div>' +
      '<form class="cv-ff"><input type="text" maxlength="120" placeholder="' + esc(T('faultPh')) + '" value="' + esc(fQ) + '"><button class="cv-b pri" type="submit">' + esc(T('find')) + '</button></form>' +
      '<p class="t" id="cvFhelp">' + esc(T('faultHelp')) + '</p><div id="cvFres"></div><div id="cvFpick">' + faultList() + '</div>';
    const inp = Q('input', el); inp.addEventListener('keydown', e => e.stopPropagation());
    Q('form', el).addEventListener('submit', e => { e.preventDefault(); fQ = inp.value.trim(); if (!fQ) return; const cd = faultCodeFind(fQ); if (cd) { showCode(cd, fQ.match(/\b\d{1,5}\b/)[0]); return; } const r = faultFind(fQ); showFault(r[0] ? r[0].id : null, r.slice(1, 4), fQ); });
    if (fSel) showFault(fSel, [], fQ, true);
  }
  const CODES = window.FAULT_CODES || [], SRC = window.FAULT_SRC || {};
  const faultCodeFind = q => { const m = q.match(/\b\d{1,5}\b/); if (!m) return null; const n = +m[0]; return CODES.find(x => x.c.indexOf(n) >= 0) || null; };
  const codeStr = c => c.length > 6 ? c[0] + ' to ' + c[c.length - 1] : c.join(', ');
  const BASIS = { doc: 'basisDoc', part: 'basisPart', gen: 'basisGen' };
  function showCode(cd, n) {
    const res = $('cvFres'); if (!res) return; fSel = null; V.highlight([]); faultView(true);
    const f = FAULTS.find(x => x.id === cd.sym);
    res.innerHTML = BACK() + '<h4 class="cv-ft">' + esc(T('codeL')) + ' ' + n + '</h4><p class="t"><b>' + esc(lang === 'hi' ? cd.hi : cd.en) + '</b></p><h5 class="cv-fg">' + esc(T('firstChecks')) + '</h5><p class="t">' + esc(li(cd.ac)) + '</p>' +
      (f ? '<button class="cv-b" data-act="fpick" data-id="' + f.id + '">' + esc(fname(f)) + '</button>' : '') + '<p class="t cv-fnote">' + esc(T('codeNote')) + '</p>';
  }
  function showFault(id, alts, q, keep) {
    fSel = id; const res = $('cvFres'); if (!res) return;
    if (!id) { V.highlight([]); faultView(false); res.innerHTML = '<p class="t">' + esc(T('noMatch')) + '</p>' + (q ? '<button class="cv-b" data-act="fask" data-q="' + esc(q) + '">' + ico('ask') + esc(T('ask')) + '</button>' : ''); return; }
    const f = FAULTS.find(x => x.id === id); if (!f) return;
    const all = f.parts.filter(p => COMP_MAP[p]), ids = all.filter(p => onCoach(p, st.type));
    faultView(true); V.highlight(ids); if (!keep && ids[0]) V.preset(TOUR_CAM[COMP_MAP[ids[0]].layer] || 'iso');
    const cds = CODES.filter(x => x.sym === id), steps = (list, cls) => '<ol class="cv-steps ' + cls + '">' + list.map(c => '<li>' + esc(li(c)) + '</li>').join('') + '</ol>';
    const run = f.chk.filter(c => c[2]), chk = f.chk.filter(c => !c[2]), fold = (title, body, n) => '<details class="cv-fold"><summary>' + esc(title) + (n ? ' <small>' + n + '</small>' : '') + '</summary>' + body + '</details>';
    res.innerHTML = BACK() + '<h4 class="cv-ft">' + esc(fname(f)) + '</h4>' +
      (alts && alts.length ? '<div class="cv-also"><span>' + esc(T('alsoQ')) + '</span>' + alts.map(a => '<button type="button" data-act="fpick" data-id="' + a.id + '">' + esc(fname(a)) + '</button>').join('') + '</div>' : '') +
      '<div class="cv-safe"><b>' + esc(T('safetyL')) + '</b>' + esc(li(FSAFE[f.safe] || FSAFE.gen)) + '</div>' +
      (run.length ? '<h5 class="cv-fg">' + esc(T('runL')) + '</h5>' + steps(run, 'run') : '') +
      '<h5 class="cv-fg">' + esc(T('firstChecks')) + '</h5>' + steps(chk, '') +
      '<h5 class="cv-fg">' + esc(T('likelyParts')) + '</h5><div class="cv-parts">' + ids.map((p, k) => '<button type="button" data-act="fshow" data-id="' + p + '" title="' + esc(COMP_MAP[p].code) + '"><b>' + (k + 1) + '</b>' + esc(short(COMP_MAP[p].name)) + '</button>').join('') + '</div>' +
      (all.length > ids.length ? '<p class="t cv-fnote">' + (all.length - ids.length) + ' ' + esc(T('notFitted')) + '</p>' : '') +
      fold(T('whyL'), (f.where ? '<p class="t"><b>' + esc(T('whereL')) + '.</b> ' + esc(li(f.where)) + '</p>' : '') + '<ul>' + f.why.map(c => '<li>' + esc(li(c)) + '</li>').join('') + '</ul>') +
      (cds.length ? fold(T('codesL'), '<ul class="cv-codes">' + cds.map(x => '<li><b>' + esc(codeStr(x.c)) + '</b> ' + esc(lang === 'hi' ? x.hi : x.en) + '</li>').join('') + '</ul>', cds.length) : '') +
      (f.note ? fold(T('gapL'), '<p class="t">' + esc(li(f.note)) + '</p>') : '') +
      '<div class="cv-row"><button class="cv-b" data-act="fprint">' + ico('print') + esc(T('printList')) + '</button><button class="cv-b" data-act="fask" data-q="' + esc(fname(f)) + '">' + ico('ask') + esc(T('ask')) + '</button></div>' +
      '<p class="t cv-fnote">' + esc(T('faultNote')) + '</p>';
    const tab = $('tab-fault'); if (!keep && tab) { let p = tab; while (p && p.scrollHeight <= p.clientHeight) p = p.parentElement; if (p) p.scrollTop = 0; }
  }
  function printDoc(html) {
    let p = $('cvPrint'); if (!p) { p = document.createElement('div'); p.id = 'cvPrint'; p.className = 'rvd'; document.body.appendChild(p); }
    p.innerHTML = html; setTimeout(() => window.print(), 120);
  }
  const PHEAD = '<div class="pc-top"><img class="pc-logo" src="images/indian-railways-logo.png" alt=""><div class="pc-org"><b>Rajendra Nagar Coaching Complex, Patna</b><span>Danapur Division, East Central Railway</span></div><div class="pc-date">Vande Bharat (Train 18)<br>' + new Date().toLocaleDateString('en-GB') + '</div></div>';
  function printFault() {
    const f = FAULTS.find(x => x.id === fSel); if (!f) return; const ids = f.parts.filter(p => COMP_MAP[p] && onCoach(p, st.type));
    const col = l => '<div class="pc-col"><h3>' + esc(f[l]) + '</h3><h4>' + (l === 'hi' ? 'संभावित parts' : 'Likely parts') + '</h4><ol>' + ids.map(p => '<li>' + esc(short(COMP_MAP[p].name)) + ' <small>(' + esc(COMP_MAP[p].code) + ')</small></li>').join('') + '</ol>' +
      '<h4>' + (l === 'hi' ? 'पहले ये जाँचें' : 'First checks') + '</h4><ol>' + f.chk.map(c => '<li>' + esc(c[l === 'hi' ? 1 : 0]) + '</li>').join('') + '</ol><h4>' + (l === 'hi' ? 'सुरक्षा' : 'Safety') + '</h4><p>' + esc((FSAFE[f.safe] || FSAFE.gen)[l === 'hi' ? 1 : 0]) + '</p></div>';
    printDoc(PHEAD + '<h2>Fault checklist · खराबी जाँच सूची</h2><div class="pc-cols">' + col('en') + col('hi') + '</div><p class="pc-foot">Guidance only. It does not replace the maintenance manual. · केवल मार्गदर्शन; maintenance manual का विकल्प नहीं।</p><div class="pc-sign">Checked by / जाँचकर्ता: ______________ &nbsp; Coach: ____________ &nbsp; Date / दिनांक: ________</div>');
  }
  /* part card: written text when available (cached on the server), otherwise a general checklist from the viewer data */
  const CARD_LBL = { en: ['Purpose', 'What to check', 'How often', 'Safety points'], hi: ['उद्देश्य', 'क्या जाँचें', 'कितनी बार', 'सुरक्षा बिंदु'] };
  const LCHK = {
    1: [['Look for cracks, loose fittings, damaged cables and insulators.', 'Check for water entry and blocked inlets or filters.', 'Check earthing and bonding connections are tight.'], ['दरार, ढीली fitting, क्षतिग्रस्त cable और insulator देखें।', 'पानी घुसने और बंद inlet या filter की जाँच करें।', 'Earthing और bonding connection कसे हुए हैं या नहीं देखें।']],
    2: [['Look for dents, cracks, corrosion and loose panels or fasteners.', 'Check seals, gaskets and fittings for damage and leakage.', 'Check lamps, markings and displays are intact.'], ['Dent, दरार, जंग और ढीले panel या fastener देखें।', 'Seal, gasket और fitting में क्षति व रिसाव देखें।', 'Lamp, markings और display सही हैं या नहीं देखें।']],
    3: [['Check fittings, seats, racks and handrails are secure and undamaged.', 'Check lights, displays and emergency equipment work.', 'Look for sharp edges, water leakage and loose floor covering.'], ['Fitting, seat, rack और handrail मज़बूत और सही हैं या नहीं देखें।', 'लाइट, display और emergency equipment की जाँच करें।', 'नुकीले किनारे, पानी का रिसाव और ढीला floor covering देखें।']],
    4: [['Check mountings and fasteners are tight and the paint marks are unbroken.', 'Look for oil, coolant or air leakage and chafed cables.', 'Check protective covers and shrouds are fitted and undamaged.'], ['Mounting और fastener कसे हों और paint mark टूटे न हों, यह देखें।', 'तेल, coolant या हवा का रिसाव और घिसे cable देखें।', 'Protective cover और shroud लगे और सही हैं या नहीं देखें।']],
    5: [['Check for cracks, wear and loose or missing fasteners.', 'Look for oil, grease or air leakage and heat marks.', 'Check clearances and free movement of links, dampers and springs.'], ['दरार, घिसाव और ढीले या गायब fastener देखें।', 'तेल, grease या हवा का रिसाव और ताप-निशान देखें।', 'Link, damper और spring की clearance व free movement जाँचें।']],
    6: [['Inspect for damage, wear and correct position.', 'Check fittings and clamps are tight.', 'Treat as live until isolated and earthed.'], ['क्षति, घिसाव और सही स्थिति देखें।', 'Fitting और clamp कसे हैं या नहीं देखें।', 'Isolate और earth होने तक live मानें।']]
  };
  const LSAFE = { 1: 'roof', 2: 'gen', 3: 'gen', 4: 'under', 5: 'under', 6: 'roof' };
  function parseCard(t) {
    const parts = String(t || '').split(/^\s*##\s*.*$/m).map(s => s.trim()).filter(Boolean); return parts.length >= 4 ? parts.slice(0, 4).map(mdToHtml) : null;
  }
  async function printCard(id) {
    const c = COMP_MAP[id]; if (!c) return; const shot = V.snapshot ? V.snapshot(id) : null; toast(T('cardWait'), 9000);
    const base = { action: 'chat', task: 'card', title: c.name, coach: coachName(), context: partCtx(id) };
    const get = l => apiDown ? Promise.resolve(null) : api(Object.assign({ lang: l }, base)).then(r => parseCard(r.text)).catch(() => null);
    const en = await get('en'), hi = await get('hi');   // one after the other: the shared request limit is per minute
    const ul = a => '<ul>' + a.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>', L = c.layer, S = FSAFE[LSAFE[L] || 'gen'];
    const stat = l => { const k = l === 'hi' ? 1 : 0; return [l === 'hi' ? '<p>' + esc(short(c.name)) + ' (' + esc(c.code) + '): विस्तृत हिंदी विवरण अभी उपलब्ध नहीं है; English column देखें।</p>' : '<p>' + esc(c.desc) + '</p>', ul((LCHK[L] || LCHK[5])[k]),
      '<p>' + (l === 'hi' ? 'Vande Bharat के schedule (daily safety examination, depot examination, monthly, quarterly, 9-monthly, SS-1/2/3) और maintenance manual के अनुसार। अंतराल viewer data में नहीं दिए गए हैं।' : 'As per the Vande Bharat schedules (daily safety examination, depot examination, monthly, quarterly, 9-monthly, SS-1/2/3) and the maintenance manual. Intervals are not given in the viewer data.') + '</p>', ul([S[k]])]; };
    const col = (l, ai) => { const s = ai || stat(l); return '<div class="pc-col"><h3>' + (l === 'hi' ? 'हिन्दी' : 'English') + '</h3>' + s.map((h, i) => '<h4>' + CARD_LBL[l][i] + '</h4>' + h).join('') + '</div>'; };
    const qty = (QTY_BY[id] && QTY_BY[id][st.type]) || c.qty;
    const kv = (c.kv || []).slice(0, 6).map(k => '<tr><th>' + esc(k[0]) + '</th><td>' + esc(k[1]) + '</td></tr>').join('');
    printDoc(PHEAD + '<div class="pc-hero"><div class="pc-ttl"><p class="pc-kicker">Component card · घटक कार्ड</p><h2>' + esc(c.name) + '</h2><p class="pc-meta">' + esc(c.code) + ' · ' + esc(LAYERS[L - 1] ? LAYERS[L - 1].name : '') + ' · ' + esc(COACH_TYPES[st.type].name) + ' (' + esc(st.type) + ') · ' + esc(String(qty)) + '</p>' + (kv ? '<table class="pc-kv">' + kv + '</table>' : '') + '</div>' +
      (shot ? '<figure class="pc-fig"><img src="' + shot + '" alt=""><figcaption>' + esc(short(c.name)) + ' (highlighted)</figcaption></figure>' : '') + '</div>' +
      '<div class="pc-cols">' + col('en', en) + col('hi', hi) + '</div><p class="pc-foot">' + (en || hi ? 'Prepared from the viewer data. ' : 'General checklist. ')  + 'Verify against the maintenance manual before use.</p><div class="pc-sign"><span>Checked by / जाँचकर्ता</span><span>Coach no.</span><span>Date / दिनांक</span></div>');
  }

  /* ============================================================ boot */
  async function boot() {
    AI = await aiEnabled();
    if (!AI) { lang = 'en'; document.documentElement.classList.remove('hi'); buildPanels(); return; }
    const f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap'; document.head.appendChild(f);
    PROTECT = buildGlossary(); document.documentElement.lang = lang; document.documentElement.classList.toggle('hi', lang === 'hi');
    langSwitch(); buildPanels(); buildTutorTab(); buildLearnTab(); buildFaultTab(); decorateInspector(); decorateParts(); refreshLabels();
    let t = 0; new MutationObserver(ms => {
      if (lang !== 'hi') { if (ms.some(m => m.target.closest && m.target.closest('#partlist'))) decorateParts(); return; }
      let touch = false; ms.forEach(m => { const el = m.target.nodeType === 1 ? m.target : m.target.parentElement; if (el && el.closest && el.closest(L2ROOTS)) touch = true; m.addedNodes.forEach(n => { if (n.nodeType === 1 && !n.closest('.rvd') && !(n.classList && n.classList.contains('rvd'))) l1(n); }); });
      clearTimeout(t); t = setTimeout(() => { decorateParts(); if (touch) schedulePass(60); }, 120);
    }).observe($('app'), { childList: true, subtree: true });
    new MutationObserver(() => decorateParts()).observe($('partlist'), { childList: true });
    if (lang === 'hi') { l1(document.body); schedulePass(200); }
    if (/[?&]pregen=1/.test(location.search)) { const pb = document.createElement('button'); pb.className = 'rvd cv-b pri cv-pregen'; pb.textContent = 'Generate Hindi pack'; pb.onclick = pregen; document.body.appendChild(pb); }
    window.CV = { setLang, fill, pending, ser, deser, cache: () => cache, partCtx, mkQuiz, tourList, translatePanes, buildGlossary, mdToHtml, get lang() { return lang; } };
  }
  boot();
})();
