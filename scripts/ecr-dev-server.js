'use strict';
/* Local stand-in for `vercel dev`: serves the site and mounts /api/ecr/* (in-memory store). Usage: node scripts/ecr-dev-server.js [port] */
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), port = Number(process.argv[2] || process.env.PORT || 3000);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
/* dev convenience: take the ingest secret from agent/.env so the PC agent and this server agree (never done in production) */
try { fs.readFileSync(path.join(root, 'agent', '.env'), 'utf8').split(/\r?\n/).forEach(l => { const m = l.match(/^(ECR_INGEST_SECRET|ECR_NTES_ENABLED|ECR_AI_API_KEY|ECR_AI_MODEL)=(.+)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim(); }); } catch (e) { /* no .env yet */ }
/* same Supabase project as the depot portal: take its public URL and anon key from depot/config.js when the env does not set them */
try { const c = fs.readFileSync(path.join(root, 'depot', 'config.js'), 'utf8'); const u = c.match(/SUPABASE_URL:\s*'([^']+)'/), k = c.match(/SUPABASE_ANON_KEY:\s*'([^']+)'/); if (u && !process.env.SUPABASE_URL) process.env.SUPABASE_URL = u[1]; if (k && !process.env.SUPABASE_ANON_KEY) process.env.SUPABASE_ANON_KEY = k[1]; } catch (e) { /* none */ }
function makeServer() {
  return http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost'), m = u.pathname.match(/^\/api\/ecr\/(ingest|state|history|health|ntes|ask)$/);
    if (m) { try { return await require(`../api/ecr/${m[1]}.js`)(req, res); } catch (e) { res.statusCode = 500; return res.end('{"error":"server"}'); } }
    let p = path.normalize(path.join(root, decodeURIComponent(u.pathname)));
    if (!p.startsWith(root)) { res.statusCode = 403; return res.end(); }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('Content-Type', types[path.extname(p)] || 'application/octet-stream'); fs.createReadStream(p).pipe(res);
  });
}
module.exports = { makeServer };
if (require.main === module) makeServer().listen(port, '127.0.0.1', () => console.log(`ECR dev server: http://localhost:${port}/ecr/`));
