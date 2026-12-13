// Freight Lab dynamics: route trip simulation, longitudinal slack action, curving, Polach creep, lateral stability.
// Every default parameter used with these functions is a PLACEHOLDER; formulas are textbook.
(function(){
 const g=9.80665;
 const RAIL=(typeof module!=='undefined')?require('../../../learn/assets/rail.js'):window.RAIL;
 // ---- route: sections [{from,to,grad,vlim,radius}] in km ----
 function secAt(secs,km){for(const s of secs)if(km>=s.from&&km<s.to)return s;return null;}
 // Trip simulation with look-ahead braking limit profile, per leg between stops.
 // route: {km, secs, stops:[{km,dwellMin}] (optional, intermediate), vmaxKmh}; p: parameter set
 function trip(p,route,opt){opt=opt||{};const dt=opt.dt||1,ds=0.1;
  const m=(p.locos*p.locoMassT+p.wagons*(p.wagonTareT+p.payloadT))*1000,me=m*(1+p.rotFrac);
  const TEmax=Math.min(p.mu*p.locos*p.locoMassT*1000*g,p.locos*p.locoMaxTEkN*1000);
  const pts=[0,...(route.stops||[]).map(s=>s.km).filter(k=>k>0&&k<route.km).sort((a,b)=>a-b),route.km];
  const dwell={};(route.stops||[]).forEach(s=>dwell[s.km]=s.dwellMin||0);
  let t=0,E=0,Eregen=0,legs=[],log=[],stalled=false;
  for(let L=0;L<pts.length-1;L++){const a=pts[L],b=pts[L+1],n=Math.max(1,Math.round((b-a)/ds*1)),h=(b-a)/n;
   // limit profile at nodes a..b (km), backward braking pass to stop at b
   const lim=[];for(let i=0;i<=n;i++){const km=a+i*h,sc=secAt(route.secs||[],km);let v=route.vmaxKmh/3.6;if(sc&&sc.vlim)v=Math.min(v,sc.vlim/3.6);lim.push(v);}
   lim[n]=0;const bd=Math.max(0.05,p.brakeDecel);for(let i=n-1;i>=0;i--)lim[i]=Math.min(lim[i],Math.sqrt(lim[i+1]*lim[i+1]+2*bd*h*1000));
   let s=0,v=0,t0=t,E0=E,steps=0;const len=(b-a)*1000;
   while(s<len-1&&steps<200000){steps++;const i=Math.min(n,Math.floor(s/(h*1000))),vc=lim[i],km=a+s/1000,sc=secAt(route.secs||[],km),G=(sc&&sc.grad!=null?sc.grad:0)/100;
    const tv=m/1000,Rv=tv*(p.A+p.B*v)+p.C*tv*v*v,Rg=m*g*G,R=Rv+Rg;
    let F;const Tav=opt.powerMW?Math.min(TEmax,opt.powerMW*1e6/Math.max(v,1)):TEmax;
    if(v<vc-0.05)F=Tav;else if(v>vc+0.05)F=-(p.brakeDecel*m);else F=Math.min(R,Tav);
    const acc=(F-R)/me;let vn=Math.max(0,v+acc*dt);
    const vm=0.5*(v+vn);s+=vm*dt;
    if(F>0)E+=F*vm*dt/p.driveEff/3.6e6;else{Eregen+=Math.abs(F)*vm*dt*p.driveEff*(p.regenFrac||0)/3.6e6;}
    v=vn;t+=dt;if(steps>=199999)stalled=true;if(opt.log&&steps%5===0)log.push([a+s/1000,v*3.6,t,E-Eregen]);}
   legs.push({fromKm:a,toKm:b,timeS:t-t0,kWh:E-E0});t+=(dwell[b]||0)*60;}
  return{timeS:t,runS:t-(pts.slice(1,-1).reduce((x,k)=>x+(dwell[k]||0)*60,0)),kWhGross:E,kWhRegen:Eregen,kWhNet:E-Eregen,legs,log,stalled};}
 // ---- longitudinal slack action: chain of masses, loco at index 0, coupler with free play ----
 function slack(p,opt){opt=opt||{};const W=Math.round(p.wagons),N=W+1,dt=opt.dt||0.002,T=opt.T||30,mode=opt.mode||'traction';
  const mass=[p.locos*p.locoMassT*1000];for(let i=0;i<W;i++)mass.push((p.wagonTareT+p.payloadT)*1000);
  const x=new Float64Array(N),v=new Float64Array(N).fill(p.speedKmh/3.6),F=new Float64Array(N+1),Fprev=new Float64Array(N);
  const gap=p.slackM,kc=p.kcN,cc=p.ccN,ex=new Float64Array(N);const rec=[],mx={draft:0,buff:0,idxDraft:0};
  const TE=Math.min(p.mu*p.locos*p.locoMassT*1000*g,p.locos*p.locoMaxTEkN*1000);
  let tsave=0;
  for(let t=0;t<T;t+=dt){
   // couplers: F[i] between mass i-1 and i (i=1..N-1), positive = draft (tension)
   for(let i=1;i<N;i++){const e=(x[i-1]-x[i])-0;const rate=v[i-1]-v[i];let f=0;
     if(e>gap)f=kc*(e-gap)+cc*rate;else if(e<-gap)f=kc*(e+gap)+cc*rate;F[i]=f;}
   F[0]=0;F[N]=0;
   for(let i=0;i<N;i++){let f=F[i]-(i+1<N?F[i+1]:0);const tn=mass[i]/1000,vv=v[i];
     f-=tn*(p.A+p.B*vv)+p.C*tn*vv*vv+mass[i]*g*p.gradePct/100;               // resistance and grade
     if(mode==='traction'){if(i===0)f+=TE*Math.min(1,t/Math.max(p.tractRampS,1e-3))*(opt.frac||1);}
     else{const tb=(opt.t0||0.5)+i*p.brakeWaveS,k=Math.min(1,Math.max(0,(t-tb)/Math.max(p.brakeRiseS,1e-3)));f-=k*p.brakeDecel*mass[i]*(i===0?0:1);}
     v[i]=Math.max(0,v[i]+f/mass[i]*dt);x[i]+=v[i]*dt;}
   for(let i=1;i<N;i++){if(F[i]>mx.draft){mx.draft=F[i];mx.idxDraft=i;}if(-F[i]>mx.buff)mx.buff=-F[i];}
   if(t>=tsave){rec.push([t,F[1]/1000,F[N-1]/1000,v[0]*3.6,v[N-1]*3.6]);tsave+=0.1;}
  }
  return{maxDraftKN:mx.draft/1000,maxBuffKN:mx.buff/1000,idxDraft:mx.idxDraft,rec,vFirst:v[0],vLast:v[N-1],TE};}
 // ---- curving, hunting and derailment indicators ----
 function curving(p,vKmh,Rm){const v=vKmh/3.6;
  const aq=v*v/Rm,cantAcc=g*p.cantMm/1000/p.gaugeM,aLat=aq-cantAcc,deficiencyMm=aLat/g*p.gaugeM*1000;
  const hunt=2*Math.PI*Math.sqrt(p.b0*p.wheelRadiusM/p.conicity);              // Klingel wavelength
  const mu=p.muFlange,tanD=Math.tan(p.flangeDeg*Math.PI/180),nadal=(tanD-mu)/(1+mu*tanD);
  const cr=Math.hypot(p.b0/Rm,p.bogieWbM/(2*Rm));                              // indicative curving creepage
  return{aLat,deficiencyMm,huntWaveM:hunt,huntHz:v/hunt,nadal,creepage:cr,slideMperKm:cr*1000};}
 // ---- Polach tangential force vs creepage using RAIL.hertzEllipse ----
 function polach(p,Q,Vkmh,n){n=n||60;const ell=RAIL.hertzEllipse(Q,p.wheelRadiusM,Infinity,p.railCrownRadiusM,p.E,p.nu);
  const G=p.E/(2*(1+p.nu)),C=RAIL.kalkerC11(ell.a/ell.b),pp={Q,G,a:ell.a,b:ell.b,C,mu0:p.polachMu0,A:p.polachA,B:p.polachB};
  const pts=[];let best=0,at=0;for(let i=1;i<=n;i++){const s=i/n*0.05,F=RAIL.polach(s,Vkmh/3.6,pp);pts.push([s*100,F/Q]);if(F/Q>best){best=F/Q;at=s;}}
  return{a:ell.a,b:ell.b,p0:ell.p0,C,pts,muMax:best,sAtMax:at,ck:RAIL.curtiusKniffler(Vkmh)};}
 // ---- lateral stability (critical speed) with the shared passenger-vehicle model, parameters overridden ----
 function critical(p){const P=RAIL.defaultVehicle();P.lam=p.conicity;P.mc=p.carMassT*1000;P.kpx=p.kpx;P.kpy=p.kpy;P.ksy=p.ksy;P.csy=p.csy;P.r0=p.wheelRadiusM;
  const mdl=RAIL.buildLateral(P);return{vcritKmh:(()=>{const v=RAIL.criticalSpeed(P,mdl,5,100,40);return v==null?null:v*3.6;})()};}
 const api={g,secAt,trip,slack,curving,polach,critical,RAIL};
 if(typeof module!=='undefined')module.exports=api;else window.DYN=api;
})();
