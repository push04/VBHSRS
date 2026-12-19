'use strict';
/* Small JSON-Schema subset validator (type, required, properties, items, maxItems, enum, const, minLength, additionalProperties:number).
   Enough for contracts/*.schema.json; swap to ajv in Phase 7. */
const fs = require('fs'), path = require('path');
const cache = {};
function schemaFor(type) {
  if (!['network', 'mech', 'depot'].includes(type)) return null;
  return cache[type] || (cache[type] = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'contracts', type + '.schema.json'), 'utf8')));
}
const tname = v => v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v;
function check(s, v, p, errs) {
  if (errs.length > 8) return;
  if (s.const !== undefined && v !== s.const) return void errs.push(`${p}: must equal ${JSON.stringify(s.const)}`);
  if (s.enum && !s.enum.includes(v)) return void errs.push(`${p}: not in enum`);
  if (s.type) {
    const ts = [].concat(s.type), t = tname(v);
    if (!ts.some(x => x === t || (x === 'number' && t === 'integer'))) return void errs.push(`${p}: expected ${ts.join('|')}, got ${t}`);
  }
  if (typeof v === 'string') { if (s.minLength && v.length < s.minLength) errs.push(`${p}: too short`); if (s.maxLength && v.length > s.maxLength) errs.push(`${p}: too long`); }
  if (Array.isArray(v)) { if (s.maxItems && v.length > s.maxItems) errs.push(`${p}: more than ${s.maxItems} items`); if (s.items) v.slice(0, 2000).forEach((x, i) => check(s.items, x, `${p}[${i}]`, errs)); }
  else if (v && typeof v === 'object') {
    (s.required || []).forEach(k => { if (!(k in v)) errs.push(`${p}.${k}: required`); });
    for (const k in (s.properties || {})) if (k in v) check(s.properties[k], v[k], `${p}.${k}`, errs);
    if (s.additionalProperties && typeof s.additionalProperties === 'object') for (const k in v) if (!(s.properties || {})[k]) check(s.additionalProperties, v[k], `${p}.${k}`, errs);
  }
}
function validate(type, doc) {
  const s = schemaFor(type); if (!s) return ['unknown snapshot type'];
  const errs = []; check(s, doc, '$', errs); return errs;
}
module.exports = { validate };
