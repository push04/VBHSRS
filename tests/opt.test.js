const O=require('../freight/js/physics/opt.js'),M=require('../freight/js/physics/mc.js');let f=0;
const ok=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+x));if(!c)f=1;},near=(a,b,t)=>Math.abs(a-b)<=t*Math.max(1e-9,Math.abs(b));
// brake fit recovers synthetic truth
const rows=[10,15,20,25,30].map(v=>({v,d:v*8+v*v/(2*0.6)}));const fb=O.fitBrake(rows);
ok('fitBrake recovers delay 8 s and decel 0.6',near(fb.delayS,8,1e-6)&&near(fb.decel,0.6,1e-6)&&fb.rmse<1e-6);
const dv=[5,10,15,20,25,30].map(v=>({v,r:2+0.03*v+0.006*v*v}));const fd=O.fitDavis(dv);ok('fitDavis recovers A,B,C',near(fd.A,2,1e-6)&&near(fd.B,.03,1e-6)&&near(fd.C,.006,1e-6));
const fa=O.fitArchard([1,2,3].map(km=>({km,vol:2e-4*100000*20*km/2.5e9*1e9})),100000,20,2.5e9);ok('fitArchard recovers k',near(fa.k,2e-4,1e-9));
ok('gamma(5)=24',near(O.gamma(5),24,1e-9));ok('gamma(0.5)=sqrt(pi)',near(O.gamma(.5),Math.sqrt(Math.PI),1e-9));
const p={locos:2,locoMassT:126,locoMaxTEkN:460,locoLenM:22,locoAxles:6,wagons:50,wagonTareT:22,payloadT:60,wagonLenM:13,wagonAxles:4,speedKmh:60,gradePct:.5,mu:.3,A:20,B:.3,C:.005,rotFrac:.05,
 tripKm:1000,driveEff:.85,avgSpeedKmh:50,avgFrac:.8,dwellH:1,turnH:2,headwayMin:30,brakeDecel:.5,brakeDelayS:10,energyPrice:7,crewPerH:1500,leasePerDay:3000,accessPerGtkm:.05,tariffPerNetTkm:1.2,
 couplerLimitKN:1000,wheelRadiusM:.46,railCrownRadiusM:.3,E:2.1e11,nu:.3,dynFactor:1.3,archardK:1e-4,hardnessPa:2.5e9,slideMperKm:1,refAxleT:20,damageExp:4,
 wearLimit:1e6,stopLimitM:1500,timeLimitH:48,axleLimitT:25,lengthLimitM:1500,reprofileCm3:50,weibullBeta:2,weibullEtaKm:600000,wheelCost:100000,reprofileCost:5000,maxReprofiles:4};
const o=O.optimise(p,{axleLoadT:[16,25],speedKmh:[30,100],wagons:[20,100,true],locos:[1,4,true]},1500,5);
ok('optimiser finds feasible design',o.best!=null&&o.feasibleCount>0);
const base=O.evalDesign(p,{});ok('optimum no worse than base cost',!o.best||o.best.cost<=base.cost+1e-9||!Object.values(base.c).every(v=>v<=1));
ok('optimum respects constraints',o.best&&Object.values(o.best.d.c).every(v=>v<=1+1e-9));
ok('pareto set non-dominated and non-empty',o.pareto.length>0&&o.pareto.every(a=>!o.pareto.some(b=>b!==a&&b.cost<=a.cost&&b.timeH<=a.timeH&&b.wear<=a.wear&&(b.cost<a.cost||b.timeH<a.timeH||b.wear<a.wear))));
const w=O.wheelLife(p,1e4);ok('weibull B10 = eta*(-ln .9)^(1/beta)',near(w.B10Km,600000*Math.pow(-Math.log(.9),.5),1e-9));ok('reprofile km = V/wear',near(w.reprofileKm,5e4/1e4,1e-9)||near(w.reprofileKm,50*1e3/1e4,1e-9));ok('R(eta)=exp(-1)',near(w.rel(600000),Math.exp(-1),1e-9));
const c=O.capacity({blockKm:5,trains:20,headwayMin:30,routeKm:200,speedsKmh:[60],dt:10,seed:1});ok('equal-speed trains with wide headway: no delay',c.finished&&c.meanDelayMin<1,c.meanDelayMin);
const c2=O.capacity({blockKm:5,trains:20,headwayMin:5,routeKm:200,speedsKmh:[40,80],dt:10,seed:1});ok('mixed speeds on short headway cause delay',c2.finished&&c2.meanDelayMin>c.meanDelayMin);
const sb=M.sobol({...p,tariffPerNetTkm:1.2},['tariffPerNetTkm','energyPrice','payloadT'],.1,'margin',400,3);
ok('sobol indices in plausible range, tariff largest',sb.S1[0]>sb.S1[1]&&sb.ST.every(x=>x>-0.1&&x<1.2),JSON.stringify(sb.S1));
process.exit(f);
