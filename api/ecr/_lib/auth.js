'use strict';
const crypto = require('crypto');
/* HMAC-SHA256 over "{timestamp}.{raw_body}"; header X-ECR-Signature: sha256=<hex>. Constant-time compare, +-300 s window. */
function verify(secret, rawBody, ts, sig, now = Math.floor(Date.now() / 1000), skew = 300) {
  if (!secret || secret.length < 32 || !ts || !sig) return false;
  const t = Number(ts); if (!Number.isFinite(t) || Math.abs(now - t) > skew) return false;
  const exp = 'sha256=' + crypto.createHmac('sha256', secret).update(ts + '.').update(rawBody).digest('hex');
  const a = Buffer.from(exp), b = Buffer.from(String(sig));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function readRaw(req, max) {
  return new Promise((resolve, reject) => {
    if (Buffer.isBuffer(req.body)) return resolve(req.body);
    if (typeof req.body === 'string') return resolve(Buffer.from(req.body));
    if (req.body && typeof req.body === 'object') return reject(Object.assign(new Error('body already parsed; set bodyParser=false'), { code: 400 }));
    const chunks = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > 8 * max) req.destroy(); else if (n <= max) chunks.push(c); });   /* drain (do not buffer) oversize bodies so the 413 can be sent */
    req.on('end', () => (n > max ? reject(Object.assign(new Error('too large'), { code: 413 })) : resolve(Buffer.concat(chunks)))); req.on('error', reject);
  });
}
module.exports = { verify, readRaw };
