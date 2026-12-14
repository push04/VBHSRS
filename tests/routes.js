// Runs every simulator corridor headlessly and checks the rail network view. Usage: node tests/routes.js
const fs=require('fs'),cp=require('child_process'),path=require('path');
const root=path.join(__dirname,'..'),tmp=path.join(root,'freight_routes.html');
const chrome=process.env.CHROME||['C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>fs.existsSync(p));
if(!chrome){console.log('SKIP no Chrome');process.exit(0);}
let h=fs.readFileSync(path.join(root,'freight.html'),'utf8').replace('</body>','<script>'+fs.readFileSync(path.join(__dirname,'routes.inject.js'),'utf8')+'</script></body>');
fs.writeFileSync(tmp,h);let o='';try{o=cp.execFileSync(chrome,['--headless','--disable-gpu','--virtual-time-budget=30000','--dump-dom','file:///'+tmp.replace(/\\/g,'/')],{encoding:'utf8',maxBuffer:1e8,stdio:['ignore','pipe','ignore']});}catch(e){o=e.stdout||'';}
fs.unlinkSync(tmp);const m=o.match(/<title>ROUTES(.*?)<\/title>/);if(!m){console.log('FAIL');process.exit(1);}
const r=JSON.parse(m[1].replace(/&quot;/g,'"'));console.log(r);const bad=r.errors.length||r.opts<11||r.runs.some(x=>!(x[1]>0))||r.corSynced!=='bom-how'||!(r.netMarkers>=5);console.log(bad?'FAIL':'PASS');process.exit(bad?1:0);
