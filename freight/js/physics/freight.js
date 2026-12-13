// Freight Lab maths beyond the rake. Pure functions of a parameter object p (SI-ish, units noted).
// Every default parameter in the UI is a PLACEHOLDER; formulas are textbook, not RDSO-approved methods.
(function(){
 const g=9.80665;
 // Braking: stopping distance from speed v with delay then constant deceleration; grade>0 is uphill (helps).
 function brake(p,massT){const v=p.speedKmh/3.6,a=p.brakeDecel+g*p.gradePct/100;
  const dDelay=v*p.brakeDelayS;const dBrake=a>0?v*v/(2*a):Infinity;
  return{stopM:dDelay+dBrake,delayM:dDelay,brakeM:dBrake,stopS:a>0?p.brakeDelayS+v/a:Infinity,aEff:a,
   brakeForceKN:massT*1000*p.brakeDecel/1000};}
 // Coupler force at the first wagon (draw-gear) while accelerating with acceleration acc [m/s2].
 function coupler(p,acc){const mW=p.wagons*(p.wagonTareT+p.payloadT)*1000,v=p.speedKmh/3.6,t=mW/1000;
  const Rw=t*(p.A+p.B*v)+p.C*t*v*v+mW*g*p.gradePct/100;
  const F=mW*acc*(1+p.rotFrac)+Rw;return{forceKN:F/1000,limitKN:p.couplerLimitKN,ratio:F/1000/p.couplerLimitKN};}
 // Hertz point contact, sphere-on-sphere approximation, equivalent radius R. Q = wheel load [N].
 function hertz(p,axleLoadT){const Q=axleLoadT*1000*g/2*p.dynFactor;
  const R=1/(1/p.wheelRadiusM+1/p.railCrownRadiusM),Es=1/(2*(1-p.nu*p.nu)/p.E);  // E* for equal materials
  const a=Math.cbrt(3*Q*R/(4*Es)),pmax=3*Q/(2*Math.PI*a*a);return{Q,a,pmax,pmaxMPa:pmax/1e6};}
 // Archard: V = k F s / H, per km of running with sliding distance s_km metres per km.
 function archard(p,wheelLoadN){const V=p.archardK*wheelLoadN*p.slideMperKm/p.hardnessPa;return{volMm3PerKm:V*1e9};}
 // Track damage: relative to reference axle load via power law (exponent p.damageExp, commonly quoted 4).
 function track(p,axleLoadT){const rel=Math.pow(axleLoadT/p.refAxleT,p.damageExp);return{relPerAxle:rel,trainIndex:rel*(p.wagons*p.wagonAxles+p.locos*p.locoAxles)};}
 // Energy for a steady-speed trip. R_total [N], v from p, tripKm, drivetrain efficiency, regen fraction on downhill ignored.
 function energy(p,r){const eta=p.driveEff,kWhPerKm=r.R_total*1000/eta/3.6e6;
  const trip=kWhPerKm*p.tripKm,gtkm=r.massT*p.tripKm;
  return{kWhPerKm,tripKWh:trip,kWhPer1000Gtkm:gtkm>0?trip/gtkm*1000:0,netTkm:p.wagons*p.payloadT*p.tripKm};}
 // Operations: cycle time and daily capacity from average speed, dwell and headway.
 function ops(p,payloadTotalT){const run=p.tripKm/p.avgSpeedKmh;const cycle=2*(run+p.dwellH)+p.turnH;
  const trainsPerDir=Math.floor(24*60/p.headwayMin);const fleet=Math.ceil(cycle*trainsPerDir/24);
  return{runH:run,cycleH:cycle,trainsPerDirPerDay:trainsPerDir,fleet,tonnesPerDayPerDir:trainsPerDir*payloadTotalT};}
 // Economics per trip (currency units are whatever the user enters).
 function econ(p,e,o,r){const net=e.netTkm,gtkm=r.massT*p.tripKm;
  const energyC=e.tripKWh*p.energyPrice,crew=o.runH*p.crewPerH,lease=(o.cycleH/24)*p.leasePerDay,access=gtkm*p.accessPerGtkm;
  const cost=energyC+crew+lease+access,rev=net*p.tariffPerNetTkm;
  return{energyC,crew,lease,access,cost,rev,margin:rev-cost,costPerNetTkm:net>0?cost/net:0};}
 const api={g,brake,coupler,hertz,archard,track,energy,ops,econ};
 if(typeof module!=='undefined')module.exports=api;else (typeof window!=='undefined'?window:self).FL=api;
})();
