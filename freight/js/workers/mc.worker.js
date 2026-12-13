importScripts('../physics/rake.js','../physics/freight.js','../physics/mc.js');
onmessage=e=>{const{p,spec,n,seed}=e.data;const s=MC.run(p,spec,n,seed);for(const k in s)s[k].samples=s[k].samples.slice(0,4000);postMessage(s);};
