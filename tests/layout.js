// Checks freight.html for horizontal overflow at several window widths. Usage: node tests/layout.js
const fs=require('fs'),cp=require('child_process'),path=require('path');
const root=path.join(__dirname,'..'),tmp=path.join(root,'freight_layout.html');
const chrome=process.env.CHROME||['C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/google-chrome','/usr/bin/chromium'].find(p=>fs.existsSync(p));
if(!chrome){console.log('SKIP no Chrome');process.exit(0);}
let h=fs.readFileSync(path.join(root,'freight.html'),'utf8');
h=h.replace('</body>','<script>'+fs.readFileSync(path.join(__dirname,'layout.inject.js'),'utf8')+'</script></body>');fs.writeFileSync(tmp,h);
let bad=0;
try{for(const w of [1024,1280,1366,1536,1920,390]){
 const ua=w<500?['--user-agent=Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) Mobile'] :[];
 const out=cp.execFileSync(chrome,['--headless','--disable-gpu',...ua,'--window-size='+w+',900','--virtual-time-budget=30000','--dump-dom','file:///'+tmp.replace(/\\/g,'/')],{encoding:'utf8',maxBuffer:1e8,stdio:['ignore','pipe','ignore']});
 const m=out.match(/<title>LAY(.*?)<\/title>/);if(!m){console.log(w,'FAIL no result');bad=1;continue;}
 const r=JSON.parse(m[1].replace(/&quot;/g,'"'));console.log(w,r.over.length?'OVERFLOW '+r.over.join(' '):'ok',r.phone?'(phone view)':'');if(r.over.length)bad=1;}
}finally{fs.unlinkSync(tmp);}
console.log(bad?'FAIL':'PASS');process.exit(bad);
