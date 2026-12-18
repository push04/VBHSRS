'use strict';
/*
 * /api/sarvam — server-side proxy for the Coach 3D viewer (coach.html).
 * Keeps SARVAM_API_KEY on the server (Vercel > Settings > Environment Variables); the browser never sees it.
 * Actions: translate | chat | tts   (https://docs.sarvam.ai)
 *   translate -> POST /translate            sarvam-translate:v1  (22 languages, formal mode, 2000 chars)
 *   chat      -> POST /v2/chat/completions  sarvam-105b-conversations (fast, no reasoning trace, 32K context)
 *   tts       -> POST /text-to-speech       bulbul:v3, speaker "shubh"
 * Override with SARVAM_CHAT_MODEL / SARVAM_TRANSLATE_MODEL / SARVAM_TTS_MODEL / SARVAM_TTS_SPEAKER.
 */
const API = 'https://api.sarvam.ai';
const CHAT_MODEL = process.env.SARVAM_CHAT_MODEL || 'sarvam-105b-conversations';
const TR_MODEL = process.env.SARVAM_TRANSLATE_MODEL || 'sarvam-translate:v1';
const TTS_MODEL = process.env.SARVAM_TTS_MODEL || 'bulbul:v4-flash';   // cheapest + recommended (INR 20 per 10K chars; v3 is INR 30)
const TTS_SPEAKER = process.env.SARVAM_TTS_SPEAKER || (/v3/.test(TTS_MODEL) ? 'shubh' : '');   // v4-flash: omit = its default voice
const TR_MODE = process.env.SARVAM_TRANSLATE_MODE || 'llm';   // llm = chat model (about 100x cheaper); api = /translate endpoint (INR 2 per 1K chars)
const CODE = { en: 'en-IN', hi: 'hi-IN' };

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
const TR_SYS = 'You are a professional English to Hindi technical translator for Indian Railways rolling-stock documentation. Translate the user text into clear, simple Hindi (Devanagari). Strict rules: (1) Keep every marker such as [[3]] and [[/3]] exactly as written, in the same order; never translate, renumber or delete them. (2) Keep every line like §§1§§ exactly as written on its own line. (3) Keep ALL part, component, equipment and system names, acronyms, codes, numbers and units in English exactly as written (for example bogie, pantograph, traction motor, line converter, RMPU, TCMS, 415 V, mm). Never transliterate them into Devanagari. (4) Output only the translation, no notes, no quotes, no code fences.';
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
function system(lang, extra) {
  const L = lang === 'hi'
    ? 'Reply in simple, clear Hindi (Devanagari script) for Indian Railways depot staff, engineers and students. ' + KEEP_EN
    : 'Reply in clear, simple English for Indian Railways depot staff, engineers and students.';
  return 'You are a patient, accurate tutor inside the 3D coach viewer of the Vande Bharat (Train 18) 16-car electric trainset used at Rajendra Nagar Coaching Complex, Patna (Danapur Division, East Central Railway). ' + L +
    ' Prefer the facts given in the supplied context; when you add general engineering knowledge say "generally" or "typically". Never invent specifications (kW, kVA, voltages, limits, part numbers) that are not in the context; say they are not given. ' +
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
    case 'narrate': return { messages: [
      { role: 'system', content: system(lang, 'Write for spoken audio: plain sentences only, no lists, no symbols, no markdown.') },
      { role: 'user', content: 'Narrate this part for a guided tour in 3 to 4 short sentences (about 60 words): what it is, what it does, and one thing to notice on this coach (' + cut(b.coach, 80) + ').\n\nViewer data:\n"""' + ctx + '"""' }
    ], max: 260 };
    case 'selection': return { messages: [{ role: 'system', content: system(lang) }, { role: 'user', content: depth + '\nExplain this selected text clearly in under 200 words and say why it matters at the depot.\n\nSelected:\n"""' + cut(b.target, 1200) + '"""\n\nContext:\n"""' + cut(ctx, 1800) + '"""' }], max: 650 };
    default: {
      const hist = Array.isArray(b.history) ? b.history.slice(-8).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: cut(m.content, 1500) })) : [];
      return { messages: [{ role: 'system', content: system(lang, 'Use this viewer context when relevant:\n"""' + cut(b.context, 3400) + '"""\nStay on this trainset, its coaches and parts, and railway maintenance; politely decline unrelated requests.') }]
        .concat(hist, [{ role: 'user', content: q || 'Give me an overview of the selected part.' }]).filter(m => m.content), max: 900 };
    }
  }
}

/* ---- providers: Sarvam first (best Hindi), then free fallbacks. A provider that is out of credit / rate-limited / down is skipped. ---- */
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
const PROV = {
  sarvam: { key: () => process.env.SARVAM_API_KEY, url: API + '/v2/chat/completions', head: k => ({ 'api-subscription-key': k }), body: () => ({ model: CHAT_MODEL }) },
  gemini: { key: () => process.env.GEMINI_API_KEY, url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', head: k => ({ Authorization: 'Bearer ' + k }),
    body: () => Object.assign({ model: GEMINI_MODEL }, /2\.5-flash/.test(GEMINI_MODEL) && !/lite/.test(GEMINI_MODEL) ? { reasoning_effort: 'none' } : {}) },
  groq: { key: () => process.env.GROQ_API_KEY, url: 'https://api.groq.com/openai/v1/chat/completions', head: k => ({ Authorization: 'Bearer ' + k }), body: () => ({ model: GROQ_MODEL }) }
};
const CHAIN = (process.env.AI_CHAIN || 'sarvam,gemini,groq').split(',').map(s => s.trim()).filter(s => PROV[s]);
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
const sarvam = (path, key, body) => post(API + path, { 'api-subscription-key': key }, body);
async function llm(messages, max, temp) {
  const have = CHAIN.filter(n => PROV[n].key()); if (!have.length) { const e = new Error('No AI provider key is set on the server.'); e.status = 503; throw e; }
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

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const send = (code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(obj)); };
  if (req.method !== 'POST') return send(405, { error: 'POST only' });
  const key = process.env.SARVAM_API_KEY;
  if (!key && !CHAIN.some(n => PROV[n].key())) return send(503, { error: 'not_configured', message: 'No AI key (SARVAM_API_KEY, GEMINI_API_KEY or GROQ_API_KEY) is set on the server.' });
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
        if (TR_MODE !== 'llm' && key) { try { const j = await sarvam('/translate', key, { input: text, source_language_code: CODE[b.from] || 'en-IN', target_language_code: CODE[b.to] || 'hi-IN', model: TR_MODEL, mode: 'formal' }); if (j.translated_text) return { text: j.translated_text, provider: 'sarvam' }; } catch (e) { /* fall through to the chat chain */ } }
        return llm([{ role: 'system', content: TR_SYS }, { role: 'user', content: text }], 2600, 0.1);
      });
      return send(200, { text: r.text, provider: r.provider });
    }
    if (b.action === 'chat') {
      const p = build(b), max = Math.min(+p.max || 900, 1800), same = b.task === 'part' || b.task === 'narrate' || b.task === 'card';   // same question, same answer: share it
      const r = same ? await cached(b.task, b.lang === 'hi' ? 'hi' : 'en', JSON.stringify(p.messages), () => llm(p.messages, max, 0.3)) : await llm(p.messages, max, 0.3);
      return send(200, { text: r.text, finish: r.finish, provider: r.provider });
    }
    if (b.action === 'tts') {
      if (!key) return send(503, { error: 'not_configured', message: 'Speech needs SARVAM_API_KEY; the browser voice is used instead.' });
      const text = cut(b.text, 2400); if (!text.trim()) return send(400, { error: 'empty' });
      const j = await sarvam('/text-to-speech', key, { text, language_code: CODE[b.lang] || 'hi-IN', model: TTS_MODEL, ...(TTS_SPEAKER ? { speaker: TTS_SPEAKER } : {}), output_audio_codec: 'mp3', pace: Math.min(1.5, Math.max(0.7, +b.pace || 1)) });
      return send(200, { audio: (j.audios && j.audios[0]) || '', mime: 'audio/mpeg' });
    }
    return send(400, { error: 'unknown_action' });
  } catch (e) {
    return send(e.status && e.status >= 400 && e.status < 500 ? e.status : 502, { error: 'upstream', message: String(e.message || e).slice(0, 240) });
  }
};
module.exports.build = build; // exported for tests
