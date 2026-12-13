// Loads freight.html in headless Chrome, clicks every tab and button, checks every graph has data. Usage: node tests/smoke.js
const fs=require('fs'),cp=require('child_process'),path=require('path');
const root=path.join(__dirname,'..'),tmp=path.join(root,'freight_smoke.html');
const chrome=process.env.CHROME||['C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>fs.existsSync(p));
if(!chrome){console.log('SKIP no Chrome found');process.exit(0);}
let h=fs.readFileSync(path.join(root,'freight.html'),'utf8');
h=h.replace('</body>','<script>'+fs.readFileSync(path.join(__dirname,'smoke.inject.js'),'utf8')+'</script></body>');
fs.writeFileSync(tmp,h);
let out='';try{out=cp.execFileSync(chrome,['--headless','--disable-gpu','--virtual-time-budget=60000','--dump-dom','file:///'+tmp.replace(/\\/g,'/')],{encoding:'utf8',maxBuffer:1e8,stdio:['ignore','pipe','ignore']});}finally{fs.unlinkSync(tmp);}
const m=out.match(/<title>SMOKE(.*?)<\/title>/);if(!m){console.log('FAIL page did not finish');process.exit(1);}
const r=JSON.parse(m[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>'));console.log(r);
const bad=!r.csvRoundTrip||!r.rake||!r.trip||!r.slack||!r.report||!r.mc||!r.mcTornado||!r.sliderUpdatesGraph||!r.modalOpen||!r.modalRedraw||!r.modalClosed||!r.liveSpeed||r.cards<30||r.badGraphs.length||r.nGraphs<30||r.tabs<12||r.errors.length;console.log(bad?'FAIL':'PASS');process.exit(bad?1:0);
