// Monte Carlo and one-at-a-time sensitivity over the non-dynamic model (rake, energy, ops, braking, cost).
// Uncertainty ranges are chosen by the user; nothing here is a measured distribution.
(function(){
 const S=(typeof window!=='undefined'?window:(typeof self!=='undefined'?self:globalThis));
 const RK=(typeof module!=='undefined')?require('./rake.js'):S.RAKE,FLm=(typeof module!=='undefined')?require('./freight.js'):S.FL;
 function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
 function evalKeys(p){const r=RK.rake(p),e=FLm.energy(p,r),o=FLm.ops(p,p.wagons*p.payloadT),b=FLm.brake(p,r.massT),ec=FLm.econ(p,e,o,r);
  return{massT:r.massT,acc:r.acc,stopM:b.stopM,kWhKm:e.kWhPerKm,fleet:o.fleet,costPerNetTkm:ec.costPerNetTkm,margin:ec.margin};}
 function quant(a,q){const s=a.slice().sort((x,y)=>x-y),i=(s.length-1)*q,lo=Math.floor(i),hi=Math.ceil(i);return s[lo]+(s[hi]-s[lo])*(i-lo);}
 // spec: {keys:[param names], rel: relative half-width (0.1 = +-10 %), dist:'uniform'|'normal'}
 function run(p,spec,n,seed){const R=rng(seed||1),out={};const base=evalKeys(p);Object.keys(base).forEach(k=>out[k]=[]);
  for(let i=0;i<n;i++){const q={...p};spec.keys.forEach(k=>{const u=spec.dist==='normal'?(R()+R()+R()+R()-2)*Math.sqrt(3)/1.0:(R()*2-1);q[k]=p[k]*(1+spec.rel*u);});
   const e=evalKeys(q);for(const k in e)out[k].push(e[k]);}
  const stats={};for(const k in out){const a=out[k].filter(isFinite);stats[k]={base:base[k],mean:a.reduce((x,y)=>x+y,0)/a.length,p5:quant(a,.05),p50:quant(a,.5),p95:quant(a,.95),n:a.length,samples:out[k]};}
  return stats;}
 // one-at-a-time: change each key by +-rel and report the swing in each output
 function tornado(p,keys,rel,outKey){const rows=[];const b=evalKeys(p)[outKey];keys.forEach(k=>{if(!p[k])return;const lo=evalKeys({...p,[k]:p[k]*(1-rel)})[outKey],hi=evalKeys({...p,[k]:p[k]*(1+rel)})[outKey];rows.push({key:k,lo,hi,swing:Math.abs(hi-lo),base:b});});
  return rows.sort((a,c)=>c.swing-a.swing);}
 // Sobol indices (Saltelli sampling, Jansen estimators) on one output; each key varies uniformly +-rel.
 function sobol(p,keys,rel,outKey,N,seed){const R=rng(seed||1),k=keys.length;const mk=()=>keys.map(()=>R()*2-1);const A=[],B=[];for(let i=0;i<N;i++){A.push(mk());B.push(mk());}
  const ev=u=>{const q={...p};keys.forEach((kk,j)=>q[kk]=p[kk]*(1+rel*u[j]));return evalKeys(q)[outKey];};
  const fA=A.map(ev),fB=B.map(ev),all=fA.concat(fB),mean=all.reduce((a,b)=>a+b,0)/all.length,V=all.reduce((a,b)=>a+(b-mean)*(b-mean),0)/all.length;
  const S1=[],ST=[];keys.forEach((kk,j)=>{let s1=0,st=0;for(let i=0;i<N;i++){const AB=A[i].slice();AB[j]=B[i][j];const f=ev(AB);s1+=fB[i]*(f-fA[i]);st+=(fA[i]-f)*(fA[i]-f);}S1.push(V>0?s1/N/V:0);ST.push(V>0?st/(2*N)/V:0);});
  return{keys,S1,ST,variance:V,mean};}
 const api={rng,evalKeys,run,tornado,quant,sobol};
 if(typeof module!=='undefined')module.exports=api;else S.MC=api;
})();
