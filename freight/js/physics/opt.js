// Optimiser, wheel life, calibration and capacity models. All parameters are user-entered placeholders.
(function(){
 const S=(typeof window!=='undefined'?window:(typeof self!=='undefined'?self:globalThis));
 const need=n=>typeof module!=='undefined'?require('./'+n+'.js'):null;
 const RK=need('rake')||S.RAKE,F=need('freight')||S.FL,M=need('mc')||S.MC;
 // ---- evaluate a design point: returns outputs and constraint ratios (<=1 is OK) ----
 function evalDesign(p,x){const q={...p,...x};if(x.speedKmh!=null)q.avgSpeedKmh=x.speedKmh*(p.avgFrac||0.8);
  q.payloadT=x.axleLoadT?x.axleLoadT*q.wagonAxles-q.wagonTareT:q.payloadT;
  const r=RK.rake(q),e=F.energy(q,r),o=F.ops(q,q.wagons*q.payloadT),b=F.brake(q,r.massT),cp=F.coupler(q,Math.max(0,r.acc)),ec=F.econ(q,e,o,r);
  const Q=r.axleLoadT*1000*F.g/2*q.dynFactor,wear=F.archard(q,Q).volMm3PerKm,tk=F.track(q,r.axleLoadT);
  return{q,cost:ec.costPerNetTkm,timeH:o.runH,wear,
   c:{wear:wear/p.wearLimit,coupler:cp.ratio,stop:b.stopM/p.stopLimitM,time:o.runH/p.timeLimitH,axle:r.axleLoadT/p.axleLimitT,hold:r.acc>0?0:2,length:r.lengthM/p.lengthLimitM}};}
 function feasible(d){return Object.values(d.c).every(v=>isFinite(v)&&v<=1);}
 // random search then pattern refinement; vars: {key:[lo,hi,int?]}
 function optimise(p,vars,n,seed){const R=M.rng(seed||1),keys=Object.keys(vars);const draw=()=>{const x={};keys.forEach(k=>{const[lo,hi,int]=vars[k];let v=lo+R()*(hi-lo);x[k]=int?Math.round(v):v;});return x;};
  const pts=[];let best=null;for(let i=0;i<n;i++){const x=draw(),d=evalDesign(p,x);pts.push({x,cost:d.cost,timeH:d.timeH,wear:d.wear,ok:feasible(d)});if(feasible(d)&&(!best||d.cost<best.cost))best={x,cost:d.cost,timeH:d.timeH,wear:d.wear,d};}
  if(best){let step=0.1;for(let it=0;it<60;it++){let imp=false;keys.forEach(k=>{[-1,1].forEach(sg=>{const[lo,hi,int]=vars[k];let v=best.x[k]+sg*step*(hi-lo);v=Math.min(hi,Math.max(lo,v));if(int)v=Math.round(v);const x={...best.x,[k]:v},d=evalDesign(p,x);if(feasible(d)&&d.cost<best.cost-1e-12){best={x,cost:d.cost,timeH:d.timeH,wear:d.wear,d};imp=true;}});});if(!imp)step/=2;if(step<1e-4)break;}}
  const ok=pts.filter(a=>a.ok);const pareto=ok.filter(a=>!ok.some(b=>b!==a&&b.cost<=a.cost&&b.timeH<=a.timeH&&b.wear<=a.wear&&(b.cost<a.cost||b.timeH<a.timeH||b.wear<a.wear)));
  return{best,pareto,feasibleCount:ok.length,total:n};}
 // ---- wheel life: wear-driven reprofiling plus Weibull scrap failures ----
 function wheelLife(p,wearVolPerKm){const rep=p.reprofileCm3*1e3/wearVolPerKm,beta=p.weibullBeta,eta=p.weibullEtaKm;
  const B10=eta*Math.pow(-Math.log(0.9),1/beta),mean=eta*gamma(1+1/beta),rel=km=>Math.exp(-Math.pow(km/eta,beta));
  const reps=Math.max(0,Math.floor(mean/rep)),life=Math.min(mean,rep*(p.maxReprofiles+1));
  const costPerKm=(reps*p.reprofileCost*Math.min(1,1)+p.wheelCost)/Math.max(life,1);
  return{reprofileKm:rep,B10Km:B10,meanKm:mean,reprofilesBeforeScrap:Math.min(reps,p.maxReprofiles),lifeKm:life,costPerKm,rel};}
 function gamma(z){const g=7,c=[0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];if(z<.5)return Math.PI/(Math.sin(Math.PI*z)*gamma(1-z));z-=1;let a=c[0];const t=z+g+.5;for(let i=1;i<g+2;i++)a+=c[i]/(z+i);return Math.sqrt(2*Math.PI)*Math.pow(t,z+.5)*Math.exp(-t)*a;}
 // ---- calibration by least squares ----
 function polyfit2(x,y){const n=x.length;let s=[0,0,0,0,0],t=[0,0,0];for(let i=0;i<n;i++){let p=1;for(let k=0;k<5;k++){s[k]+=p;if(k<3)t[k]+=p*0+y[i]*Math.pow(x[i],k);p*=x[i];}}
  const A=[[s[0],s[1],s[2]],[s[1],s[2],s[3]],[s[2],s[3],s[4]]];return solve3(A,t);}
 function solve3(A,b){const M2=A.map((r,i)=>[...r,b[i]]);for(let i=0;i<3;i++){let p=i;for(let r=i+1;r<3;r++)if(Math.abs(M2[r][i])>Math.abs(M2[p][i]))p=r;[M2[i],M2[p]]=[M2[p],M2[i]];for(let r=i+1;r<3;r++){const k=M2[r][i]/M2[i][i];for(let c=i;c<4;c++)M2[r][c]-=k*M2[i][c];}}const x=[0,0,0];for(let i=2;i>=0;i--){let su=M2[i][3];for(let c=i+1;c<3;c++)su-=M2[i][c]*x[c];x[i]=su/M2[i][i];}return x;}
 // measured: [{v (m/s), d (m)}] -> brake delay and deceleration:  d = v*t + v^2/(2a)  (linear in t and 1/(2a))
 function fitBrake(rows){let a11=0,a12=0,a22=0,b1=0,b2=0;rows.forEach(r=>{const u=r.v,w=r.v*r.v;a11+=u*u;a12+=u*w;a22+=w*w;b1+=u*r.d;b2+=w*r.d;});const det=a11*a22-a12*a12,t=(b1*a22-b2*a12)/det,k=(a11*b2-a12*b1)/det;
  const decel=1/(2*k),res=rows.map(r=>r.d-(r.v*t+r.v*r.v*k));return{delayS:t,decel,rmse:Math.sqrt(res.reduce((s,x)=>s+x*x,0)/rows.length),res};}
 // measured resistance per tonne [N/t] at speed v (m/s) -> Davis A,B,C
 function fitDavis(rows){const c=polyfit2(rows.map(r=>r.v),rows.map(r=>r.r)),res=rows.map(r=>r.r-(c[0]+c[1]*r.v+c[2]*r.v*r.v));return{A:c[0],B:c[1],C:c[2],rmse:Math.sqrt(res.reduce((s,x)=>s+x*x,0)/rows.length),res};}
 // measured wear volume [mm3] vs distance [km], load N, sliding m/km, hardness -> Archard k (through origin)
 function fitArchard(rows,wheelLoadN,slideMperKm,hardnessPa){let sxy=0,sxx=0;rows.forEach(r=>{const x=wheelLoadN*slideMperKm*r.km/hardnessPa*1e9;sxy+=x*r.vol;sxx+=x*x;});const k=sxy/sxx,res=rows.map(r=>r.vol-k*wheelLoadN*slideMperKm*r.km/hardnessPa*1e9);return{k,rmse:Math.sqrt(res.reduce((s,x)=>s+x*x,0)/rows.length),res};}
 // ---- capacity: trains following on a double line with fixed blocks ----
 function capacity(o){const{blockKm,trains,headwayMin,routeKm,speedsKmh,dt,seed}=o;const R=M.rng(seed||1),nb=Math.ceil(routeKm/blockKm),occ=new Array(nb).fill(-1);const T=[];
  for(let i=0;i<trains;i++)T.push({id:i,dep:i*headwayMin*60,pos:0,v:0,vmax:speedsKmh[Math.floor(R()*speedsKmh.length)]/3.6,done:null,wait:0,started:false});
  const ideal=T.map(t=>t.dep+routeKm*1000/t.vmax);let tm=0;const ds=dt||5;
  while(T.some(t=>t.done==null)&&tm<7*86400){tm+=ds;
   T.forEach(t=>{if(t.done!=null)return;if(!t.started){if(tm>=t.dep){t.started=true;}else return;}
    const b=Math.min(nb-1,Math.floor(t.pos/(blockKm*1000))),nextB=b+1;const blocked=nextB<nb&&occ[nextB]>=0&&occ[nextB]!==t.id&&(t.pos+t.vmax*ds)>=nextB*blockKm*1000-1;
    if(blocked){t.v=0;t.wait+=ds;}else{t.v=Math.min(t.vmax,t.v+0.3*ds);t.pos+=t.v*ds;}
    const nb2=Math.min(nb-1,Math.floor(t.pos/(blockKm*1000)));if(occ[b]===t.id&&nb2!==b)occ[b]=-1;occ[nb2]=t.id;
    if(t.pos>=routeKm*1000){occ[nb2]=-1;t.done=tm;}});}
  const delays=T.map((t,i)=>(t.done??tm)-ideal[i]);const spanH=(Math.max(...T.map(t=>t.done??tm))-T[0].dep)/3600;
  return{delaysMin:delays.map(d=>d/60),meanDelayMin:delays.reduce((a,b)=>a+b,0)/delays.length/60,maxDelayMin:Math.max(...delays)/60,waitMin:T.map(t=>t.wait/60),throughputPerH:trains/spanH,spanH,finished:T.every(t=>t.done!=null)};}
 const api={evalDesign,optimise,wheelLife,fitBrake,fitDavis,fitArchard,capacity,gamma};
 if(typeof module!=='undefined')module.exports=api;else S.OPT=api;
})();
