'use strict';
/*
 * /api/assist: server-side proxy for the Coach 3D viewer (coach.html). Keeps the API keys on the server
 * (Vercel > Settings > Environment Variables: GEMINI_API_KEY, optional GROQ_API_KEY); the browser never sees them.
 * Actions: translate | chat | tts
 *   translate, chat -> Google Gemini free tier (OpenAI-compatible endpoint): gemini-3.5-flash-lite, gemini-3.1-flash-lite, gemini-2.5-flash (chat only), then Groq
 *   tts             -> Gemini speech models (gemini-3.8-flash-lite-tts, gemini-3.8-flash-tts), WAV audio; the browser's own voice is the last fallback
 * Override with GEMINI_MODEL / GEMINI_MODEL_2 / GEMINI_MODEL_3 / GEMINI_TTS_MODEL / GEMINI_TTS_VOICE / GROQ_MODEL / AI_CHAIN.
 */

/* ---- light abuse protection (best effort, per warm instance) ---- */
const hits = new Map();
function limited(ip) {
  const now = Date.now(), a = (hits.get(ip) || []).filter(t => now - t < 60000);
  a.push(now); hits.set(ip, a); if (hits.size > 3000) hits.clear();
  return a.length > 40;   // the account limit is 60/min for ALL visitors together (pay-as-you-go)
}
function sameSite(req) {
  const h = req.headers || {}, o = h.origin || h.referer || '';
  if (!o) return false;
  try { const u = new URL(o); return u.host === h.host || /^(localhost|127\.0\.0\.1)(:|$)/.test(u.host); } catch (e) { return false; }
}
const TR_SYS = 'You are a professional English to Hindi technical translator for Indian Railways rolling-stock documentation. Translate the user text into clear, simple Hindi (Devanagari). Strict rules: (1) Keep every marker such as [[3]] and [[/3]] exactly as written, in the same order; never translate, renumber or delete them. (2) Keep every line like §§1§§ exactly as written on its own line. (3) Keep ALL part, component, equipment and system names, acronyms, codes, numbers and units in English exactly as written (for example bogie, pantograph, traction motor, line converter, RMPU, TCMS, 415 V, mm). Never transliterate them into Devanagari. (4) Do not add, explain or invent any words that are not in the source; a lone marker such as [[2]] stands for a term, keep it in place. (5) Output only the translation, no notes, no quotes, no code fences.';
let flag = { v: true, t: 0 };
async function assistantOn() {      // same admin switch as the Coach 3D page (Supabase site_settings.coach_ai); cached 30 s; no Supabase env = always on
  const U = process.env.SUPABASE_URL, K = process.env.SUPABASE_ANON_KEY; if (!U || !K) return true;
  if (Date.now() - flag.t < 30000) return flag.v;
  try { const r = await fetch(U + '/rest/v1/site_settings?key=eq.coach_ai&select=value', { headers: { apikey: K } }); if (r.ok) { const a = await r.json(); flag = { v: !(a[0] && a[0].value && a[0].value.enabled === false), t: Date.now() }; } } catch (e) { /* keep last value */ }
  return flag.v;
}
const cut = (s, n) => String(s == null ? '' : s).slice(0, n);

/* ---- prompts ---- */
const KEEP_EN = 'Keep every part, component, equipment, system and technical name in English exactly as written (for example bogie, pantograph, traction motor, line converter, RMPU, air spring, brake chopper, TCMS, wheelset, gearbox). Never translate or transliterate them into Devanagari. Only the explanation around them is in Hindi.';
const noDash = s => String(s || '').replace(/\s*\u2014\s*/g, ', ');   // no em dashes in AI text
function system(lang, extra) {
  const L = lang === 'hi'
    ? 'Reply in simple, clear Hindi (Devanagari script) for Indian Railways depot staff, engineers and students. ' + KEEP_EN
    : 'Reply in clear, simple English for Indian Railways depot staff, engineers and students. Never use em dashes. Never say that you are an AI or a language model.';
  return 'You are a patient, accurate tutor inside the 3D coach viewer of the Vande Bharat (Train 18) 16-car electric trainset used at Rajendra Nagar Coaching Complex, Patna (Danapur Division, East Central Railway). ' + L +
    ' Prefer the facts given in the supplied context; when you add general engineering knowledge say "generally" or "typically". Never invent specifications (kW, kVA, voltages, limits, part numbers) that are not in the context; say they are not given. ' +
    'Start with the answer itself. Never open with a greeting or welcome, never introduce yourself, and do not mention the depot or its name unless the question is about it. '+
    'Format: short paragraphs, **bold** for key terms, "-" bullet lists, numbered steps; no tables; headings only with ##. ' + (extra || '');
}
const DEPTH = {
  simple: 'Depth: SIMPLE. Everyday analogies, no formulas, short sentences.',
  standard: 'Depth: STANDARD. Clear engineering explanation for depot staff.',
  expert: 'Depth: EXPERT. Include operating principle, interfaces with neighbouring systems, fault modes, and inspection logic.'
};
const HEAD = {
  en: '1) Purpose in the train 2) How it works, step by step 3) Where it sits and what it connects to 4) What can go wrong (symptoms) 5) What a depot would check, and how often (generally, following the Vande Bharat schedules: daily safety examination, depot examination, monthly, quarterly, 9-monthly, SS-1/2/3) 6) Safety points 7) Three self-check questions (no answers)',
  hi: '1) ट्रेन में इसका उद्देश्य 2) यह कैसे काम करता है, चरण-दर-चरण 3) यह कहाँ लगा है और किससे जुड़ा है 4) क्या खराबी आ सकती है (लक्षण) 5) डिपो में क्या जाँचा जाता है और कितनी बार (सामान्यतः; Vande Bharat के schedule के अनुसार: daily safety examination, depot examination, monthly, quarterly, 9-monthly, SS-1/2/3) 6) सुरक्षा बिंदु 7) स्व-जाँच के तीन प्रश्न (उत्तर के बिना)'
};
function build(b) {
  const lang = b.lang === 'hi' ? 'hi' : 'en', ctx = cut(b.context, 4200), q = cut(b.question, 800);
  const depth = DEPTH[b.depth] || DEPTH.standard;
  switch (b.task) {
    case 'part': return { messages: [
      { role: 'system', content: system(lang) },
      { role: 'user', content: 'Viewing: ' + cut(b.title, 200) + ' (coach: ' + cut(b.coach, 80) + ')\n' + depth + '\n\nViewer data for this part:\n"""' + ctx + '"""\n\n' +
        (lang === 'hi' ? 'इस part को विस्तार से समझाइए, इन ## शीर्षकों के साथ (शीर्षक हिंदी में): ' : 'Explain this part in detail with these ## headings: ') + HEAD[lang] + '.' }
    ], max: 1700 };
    case 'card': return { messages: [
      { role: 'system', content: system(lang, 'This is a printed one-page floor reference card for depot staff. Be concrete and brief. Never invent intervals, limits, torque values or specifications that are not in the context.') },
      { role: 'user', content: 'Part: ' + cut(b.title, 200) + ' (coach: ' + cut(b.coach, 80) + ')\n\nViewer data for this part:\n"""' + ctx + '"""\n\n' +
        (lang === 'hi'
          ? 'इस part का एक कार्ड लिखिए, ठीक इन चार ## शीर्षकों के साथ, इसी क्रम में:\n## उद्देश्य\n## क्या जाँचें\n## कितनी बार\n## सुरक्षा बिंदु\n'
          : 'Write the card with exactly these four ## headings, in this order:\n## Purpose\n## What to check\n## How often\n## Safety points\n') +
        (lang === 'hi' ? 'उद्देश्य: 2 वाक्य। क्या जाँचें: 5 छोटे बिंदु जो तकनीशियन आँख या हाथ से जाँच सके। कितनी बार: सामान्यतः Vande Bharat के schedule (daily safety examination, depot examination, monthly, quarterly, 9-monthly, SS-1/2/3) और maintenance manual के अनुसार; कोई अंतराल न गढ़ें; 1-2 वाक्य। सुरक्षा बिंदु: 3-4 बिंदु।'
          : 'Purpose: 2 sentences. What to check: 5 short bullets a technician can do by eye or by hand. How often: say generally that it follows the Vande Bharat schedules (daily safety examination, depot examination, monthly, quarterly, 9-monthly, SS-1/2/3) and the maintenance manual; do not invent intervals; 1-2 sentences. Safety points: 3-4 bullets.') }
    ], max: 1000 };
    case 'why': return { messages: [
      { role: 'system', content: system(lang) },
      { role: 'user', content: 'Quiz question: ' + cut(b.question, 400) + '\nCorrect answer: ' + cut(b.answer, 200) + '\nLearner chose: ' + cut(b.chosen, 200) + '\n\nViewer data:\n"""' + ctx + '"""\n\nIn under 120 words explain why the correct answer is right and, if the learner was wrong, the likely confusion. Give one memory trick.' }
    ], max: 450 };
    case 'quiz': { const n = Math.max(3, Math.min(6, +b.n || 5)); return { messages: [
      { role: 'system', content: system(lang, 'Reply with one JSON object only, no markdown fences.') },
      { role: 'user', content: 'Write ' + n + ' multiple-choice quiz questions for depot staff from the parts below. Use ONLY facts in the data; never invent numbers or limits. Each question tests understanding (function, how it works, what happens in a case, what to inspect), not memorising a code. Use different parts. 4 options, exactly one correct, plausible wrong options, one short sentence explaining the answer. Do not use em dashes.\n' +
        (lang === 'hi' ? 'Write question, options and explanation in simple Hindi; keep part names, acronyms and units in English.\n' : '') +
        'Shape: {"qs":[{"part":"<PART_ID exactly as given>","q":"","o":["","","",""],"a":0,"w":""}]} where a is the zero-based index of the correct option and differs between questions.\n\nParts:\n"""' + cut(b.context, 7500) + '"""' }
    ], max: 1800 }; }
    case 'narrate': return { messages: [
      { role: 'system', content: system(lang, 'Write for spoken audio: plain sentences only, no lists, no symbols, no markdown.') },
      { role: 'user', content: 'Narrate this part for a guided tour in 3 to 4 short sentences (about 60 words): what it is, what it does, and one thing to notice on this coach (' + cut(b.coach, 80) + ').\n\nViewer data:\n"""' + ctx + '"""' }
    ], max: 260 };
    case 'selection': return { messages: [{ role: 'system', content: system(lang) }, { role: 'user', content: depth + '\nExplain this selected text clearly in under 200 words and say why it matters at the depot.\n\nSelected:\n"""' + cut(b.target, 1200) + '"""\n\nContext:\n"""' + cut(ctx, 1800) + '"""' }], max: 650 };
    default: {
      const hist = Array.isArray(b.history) ? b.history.slice(-8).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: cut(m.content, 1500) })) : [];
      return { messages: [{ role: 'system', content: system(lang, 'Use this viewer context when relevant:\n"""' + cut(b.context, 3400) + '"""\nStay on this trainset, its coaches and parts, and railway maintenance; politely decline unrelated requests.' + (b.voice ? ' This answer will be read aloud: reply in at most 4 short plain sentences with no lists, no markdown and no symbols, and answer the question first.' : '')) }]
        .concat(hist, [{ role: 'user', content: q || 'Give me an overview of the selected part.' }]).filter(m => m.content), max: b.voice ? 350 : 900 };
    }
  }
}

/* ---- providers: free-tier Gemini models first, Groq as the last resort. A provider that is out of quota / rate-limited / down is skipped for a while. ---- */
const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', GKEY = () => process.env.GEMINI_API_KEY, GHEAD = k => ({ Authorization: 'Bearer ' + k });
/* Free-tier Gemini models, each with its own quota (measured: 3.5 flash-lite about 15-18 requests/min, 3.1 flash-lite 20+, 2.5 flash about 5). Chaining them adds up the free capacity. */
const PROV = {
  gemini: { key: GKEY, url: GEMINI_URL, head: GHEAD, body: () => ({ model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite' }) },
  gemini2: { key: GKEY, url: GEMINI_URL, head: GHEAD, body: () => ({ model: process.env.GEMINI_MODEL_2 || 'gemini-3.1-flash-lite' }) },
  gemini3: { key: GKEY, url: GEMINI_URL, head: GHEAD, chatOnly: true, body: () => ({ model: process.env.GEMINI_MODEL_3 || 'gemini-2.5-flash', reasoning_effort: 'none' }) },
  groq: { key: () => process.env.GROQ_API_KEY, url: 'https://api.groq.com/openai/v1/chat/completions', head: k => ({ Authorization: 'Bearer ' + k }), body: () => ({ model: GROQ_MODEL }) }
};
const CHAIN = (process.env.AI_CHAIN || 'gemini,gemini2,gemini3,groq').split(',').map(s => s.trim()).filter(s => PROV[s]);
const dead = {};      // provider -> time until which it is skipped (out of credit, bad key, rate limited)
async function post(url, headers, body, ms) {
  const ac = typeof AbortController === 'function' ? new AbortController() : null, tm = ac && setTimeout(() => ac.abort(), ms || 25000);
  try {
    const r = await fetch(url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, headers), body: JSON.stringify(body), signal: ac ? ac.signal : undefined });
    const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch (e) { /* not json */ }
    if (!r.ok) { const e0 = j && (j.error || (Array.isArray(j) && j[0] && j[0].error)); const m = e0 && (e0.message || e0.code) || txt.slice(0, 200); const err = new Error(m || ('upstream ' + r.status)); err.status = r.status; throw err; }
    return j;
  } finally { if (tm) clearTimeout(tm); }
}
async function llm(messages, max, temp, noChatOnly) {
  const have = CHAIN.filter(n => PROV[n].key() && !(noChatOnly && PROV[n].chatOnly)); if (!have.length) { const e = new Error('No AI provider key is set on the server.'); e.status = 503; throw e; }
  const live = have.filter(n => !(dead[n] > Date.now())), list = live.length ? live : have; let first = null;
  for (const n of list) {
    const P = PROV[n];
    try {
      const j = await post(P.url, P.head(P.key()), Object.assign(P.body(), { messages, temperature: temp, max_tokens: max }));
      const c = j.choices && j.choices[0], t = ((c && c.message && c.message.content) || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^```\w*\n?|\n?```$/g, '').trim();
      if (!t) { const e = new Error('empty reply from ' + n); e.status = 502; throw e; }
      return { text: t, provider: n, finish: c.finish_reason };
    } catch (e) {
      if (!first) first = e;
      if (e.status === 402 || e.status === 401 || e.status === 403) dead[n] = Date.now() + 600000; else if (e.status === 429) dead[n] = Date.now() + 25000;
    }
  }
  throw first;
}

/* Gemini Live (WebSocket) as a speech engine: no per-request cap on the free tier (token-metered), but it plays in roughly real time, so it is the fallback behind the faster speech model. */
const u8 = s => typeof Buffer !== 'undefined' ? new Uint8Array(Buffer.from(s, 'base64')) : Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64 = a => { if (typeof Buffer !== 'undefined') return Buffer.from(a).toString('base64'); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); };
function wav24k(pcm) {
  const h = new DataView(new ArrayBuffer(44)), w = (o, s) => { for (let i = 0; i < s.length; i++) h.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); h.setUint32(4, 36 + pcm.length, true); w(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, 24000, true); h.setUint32(28, 48000, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, pcm.length, true);
  const o = new Uint8Array(44 + pcm.length); o.set(new Uint8Array(h.buffer), 0); o.set(pcm, 44); return o;
}
function liveSpeak(text, gk, ms) {
  return new Promise((resolve, reject) => {
    if (typeof WebSocket === 'undefined') { const e = new Error('no WebSocket in this runtime'); e.status = 501; return reject(e); }
    const parts = []; let fin = false; const model = process.env.GEMINI_LIVE_MODEL || 'gemini-4-live';
    const ws = new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=' + encodeURIComponent(gk));
    try { ws.binaryType = 'arraybuffer'; } catch (e) { /* ignore */ }
    const end = (err) => { if (fin) return; fin = true; clearTimeout(tm); try { ws.close(); } catch (e) { /* ignore */ } if (err) return reject(err);
      const n = parts.reduce((a, p) => a + p.length, 0); if (!n) { const e = new Error('no audio from live model'); e.status = 502; return reject(e); }
      const pcm = new Uint8Array(n); let o = 0; parts.forEach(p => { pcm.set(p, o); o += p.length; }); resolve({ audio: b64(wav24k(pcm)), mime: 'audio/wav' }); };
    const tm = setTimeout(() => end(Object.assign(new Error('live speech timed out'), { status: 504 })), ms || 50000);
    ws.onopen = () => ws.send(JSON.stringify({ setup: { model: 'models/' + model, generationConfig: { responseModalities: ['AUDIO'] },
      systemInstruction: { parts: [{ text: 'You are a text-to-speech engine. Read the user text aloud exactly as written, word for word, in the same language, and say nothing else. Never answer, add or skip words.' }] } } }));
    ws.onmessage = async ev => {
      let d = ev.data; try { if (typeof d !== 'string') d = typeof Blob !== 'undefined' && d instanceof Blob ? await d.text() : new TextDecoder().decode(d); } catch (e) { return; }
      let m; try { m = JSON.parse(d); } catch (e) { return; }
      if (m.setupComplete) ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true } }));
      const sc = m.serverContent; if (sc) { ((sc.modelTurn && sc.modelTurn.parts) || []).forEach(p => { if (p.inlineData && p.inlineData.data) parts.push(u8(p.inlineData.data)); }); if (sc.turnComplete) end(); }
      if (m.error) end(Object.assign(new Error(String(m.error.message || 'live error')), { status: m.error.code === 429 ? 429 : 502 }));
    };
    ws.onerror = () => end(Object.assign(new Error('live connection failed'), { status: 502 }));
    ws.onclose = ev => end(ev && ev.code === 1000 ? undefined : Object.assign(new Error('live closed ' + (ev && ev.code) + ' ' + ((ev && ev.reason) || '')), { status: ev && ev.code === 1011 ? 429 : 502 }));
  });
}
/* ---- shared answer cache (Supabase table ai_cache, server-side only; see depot/schema_v4.sql). Same question = no AI call, no cost. ---- */
const SB = () => { const u = process.env.SUPABASE_URL, k = process.env.SUPABASE_SERVICE_KEY; return u && k ? { u, h: { apikey: k, Authorization: 'Bearer ' + k } } : null; };
async function sha(s) {
  const d = new TextEncoder().encode(s), c = globalThis.crypto && globalThis.crypto.subtle ? globalThis.crypto : require('crypto').webcrypto;
  return Array.from(new Uint8Array(await c.subtle.digest('SHA-256', d))).map(x => x.toString(16).padStart(2, '0')).join('');
}
async function sb(path, init) {
  const s = SB(), ac = typeof AbortController === 'function' ? new AbortController() : null, tm = ac && setTimeout(() => ac.abort(), 2500);
  try { return await fetch(s.u + '/rest/v1/' + path, Object.assign({ signal: ac ? ac.signal : undefined }, init, { headers: Object.assign({}, s.h, init && init.headers) })); } finally { if (tm) clearTimeout(tm); }
}
async function cached(kind, lang, payload, make) {
  if (!SB()) return make();
  let h; try { h = await sha('v1|' + kind + '|' + lang + '|' + payload); const r = await sb('ai_cache?h=eq.' + h + '&select=out'); if (r.ok) { const a = await r.json(); if (a[0] && a[0].out) return { text: a[0].out, provider: 'cache' }; } } catch (e) { h = h || null; }
  const r = await make();
  if (h && r.text && r.finish !== 'length') { try { await sb('ai_cache', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ h, kind, lang, out: r.text }) }); } catch (e) { /* cache is best effort */ } }
  return r;
}

const APP_ORIGINS = ['https://localhost', 'capacitor://localhost'];   // the Android app's WebView origins; no other site gets CORS access
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const org = (req.headers || {}).origin;
  if (org && APP_ORIGINS.includes(org)) {
    res.setHeader('Access-Control-Allow-Origin', org); res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type'); res.setHeader('Access-Control-Max-Age', '86400');
    if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  }
  const send = (code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(obj)); };
  if (req.method !== 'POST') return send(405, { error: 'POST only' });
  if (!CHAIN.some(n => PROV[n].key())) return send(503, { error: "not_configured", message: "No AI key (GEMINI_API_KEY or GROQ_API_KEY) is set on the server." });
  if (!sameSite(req)) return send(403, { error: 'forbidden', message: 'Cross-site requests are not allowed.' });
  if (!(await assistantOn())) return send(403, { error: 'disabled', message: 'The Coach 3D assistant is switched off by the administrator.' });
  const ip = String((req.headers['x-forwarded-for'] || '')).split(',')[0].trim() || 'ip';
  if (limited(ip)) return send(429, { error: 'rate_limited', message: 'Too many requests. Wait a minute.' });
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== 'object') return send(400, { error: 'bad_request' });
  try {
    if (b.action === 'translate') {
      const text = cut(b.text, 2000); if (!text.trim()) return send(400, { error: 'empty' });
      const r = await cached('tr', b.to || 'hi', text, async () => {
        return llm([{ role: 'system', content: TR_SYS }, { role: 'user', content: text }], 2600, 0.1, true);
      });
      return send(200, { text: noDash(r.text), provider: r.provider });
    }
    if (b.action === 'chat') {
      const p = build(b), max = Math.min(+p.max || 900, 1800), same = b.task === 'part' || b.task === 'narrate' || b.task === 'card';   // same question, same answer: share it
      const r = same ? await cached(b.task, b.lang === 'hi' ? 'hi' : 'en', JSON.stringify(p.messages), () => llm(p.messages, max, 0.3)) : await llm(p.messages, max, 0.3);
      return send(200, { text: noDash(r.text), finish: r.finish, provider: r.provider });
    }
    if (b.action === 'stt') {     // speech to text for the voice assistant: a short 16 kHz WAV clip in, the words out (Gemini audio understanding)
      const a = typeof b.audio === 'string' ? b.audio : ''; if (a.length < 400 || a.length > 3300000) return send(400, { error: 'bad_audio', message: 'Recording is empty or too long.' });
      const gk = GKEY(); if (!gk) return send(503, { error: 'not_configured', message: 'No speech key is set on the server.' });
      const ask = 'Transcribe this short voice recording exactly as spoken. The speaker is an Indian Railways depot worker or student asking about a Vande Bharat train coach and may speak English, Hindi or a mix. Write Hindi words in Devanagari and keep technical part names (bogie, pantograph, traction motor, TCMS and similar) in English. Output only the transcript, nothing else. If there is no clear speech, output exactly: [none]';
      let last = null;
      for (const m of [process.env.GEMINI_STT_MODEL || 'gemini-2.5-flash', 'gemini-3.1-flash-lite']) {
        try {
          const j = await post('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', { 'x-goog-api-key': gk },
            { contents: [{ parts: [{ text: ask }, { inlineData: { mimeType: 'audio/wav', data: a } }] }], generationConfig: { temperature: 0, maxOutputTokens: 400 } }, 30000);
          const t = (((j.candidates || [])[0] || {}).content || {}).parts; const text = noDash((t || []).map(x => x.text || '').join('')).trim();
          return send(200, { text: /^\[none\]$/i.test(text) ? '' : cut(text, 600) });
        } catch (e) { last = e; }
      }
      throw last || Object.assign(new Error('speech recognition unavailable'), { status: 503 });
    }
    if (b.action === 'tts') {
      const text = cut(b.text, 2400); if (!text.trim()) return send(400, { error: 'empty' });
      const gk = GKEY(); if (!gk) return send(503, { error: 'not_configured', message: 'No speech key is set; the browser voice is used instead.' });
      let first = null;
      const rest = m => async () => {     // dedicated speech model: fast, about 6 requests/min on the free tier, returns a ready-to-play WAV
        const j = await post('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', { 'x-goog-api-key': gk },
          { contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.GEMINI_TTS_VOICE || 'Kore' } } } } }, 40000);
        const part = ((j.candidates || [])[0] && j.candidates[0].content && j.candidates[0].content.parts || []).find(p => p.inlineData && p.inlineData.data);
        if (!part) throw Object.assign(new Error('no audio from ' + m), { status: 502 });
        return { audio: part.inlineData.data, mime: part.inlineData.mimeType || 'audio/wav' };
      };
      const ENG = { lite: ['gemini-3.8-flash-lite-tts', rest(process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts')], live: ['gemini-4-live', () => liveSpeak(text, gk, 50000)], full: ['gemini-3.8-flash-tts', rest('gemini-3.8-flash-tts')] };
      for (const k of (process.env.GEMINI_TTS_ORDER || 'lite,live,full').split(',').map(s => s.trim()).filter(s => ENG[s])) {
        const [name, run] = ENG[k]; if (dead[name] > Date.now()) continue;
        try { const r = await run(); return send(200, Object.assign({ provider: name }, first ? { skipped: String(first.status) + ' ' + String(first.message).slice(0, 160) } : {}, r)); }
        catch (e) { first = first || e; dead[name] = Date.now() + (e.status === 429 ? 25000 : e.status === 402 || e.status === 401 || e.status === 403 ? 600000 : 15000); }
      }
      throw first || Object.assign(new Error('speech unavailable'), { status: 503 });
    }
    return send(400, { error: 'unknown_action' });
  } catch (e) {
    return send(e.status && e.status >= 400 && e.status < 500 ? e.status : 502, { error: 'upstream', message: String(e.message || e).slice(0, 240) });
  }
};
module.exports.build = build; // exported for tests
