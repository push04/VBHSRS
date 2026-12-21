/* Copies the whole site into android-app/www and makes the copy work offline inside the app.
   - web libraries from CDNs are downloaded once (cache: .vendor-cache) and referenced locally
   - app-config.js is injected into every page: routes /api/* calls to API_BASE, disables service workers
   - coach.html: the "open on a laptop" phone gate is removed in the copy only (the website keeps it)
   Env: API_BASE = https://your-deployed-site (no trailing slash). Empty = AI / NTES features show their offline messages. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), WWW = path.join(__dirname, 'www'), CACHE = path.join(__dirname, '.vendor-cache');
const API_BASE = (process.env.API_BASE || 'https://vbhsrs.vercel.app').replace(/\/+$/, '');
/* the app holds only the 3D coach and the depot portal */
const COPY = ['coach.html', 'coach', 'depot', 'images'];
const GONE = /^(\.\.\/|\.\/)*(index\.html|documentation\.html|fluid-sim\.html|learn\/|ecr\/|downloads\/)/;   // pages that are not in the app
const SKIP = /(^|[\\/])(node_modules|\.venv|\.git)([\\/]|$)/;
const CDN = /https:\/\/(?:cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|code\.jquery\.com|ajax\.googleapis\.com\/ajax|maxcdn\.bootstrapcdn\.com|use\.fontawesome\.com|upload\.wikimedia\.org)[^"'\s)<>\\]*/g;
const apiHost = API_BASE ? ' ' + API_BASE : '';
const CSP = ["default-src 'self'", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:", "media-src 'self' blob: data:", "worker-src 'self' blob:", "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.open-meteo.com" + apiHost,
  "object-src 'none'", "base-uri 'self'", "frame-src 'none'", "form-action 'self'"].join('; ');
const KEEP_ONLINE = /^$/;
const TESS = path.join(__dirname, 'node_modules');   // OCR engine, bundled so photo reading works with no network

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const n of fs.readdirSync(src)) {
    const s = path.join(src, n); if (SKIP.test(s)) continue;
    const d = path.join(dst, n), st = fs.statSync(s);
    if (st.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}
async function get(url) {
  const key = crypto.createHash('sha1').update(url).digest('hex').slice(0, 10), f = path.join(CACHE, key);
  fs.mkdirSync(CACHE, { recursive: true });
  if (fs.existsSync(f)) return fs.readFileSync(f);
  const r = await fetch(url, { redirect: 'follow' }); if (!r.ok) throw new Error(r.status + ' ' + url);
  const b = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(f, b); return b;
}
const vendored = new Map();
async function vendor(url) {
  if (vendored.has(url)) return vendored.get(url);
  let base = path.basename(url.split('?')[0]) || 'file'; if (!/\.(js|css|svg|png|woff2?|ttf)$/i.test(base)) base += '.js';   // a script must have a .js name so the app serves it as JavaScript
  const name = crypto.createHash('sha1').update(url).digest('hex').slice(0, 6) + '-' + base.replace(/[^\w.\-]/g, '_');
  const dir = path.join(WWW, 'vendor'); fs.mkdirSync(dir, { recursive: true });
  let buf = await get(url);
  if (/\.css$/.test(base)) {                                                  // fonts referenced by a stylesheet
    let css = buf.toString('utf8'); const root = url.slice(0, url.lastIndexOf('/') + 1);
    const refs = [...css.matchAll(/url\(([^)]+)\)/g)].map(m => m[1].replace(/['"]/g, '')).filter(u => !/^(data:|https?:)/.test(u));
    for (const u of new Set(refs)) { try { const fb = await get(root + u); const fp = path.join(dir, u); fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(fp, fb); } catch (e) { console.warn('font skipped', u, e.message); } }
    buf = Buffer.from(css);
  }
  fs.writeFileSync(path.join(dir, name), buf); vendored.set(url, name); return name;
}
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

(async () => {
fs.mkdirSync(WWW, { recursive: true });
if (fs.existsSync(WWW)) for (const n of fs.readdirSync(WWW)) fs.rmSync(path.join(WWW, n), { recursive: true, force: true });   // empty it, not remove it (a folder open in another program cannot be removed on Windows)
  for (const n of COPY) { const s = path.join(ROOT, n); if (!fs.existsSync(s)) { console.warn('missing', n); continue; } fs.statSync(s).isDirectory() ? copyDir(s, path.join(WWW, n)) : fs.copyFileSync(s, path.join(WWW, n)); }
  fs.writeFileSync(path.join(WWW, 'index.html'), '<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=coach.html"><script>location.replace("coach.html")</script>');
  fs.copyFileSync(path.join(__dirname, 'app', 'app-mobile.css'), path.join(WWW, 'app-mobile.css')); fs.copyFileSync(path.join(__dirname, 'app', 'app-mobile.js'), path.join(WWW, 'app-mobile.js'));
  fs.writeFileSync(path.join(WWW, 'app-config.js'), `/* generated by android-app/build-www.js */
window.VBHSRS_APP = true; window.RVD_TESS = { workerPath: location.origin + '/vendor/tess/worker.min.js', corePath: location.origin + '/vendor/tess', langPath: location.origin + '/vendor/tess', workerBlobURL: false, gzip: false }; window.RVD_API_BASE = ${JSON.stringify(API_BASE)};
(function () {
  var B = window.RVD_API_BASE, of = window.fetch ? window.fetch.bind(window) : null;
  if (of) window.fetch = function (u, o) {
    var s = typeof u === 'string' ? u : (u && u.url) || '';
    if (/^(\\.\\.\\/|\\.\\/|\\/)*api\\//.test(s)) { if (!B) return Promise.reject(new TypeError('No server address is set in this app build, so online features are off.')); return of(B + '/' + s.replace(/^(\\.\\.\\/|\\.\\/|\\/)+/, ''), o); }
    return of(u, o);
  };
  document.addEventListener('DOMContentLoaded', function () {   // hardware back button: close what is open, depot -> coach, coach -> leave the app
    var C = window.Capacitor, A = C && C.Plugins && C.Plugins.App; if (!A) return;
    A.addListener('backButton', function () {
      var m = document.getElementById('modal'), b = document.body;
      if (m && m.classList.contains('open')) { var x = document.getElementById('mx'); if (x) x.click(); return; }
      if (b.classList.contains('app-info') || b.classList.contains('app-dock')) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return; }
      if (location.pathname.indexOf('/depot/') >= 0) { location.href = '../coach.html'; return; }
      A.exitApp();
    });
  });
  if (navigator.serviceWorker) try { navigator.serviceWorker.register = function () { return Promise.resolve(); }; } catch (e) {}
})();
`);
  const tdir = path.join(WWW, 'vendor', 'tess'); fs.mkdirSync(tdir, { recursive: true });
  [['tesseract.js/dist/tesseract.min.js', 'tesseract.min.js'], ['tesseract.js/dist/worker.min.js', 'worker.min.js'], ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
   ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js']].forEach(x => fs.copyFileSync(path.join(TESS, x[0]), path.join(tdir, x[1])));
  /* stored un-zipped: the Android build strips the .gz name from assets, so a .gz file would not be found by that name */
  fs.writeFileSync(path.join(tdir, 'eng.traineddata'), require('zlib').gunzipSync(fs.readFileSync(path.join(TESS, '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'))));
  const htmls = walk(WWW).filter(f => /\.html$/.test(f));
  for (const f of htmls) {
    let h = fs.readFileSync(f, 'utf8'); const rel = path.relative(path.dirname(f), WWW).replace(/\\/g, '/'), pre = rel ? rel + '/' : '';
    /* links to pages that are not in the app are removed from the copy */
    h = h.replace(/<a\s[^>]*href="([^"#]+)"[^>]*>[^<]*<\/a>(\s*·\s*)?/g, (m, href) => GONE.test(href) ? '' : m).replace(/(\s*·\s*)(<\/p>)/g, '$2');
    h = h.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/tesseract\.js@5\/dist\/tesseract\.min\.js/g, pre + 'vendor/tess/tesseract.min.js');
    h = h.replace(/<script src="(?:\.\.\/)?intro\.js"><\/script>/g, '');   // the welcome screen is for the website only
    h = h.replace(/<script[^>]*securepubads\.g\.doubleclick\.net[^>]*><\/script>/g, '');
    for (const u of new Set(h.match(CDN) || [])) { if (KEEP_ONLINE.test(u)) continue; try { h = h.split(u).join(pre + 'vendor/' + await vendor(u)); } catch (e) { console.warn('kept online:', u, e.message); } }
    if (path.basename(f) === 'coach.html' && path.dirname(f) === WWW) h = h.replace('if (!small && !ua) return;', 'return;');
    if (path.basename(f) === 'coach.html' && path.dirname(f) === WWW) h = h.replace('</head>', '<link rel="stylesheet" href="app-mobile.css"></head>').replace('</body>', '<script src="app-mobile.js"></script></body>');
    h = /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, m => m + (process.env.NO_CSP ? '' : `<meta http-equiv="Content-Security-Policy" content="${CSP}">`) + `<script src="${pre}app-config.js"></script>`) : `<script src="${pre}app-config.js"></script>` + h;
    fs.writeFileSync(f, h);
  }
  /* shrink the app copy: minify first-party JS and CSS (the site's own files are untouched) */
  if (!process.env.NO_MIN) {
    const { minify } = require('terser'), CleanCSS = require('clean-css'); let before = 0, after = 0;
    for (const f of walk(WWW)) {
      if (/[\\/]vendor[\\/]|\.min\./.test(f)) continue;
      const src = fs.readFileSync(f, 'utf8');
      try {
        if (/\.js$/.test(f)) { const r = await minify(src, { compress: { passes: 2 }, mangle: true, format: { comments: false } }); if (r.code) { fs.writeFileSync(f, r.code); before += src.length; after += r.code.length; } }
        else if (/\.css$/.test(f)) { const r = new CleanCSS({ level: 1 }).minify(src); if (!r.errors.length) { fs.writeFileSync(f, r.styles); before += src.length; after += r.styles.length; } }
      } catch (e) { console.warn('not minified:', path.relative(WWW, f), e.message); }
    }
    console.log('minified', (before / 1024) | 0, 'KB ->', (after / 1024) | 0, 'KB');
  }
  const size = walk(WWW).reduce((a, f) => a + fs.statSync(f).size, 0);
  console.log('www ready:', htmls.length, 'pages,', vendored.size, 'vendored libraries,', (size / 1048576).toFixed(1), 'MB; API_BASE =', API_BASE || '(none)');
})().catch(e => { console.error(e); process.exit(1); });
