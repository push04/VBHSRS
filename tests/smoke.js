// Loads freight.html in headless Chrome, clicks through every tab and button, reports errors. Usage: node tests/smoke.js
const fs=require('fs'),cp=require('child_process'),path=require('path');
const root=path.join(__dirname,'..'),tmp=path.join(root,'freight_smoke.html');
const chrome=process.env.CHROME||['C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>fs.existsSync(p));
if(!chrome){console.log('SKIP no Chrome found');process.exit(0);}
let h=fs.readFileSync(path.join(root,'freight.html'),'utf8');
h=h.replace('<head>','<head><script>window.__e=[];window.onerror=(m,u,l)=>{__e.push(m+" L"+l)};window.addEventListener("unhandledrejection",e=>__e.push("rej "+e.reason))</script>');
h=h.replace('</body>',`<script>setTimeout(()=>{const r={};try{
 document.querySelectorAll('#tabs button').forEach(b=>b.click());
 ['tr-run','sl-trac','sl-brk','st-run','mc-run','rp-view','csv-dl'].forEach(i=>{const b=document.getElementById(i);if(b&&i!=='csv-dl')b.click();});
 const csv=toCSV();fromCSV(csv);r.csvRoundTrip=(csv===toCSV());
 r.tabs=document.querySelectorAll('#tabs button').length;
 r.rake=/Train mass/.test(document.getElementById('rk-out').textContent);
 r.trip=/total time/.test(document.getElementById('tr-out').textContent);
 r.slack=/max draft/.test(document.getElementById('sl-out').textContent);
 r.report=/Freight Lab report/.test(document.getElementById('rp-out').textContent);
 }catch(e){__e.push('EXC '+e.message)}
 setTimeout(()=>{r.mc=/percentile/.test(document.getElementById('mc-res').textContent);r.errors=__e;document.title='SMOKE'+JSON.stringify(r)},3500)},5000)</script></body>`);
fs.writeFileSync(tmp,h);
let out='';try{out=cp.execFileSync(chrome,['--headless','--disable-gpu','--virtual-time-budget=40000','--dump-dom','file:///'+tmp.replace(/\\/g,'/')],{encoding:'utf8',maxBuffer:1e8,stdio:['ignore','pipe','ignore']});}finally{fs.unlinkSync(tmp);}
const m=out.match(/<title>SMOKE(.*?)<\/title>/);if(!m){console.log('FAIL page did not finish');process.exit(1);}
const r=JSON.parse(m[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>'));console.log(r);
const bad=!r.csvRoundTrip||!r.rake||!r.trip||!r.slack||!r.report||!r.mc||r.tabs<12||r.errors.length;console.log(bad?'FAIL':'PASS');process.exit(bad?1:0);
