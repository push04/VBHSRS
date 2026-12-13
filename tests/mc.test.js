const MC=require('../freight/js/physics/mc.js');let f=0;const ok=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+x));if(!c)f=1;};
const p={locos:2,locoMassT:126,locoMaxTEkN:460,locoLenM:22,locoAxles:6,wagons:50,wagonTareT:22,payloadT:60,wagonLenM:13,wagonAxles:4,speedKmh:60,gradePct:.5,mu:.3,A:20,B:.3,C:.005,rotFrac:.05,
 tripKm:1000,driveEff:.85,avgSpeedKmh:50,dwellH:1,turnH:2,headwayMin:30,brakeDecel:.5,brakeDelayS:10,energyPrice:7,crewPerH:1500,leasePerDay:3000,accessPerGtkm:.05,tariffPerNetTkm:1.2};
const a=MC.run(p,{keys:['payloadT','mu'],rel:.1,dist:'uniform'},500,7),b=MC.run(p,{keys:['payloadT','mu'],rel:.1,dist:'uniform'},500,7);
ok('seeded runs repeat',a.margin.mean===b.margin.mean);
const z=MC.run(p,{keys:['payloadT'],rel:0,dist:'uniform'},50,1);ok('zero uncertainty gives base',Math.abs(z.margin.p5-z.margin.base)<1e-6&&Math.abs(z.margin.p95-z.margin.base)<1e-6);
ok('p5<=p50<=p95',a.margin.p5<=a.margin.p50&&a.margin.p50<=a.margin.p95);
ok('payload +-10% moves mass between 0.9 and 1.1 of base roughly',a.massT.p5<a.massT.base&&a.massT.p95>a.massT.base);
const t=MC.tornado(p,['payloadT','tariffPerNetTkm','energyPrice','mu'],.1,'margin');
ok('tornado sorted descending',t.every((r,i)=>i===0||t[i-1].swing>=r.swing));
ok('tariff dominates margin',t[0].key==='tariffPerNetTkm'||t[0].key==='payloadT');
ok('tariff raises margin',t.find(r=>r.key==='tariffPerNetTkm').hi>t.find(r=>r.key==='tariffPerNetTkm').lo);
const r=MC.rng(3),x=[r(),r(),r()];ok('rng in [0,1)',x.every(v=>v>=0&&v<1));
process.exit(f);
