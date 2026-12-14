const MM=require('../freight/js/physics/mm.js'),fs=require('fs'),path=require('path');let f=0;
const ok=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'  '+x));if(!c)f=1;},near=(a,b,t)=>Math.abs(a-b)<=t*Math.max(1e-9,Math.abs(b));
const D=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/multimodal.json'),'utf8')),AP=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/airports_in.json'),'utf8')).items;
const p={locos:2,locoMassT:126,locoMaxTEkN:460,locoLenM:22,locoAxles:6,wagons:58,wagonTareT:22,payloadT:60,wagonLenM:13,wagonAxles:4,speedKmh:60,gradePct:0.5,mu:.3,A:20,B:.3,C:.005,rotFrac:.05,
 tripKm:1000,driveEff:.85,crewPerH:1500,leasePerDay:3000,accessPerGtkm:.05,dynFactor:1.3,archardK:1e-4,hardnessPa:2.5e9,slideMperKm:1,wheelRadiusM:.46,railCrownRadiusM:.3,E:2.1e11,nu:.3,refAxleT:20,damageExp:4,couplerLimitKN:1000,
 brakeDecel:.5,brakeDelayS:10,reprofileCm3:1000,weibullBeta:2,weibullEtaKm:600000,wheelCost:100000,reprofileCost:5000,maxReprofiles:4,wearLimit:1e6,tariffPerNetTkm:1.2,energyPrice:7,avgSpeedKmh:50,dwellH:1,turnH:2,headwayMin:30,regenFrac:0};
D.params.forEach(q=>p[q.key]=q.v.value);
const get=(a,b)=>{const A=AP.find(x=>x.iata===a),B=AP.find(x=>x.iata===b);return MM.haversine(A.lat.value,A.lon.value,B.lat.value,B.lon.value);};
const dm=get('DEL','BOM');ok('Delhi-Mumbai great circle 1,100 to 1,200 km',dm>1100&&dm<1200,dm);
const dB=get('DEL','BLR');ok('Delhi-Bengaluru 1,650 to 1,800 km',dB>1650&&dB<1800,dB);
ok('haversine symmetric',near(get('DEL','BOM'),get('BOM','DEL'),1e-12));ok('haversine zero',get('DEL','DEL')===0);
const w=D.wagons.find(x=>x.id==='BOXNHL'),t=D.trucks.find(x=>x.id==='T18'),a=D.aircraft.find(x=>x.id==='A321');
const base={kind:'general',tonnes:1000,valuePerT:0,roadKm:1400,railKm:1300,airKm:dm,wagon:w,truck:t,aircraft:a};
const c=MM.compare(p,base);
for(const k of['rail','road','air']){const o=c[k];ok(k+' lines sum to total',o.feasible&&near(o.lines.reduce((x,y)=>x+y[1],0),o.cost,1e-9),o.cost);ok(k+' hours positive',o.hoursTotal>0);}
console.log('  rail cost/tkm',c.rail.perTkm.toFixed(2),'road',c.road.perTkm.toFixed(2),'air',c.air.perTkm.toFixed(2),'| rail h',c.rail.hoursTotal.toFixed(0),'road h',c.road.hoursTotal.toFixed(0),'air h',c.air.hoursTotal.toFixed(0));
const bhi=D.bench.find(b=>b.key==='truckFullHi').v.value;ok('road model cost per truck-km within 15% of the sourced fleet-cost band (38 to '+bhi+'; TERI mileage of 2.35 km per litre for over 40 t is lower than the blog example)',c.road.perTruckKm>=38&&c.road.perTruckKm<=bhi*1.15,c.road.perTruckKm);
ok('air time is shortest',c.air.hoursTotal<c.rail.hoursTotal&&c.air.hoursTotal<c.road.hoursTotal);
ok('air is the dearest per tonne',c.air.cost>c.road.cost&&c.air.cost>c.rail.cost);
ok('rail cost per net tkm within a factor 3 of the IR average yield 1.70',c.rail.perTkm>1.7/3&&c.rail.perTkm<1.7*3,c.rail.perTkm);
ok('air emits far more CO2 than rail',c.air.co2Kg>5*c.rail.co2Kg);
const bulk=MM.compare(p,{...base,kind:'bulk'});ok('bulk by air is infeasible',!bulk.air.feasible);
const ch=MM.compare(p,{...base,kind:'chilled',wagon:D.wagons.find(x=>x.id==='REEFER')});ok('chilled adds reefer line on road',ch.road.lines.some(l=>/Refrigeration/.test(l[0])));ok('chilled costs more than general by road',ch.road.cost>c.road.cost);
const hz=MM.compare(p,{...base,kind:'hazardous'});ok('hazardous adds surcharge lines',hz.road.lines.some(l=>/Hazardous/.test(l[0]))&&hz.rail.lines.some(l=>/Hazardous/.test(l[0]))&&hz.air.warn);
const v=MM.compare(p,{...base,valuePerT:200000});ok('cargo value adds financing, more for slower mode',v.road.lines.some(l=>/financing/.test(l[0]))&&v.road.cost-c.road.cost>v.air.cost-c.air.cost);
const half=MM.compare(p,{...base,tonnes:500});ok('half the cargo costs less by every mode',half.rail.cost<c.rail.cost&&half.road.cost<c.road.cost&&half.air.cost<c.air.cost);
const e=MM.compare({...p,elecPrice:12.96},base);ok('higher electricity price raises rail cost only in electricity line',e.rail.cost>c.rail.cost&&near(e.road.cost,c.road.cost,1e-12));
const s2=MM.compare({...p,railSpeed:15},base);ok('slower rail speed raises rail time',s2.rail.hoursTotal>c.rail.hoursTotal);
const TF=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/rail_tariff.json'),'utf8'));
// the research output's worked example: Delhi to Mumbai 1,384 km, 58-wagon BCNHL rake carrying 4,106 t, class 130, busy season: base 7,462,655
const bc=D.wagons.find(x=>x.id==='BCNHL');const tc=MM.compare({...p,railBasis:0,railBusy:1},{...base,tonnes:4106,railKm:1384,roadKm:1428,wagon:bc,tariff:TF});
ok('tariff base freight within 2% of the published worked example (7,462,655)',near(tc.rail.lines[0][1],7462655,0.02),tc.rail.lines[0][1]);
ok('tariff lines include busy season, surcharge and terminal charges',tc.rail.lines.slice(1,4).every(l=>l[1]>0)&&tc.rail.basis==='tariff');
const cc=MM.compare({...p,railBasis:0,railBusy:1},{...base,kind:'container',tonnes:1980,railKm:1384,wagon:D.wagons.find(x=>x.id==='CRT'),tariff:TF});
ok('container haulage for 90 TEU within 2% of 2,639,700',near(cc.rail.lines[0][1],2639700,0.02),cc.rail.lines[0][1]);
const ob=MM.compare({...p,railBasis:1},{...base,tariff:TF});ok('operating cost basis switches the lines',ob.rail.basis==='operating cost'&&ob.rail.lines.some(l=>/Traction electricity/.test(l[0])));
ok('operating cost lines always reported',tc.rail.opLines.length===5&&tc.rail.opCost>0);
const bsc0=MM.compare({...p,railBasis:0,railBusy:0},{...base,tonnes:4106,railKm:1384,wagon:bc,tariff:TF});ok('no busy season lowers tariff',bsc0.rail.cost<tc.rail.cost);
const dfc=MM.compare(p,{...base,onDFC:true});ok('dedicated corridor speed shortens rail time',dfc.rail.hoursTotal<c.rail.hoursTotal);
ok('wagon hire follows the interchange rate',c.rail.opLines.find(l=>l[0]==='Wagon hire')[1]>10000);
ok('every truck has a sourced mileage and toll',D.trucks.every(t=>t.kmpl>0&&t.tollPerKm>0));
ok('truck payload does not exceed its legal gross weight',D.trucks.every(t=>t.payloadT<t.gvwT||t.gvwT===undefined));
process.exit(f);
