// Rake builder maths. All default parameter values are PLACEHOLDERS entered by the user, not sourced railway data.
(function(){
 const g=9.80665;
 function rake(p){
  const nL=p.locos,nW=p.wagons,mL=p.locoMassT,mW=p.wagonTareT+p.payloadT;
  const mass=(nL*mL+nW*mW)*1000;                 // kg
  const v=p.speedKmh/3.6;
  // Davis form R = A + B v + C v^2 [N], A,B,C per tonne for A,B and per (tonne) for C: user supplied
  const t=mass/1000, R_davis=t*(p.A+p.B*v)+p.C*t*v*v;
  const R_grade=mass*g*p.gradePct/100;
  const R_total=R_davis+R_grade;
  const TE_adh=p.mu*nL*mL*1000*g;                // N, adhesion limited
  const TE_av=Math.min(TE_adh,nL*p.locoMaxTEkN*1000);
  const acc=(TE_av-R_total)/(mass*(1+p.rotFrac)); // m/s2
  const axleLoadT=(mW)/p.wagonAxles;
  // largest gradient (%) the available TE can hold at this speed
  const gMax=(TE_av-R_davis)/(mass*g)*100;
  return{massT:t,lengthM:nL*p.locoLenM+nW*p.wagonLenM,R_davis,R_grade,R_total,TE_adh,TE_av,acc,axleLoadT,gMaxPct:gMax,
   limit:TE_adh<nL*p.locoMaxTEkN*1000?'adhesion':'motor',powerMW:TE_av*v/1e6};
 }
 if(typeof module!=='undefined')module.exports={rake};else (typeof window!=='undefined'?window:self).RAKE={rake};
})();
