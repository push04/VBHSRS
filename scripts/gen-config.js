// Vercel build step: writes depot/config.js from environment variables.
// If SUPABASE_URL / SUPABASE_ANON_KEY are not set, the committed depot/config.js is left unchanged.
const fs = require('fs');
const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
if (!url || !key) { console.log('gen-config: env vars not set, keeping depot/config.js'); process.exit(0); }
if (/service_role|sb_secret_/.test(key)) { console.error('gen-config: refusing to publish a secret key to the browser'); process.exit(1); }
const out = `/* GENERATED at build time from Vercel environment variables. Do not edit. */
window.DEPOT_CONFIG = {
  SUPABASE_URL: ${JSON.stringify(url)},
  SUPABASE_ANON_KEY: ${JSON.stringify(key)},
  ORG: 'Rajendra Nagar Coaching Complex, Patna',
  DIV: 'Danapur Division, East Central Railways',
  LAT: 25.5941, LON: 85.1376
};
`;
fs.writeFileSync('depot/config.js', out);
console.log('gen-config: wrote depot/config.js');
