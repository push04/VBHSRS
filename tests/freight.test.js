const F=require('../freight/js/physics/freight.js'),{rake}=require('../freight/js/physics/rake.js');let f=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)f=1;},near=(a,b,t=1e-6)=>Math.abs(a-b)<=t*Math.max(1,Math.abs(b));
const p={locos:1,locoMassT:100,wagons:10,wagonTareT:20,payloadT:60,wagonAxles:4,locoAxles:6,locoMaxTEkN:400,locoLenM:20,wagonLenM:10,A:2,B:0,C:0,rotFrac:0,mu:.3,
 speedKmh:36,gradePct:0,brakeDecel:0.5,brakeDelayS:10,couplerLimitKN:1000,wheelRadiusM:.5,railCrownRadiusM:.3,E:2.1e11,nu:.3,dynFactor:1,archardK:1e-4,hardnessPa:2e9,slideMperKm:10,
 refAxleT:20,damageExp:4,tripKm:100,driveEff:.8,avgSpeedKmh:50,dwellH:1,turnH:2,headwayMin:60,energyPrice:6,crewPerH:1000,leasePerDay:2400,accessPerGtkm:0.1,tariffPerNetTkm:1.5};
let b=F.brake(p,900);ok('stop = v*t + v2/2a (10*10 + 100/1)',near(b.stopM,200));
ok('uphill shortens stop',F.brake({...p,gradePct:1},900).stopM<b.stopM);
ok('no brake on steep downhill => Infinity',F.brake({...p,gradePct:-10},900).stopM===Infinity);
const r=rake({...p,speedKmh:36});
ok('coupler at zero accel = wagon resistance',near(F.coupler(p,0).forceKN,800*2/1000));
const h=F.hertz(p,20);const Q=20000*F.g/2,R=1/(1/.5+1/.3),Es=2.1e11/(2*(1-.09)),a=Math.cbrt(3*Q*R/(4*Es));
ok('hertz a',near(h.a,a));ok('hertz pmax = 3Q/2pi a2',near(h.pmax,3*Q/(2*Math.PI*a*a)));
ok('archard V=kFs/H',near(F.archard(p,1e5).volMm3PerKm,1e-4*1e5*10/2e9*1e9));
ok('track 4th power: 22.5t vs 20t',near(F.track(p,22.5).relPerAxle,Math.pow(1.125,4)));
ok('track doubles load -> 16x',near(F.track(p,40).relPerAxle,16));
const e=F.energy(p,r);ok('energy kWh/km = R*1000/eta/3.6e6',near(e.kWhPerKm,r.R_total*1000/.8/3.6e6));
ok('net tkm',e.netTkm===10*60*100);
const o=F.ops(p,600);ok('cycle = 2*(2+1)+2 = 8',near(o.cycleH,8));ok('24 trains/dir',o.trainsPerDirPerDay===24);ok('fleet = ceil(8*24/24)=8',o.fleet===8);
const c=F.econ(p,e,o,r);ok('cost sum',near(c.cost,c.energyC+c.crew+c.lease+c.access));ok('margin',near(c.margin,c.rev-c.cost));
process.exit(f);
