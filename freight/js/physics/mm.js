// Multimodal comparison (rail, road, air). Pure functions; every input comes from a sourced or flagged parameter set p.
(function(){
 const S=(typeof window!=='undefined'?window:(typeof self!=='undefined'?self:globalThis));
 const need=n=>typeof module!=='undefined'?require('./'+n+'.js'):null;
 const RK=need('rake')||S.RAKE,F=need('freight')||S.FL,O=need('opt')||S.OPT;
 const R=6371.0088;
 function haversine(la1,lo1,la2,lo2){const d=Math.PI/180,a=Math.sin((la2-la1)*d/2)**2+Math.cos(la1*d)*Math.cos(la2*d)*Math.sin((lo2-lo1)*d/2)**2;return 2*R*Math.asin(Math.sqrt(a));}
 // cargo kinds -> which modes are practical and whether temperature control or dangerous-goods handling applies
 const KINDS={
  general:{label:'General goods (packaged)',air:true,reefer:false,haz:false},
  container:{label:'Containerised cargo',air:false,reefer:false,haz:false},
  bulk:{label:'Dry bulk (coal, ore, grain, cement)',air:false,reefer:false,haz:false},
  liquid:{label:'Liquid bulk (petroleum, chemicals)',air:false,reefer:false,haz:false},
  auto:{label:'Automobiles and large vehicles',air:false,reefer:false,haz:false},
  chilled:{label:'Temperature controlled, chilled (fruit, vegetables, dairy)',air:true,reefer:true,haz:false},
  frozen:{label:'Temperature controlled, frozen',air:true,reefer:true,haz:false},
  hazardous:{label:'Hazardous / dangerous goods',air:true,reefer:false,haz:true,airRestricted:true},
  highvalue:{label:'High value or time critical',air:true,reefer:false,haz:false}};
 function trucks(p,tonnes,truck){return Math.ceil(tonnes/truck.payloadT);}
 // road leg (also used for first/last mile). km one way loaded; returns cost lines, hours, co2 kg
 function roadLeg(p,kind,tonnes,truck,km,opt){opt=opt||{};const K=KINDS[kind],n=trucks(p,tonnes,truck),eff=km*(1+(opt.noReturn?0:p.emptyReturn));
  const kmpl=truck.kmpl||p.truckKmpl,tollKm=truck.tollPerKm||p.tollPerKm,fuel=eff/kmpl*p.truckDiesel,toll=eff*tollKm,tyre=eff*p.tyreMaintPerKm,fixed=eff*p.truckFixedPerKm,days=km/p.truckKmPerDay,driver=Math.max(days,opt.minDays||0)*p.driverPerDay*(opt.noReturn?1:1+p.emptyReturn);
  const reefer=K.reefer?eff*p.reeferPerKm:0;let sub=fuel+toll+tyre+fixed+driver+reefer;const haz=K.haz?sub*p.hazSurcharge:0;
  const co2=eff/kmpl*p.dieselCO2PerL;
  return{n,lines:[['Diesel',fuel*n],['Tolls',toll*n],['Tyres and maintenance',tyre*n],['Vehicle fixed costs (depreciation, insurance, permits)',fixed*n],['Driver',driver*n],...(K.reefer?[['Refrigeration unit premium',reefer*n]]:[]),...(K.haz?[['Hazardous goods surcharge',haz*n]]:[])],
   cost:(sub+haz)*n,hours:days*24,co2Kg:co2*n,perTruckKm:(sub+haz)/eff,effKm:eff};}
 function air(p,m){const K=KINDS[m.kind],ac=m.aircraft,kg=m.tonnes*1000,flights=Math.ceil(m.tonnes/ac.payloadT);
  if(!K.air)return{feasible:false,reason:'Not practical by air for this cargo type'};
  const rate=(p.airBase+p.airSlope*m.airKm)*(K.reefer?p.airReeferFactor:1)*(K.haz?1+p.hazSurcharge:1);
  const freight=kg*rate,handling=kg*(p.airHandling*2+(p.airSurchargePerKg||0));
  const dr=roadLeg(p,m.kind,m.tonnes,m.truck,p.firstLastKm,{noReturn:true,minDays:0}),dr2=roadLeg(p,m.kind,m.tonnes,m.truck,p.firstLastKm,{noReturn:true});
  const fl=['Air freight rate (carrier price)',freight],hl=['Airport handling and carrier add-ons',handling],d1=['Truck to and from airports',dr.cost+dr2.cost];
  const hFlight=m.airKm/p.airSpeed,drH=2*p.firstLastKm/p.drayageSpeed*2;
  const hours=[['Flight (block)',hFlight],['Cargo acceptance, handling and release',p.airGroundH],['Truck to and from airports',drH]];
  const cost=freight+handling+dr.cost+dr2.cost,co2=p.efAir*m.tonnes*m.airKm/1000+dr.co2Kg+dr2.co2Kg;
  return{feasible:true,warn:K.airRestricted?'Dangerous goods are restricted on most flights; check carrier acceptance.':'',lines:[fl,hl,d1],hours,flights,cost,co2Kg:co2,ratePerKg:rate};}
 // piecewise-linear interpolation through (distance, rate) anchors taken at the top of each published slab
 function interp(an,x){if(x<=an[0][0])return an[0][1];for(let i=1;i<an.length;i++){if(x<=an[i][0]){const f=(x-an[i-1][0])/(an[i][0]-an[i-1][0]);return an[i-1][1]+f*(an[i][1]-an[i-1][1]);}}const n=an.length,sl=(an[n-1][1]-an[n-2][1])/(an[n-1][0]-an[n-2][0]);return an[n-1][1]+sl*(x-an[n-1][0]);}
 // Indian Railways tariff (what the shipper pays), before GST. T is data/rail_tariff.json
 function tariff(p,m,T,wagons){const cls=T.kindMap.map[m.kind],busy=p.railBusy?1:0,ds=1+p.railDs/100;
  if(cls==='FAK'){const teu=Math.ceil(m.tonnes/p.containerTeuTonnes),km=Math.max(m.railKm,T.minKm.container),base=teu*interp(T.fak.anchors,km),bsc=base*busy*p.railBscContainer/100,ntr=base+bsc,dsv=ntr*(ds-1);
   return{label:'Container FAK haulage, '+teu+' TEU',lines:[['Rail haulage (published container tariff)',base],['Busy season charge',bsc],['Development surcharge',dsv],['Container handling at both terminals',teu*(2*p.thcPerTeu+p.ticPerTeu)]],teu};}
  const f=T.classFactor.table[cls],km=Math.max(m.railKm,T.minKm.wagon),chT=Math.max(m.tonnes,wagons*m.wagon.payloadT*0.9),base=chT*f*interp(T.class100.anchors,km),bsc=base*busy*p.railBsc/100,ntr=base+bsc,dsv=ntr*p.railDs/100;
  return{label:'Goods tariff class '+cls,lines:[['Rail freight (goods tariff, class '+cls+')',base],['Busy season charge',bsc],['Development surcharge',dsv],['Terminal charges, both ends',chT*2*p.railTermPerT]],chT};}
 function rail(p,m){const K=KINDS[m.kind],w=m.wagon,N=Math.max(1,Math.round(w.rake||p.wagons)),wagons=Math.ceil(m.tonnes/w.payloadT),share=wagons/N,trains=Math.max(1,Math.ceil(wagons/N));
  const q={...p,wagons:N,wagonTareT:w.tareT,payloadT:w.payloadT,wagonAxles:w.axles,wagonLenM:w.lenM,tripKm:m.railKm,speedKmh:p.railCruiseKmh};
  const r=RK.rake(q),e=F.energy(q,r),h=F.hertz(q,r.axleLoadT),ar=F.archard(q,h.Q),wl=O.wheelLife(q,ar.volMm3PerKm),tk=F.track(q,r.axleLoadT);
  const kWhRake=e.tripKWh,spd=m.onDFC&&p.railSpeedDFC?p.railSpeedDFC:p.railSpeed,hoursRun=m.railKm/spd,days=(hoursRun+p.railTerminalH)/24;
  const gtkm=r.massT*m.railKm,wheels=(N*w.axles+p.locos*p.locoAxles)*2;
  const hire=p.wagonHirePerDay?N*days*p.wagonHirePerDay:days*p.leasePerDay;
  const parts={elec:kWhRake*p.elecPrice,crew:p.crewKmAllowance!=null?m.railKm*p.crewKmAllowance+hoursRun*3*p.crewWagePerH:hoursRun*p.crewPerH*2,lease:hire,wheel:wl.costPerKm*wheels*m.railKm,track:gtkm*p.accessPerGtkm,term:2*trains*p.terminalPerRake+2*m.tonnes*p.handlingPerT};
  const perRake=parts.elec+parts.crew+parts.lease+parts.wheel+parts.track;
  const dr=roadLeg(p,m.kind,m.tonnes,m.truck,p.firstLastKm,{noReturn:true}),dr2=roadLeg(p,m.kind,m.tonnes,m.truck,p.firstLastKm,{noReturn:true});
  const reeferC=K.reefer?m.tonnes*p.reeferRailPerTDay*(hoursRun+p.railTerminalH)/24:0;
  const opLines=[['Traction electricity',parts.elec*share],['Locomotive crew',parts.crew*share],['Wagon hire',parts.lease*share],['Wheel wear',parts.wheel*share],['Track access and wear',parts.track*share]];
  const opCost=opLines.reduce((a,x)=>a+x[1],0);
  const drLine=['Truck to and from rail terminals',dr.cost+dr2.cost];
  let lines,tar=null;const useTariff=!p.railBasis&&m.tariff;
  if(useTariff){tar=tariff(p,m,m.tariff,wagons);lines=[...tar.lines,drLine];}
  else{lines=[...opLines,['Terminal access and handling',parts.term],drLine];const hazC=K.haz?(perRake*share+parts.term)*p.hazSurcharge:0;if(K.haz)lines.push(['Hazardous goods surcharge',hazC]);}
  if(K.reefer)lines.push(['Refrigerated container power and monitoring',reeferC]);
  const cost=lines.reduce((a,x)=>a+x[1],0);
  const hours=[['Train running',hoursRun],['Terminal loading, marshalling and release',p.railTerminalH],['Truck to and from rail terminals',2*p.firstLastKm/p.drayageSpeed*2]];
  const co2=p.efRail*m.tonnes*m.railKm/1000+dr.co2Kg+dr2.co2Kg;
  return{feasible:true,warn:'',lines,hours,cost,co2Kg:co2,wagons,share,trains,kWh:kWhRake*share,massT:r.massT,axleT:r.axleLoadT,trackIdx:tk.trainIndex,wheelCostPerKm:wl.costPerKm,wearMm3PerKm:ar.volMm3PerKm,gtkm:gtkm*share,hold:r.acc>0,opLines,opCost,speedKmh:spd,basis:useTariff?'tariff':'operating cost',tariffLabel:tar&&tar.label,perTkmOp:opCost/(m.tonnes*m.railKm)};}
 // Vande Bharat distributed-power cargo trainset (prototype). Priced at a parcel-tariff proxy; see the vb* parameters for sources.
 const VBK=['general','container','chilled','frozen','highvalue'];
 function vb(p,m){const K=KINDS[m.kind];if(!p.vbPayloadT)return{feasible:false,reason:'Not configured'};
  if(VBK.indexOf(m.kind)<0)return{feasible:false,reason:'The cargo trainset carries palletised or containerised goods only'};
  const per=K.reefer?p.vbReeferT:p.vbPayloadT,trains=Math.max(1,Math.ceil(m.tonnes/per));
  const dr=roadLeg(p,m.kind,m.tonnes,m.truck,p.firstLastKm,{noReturn:true}),dr2=roadLeg(p,m.kind,m.tonnes,m.truck,p.firstLastKm,{noReturn:true});
  const hoursRun=m.railKm/p.vbSpeed,haul=m.tonnes*m.railKm*p.vbRatePerTkm,hand=2*m.tonnes*p.handlingPerT;
  const lines=[['Parcel train haulage (tariff proxy)',haul],['Handling at both terminals',hand],['Truck to and from stations',dr.cost+dr2.cost]];
  if(K.reefer)lines.push(['Refrigerated car power',m.tonnes*p.reeferRailPerTDay*(hoursRun+p.vbTerminalH)/24]);
  const cost=lines.reduce((a,x)=>a+x[1],0);
  const hours=[['Train running',hoursRun],['Terminal handling',p.vbTerminalH],['Truck to and from stations',2*p.firstLastKm/p.drayageSpeed*2]];
  return{feasible:true,warn:'Prototype service in trials: no tariff is published and the payload reports disagree (264 t against about 395 t). Price is a parcel-tariff proxy.',lines,hours,cost,co2Kg:p.vbEf*m.tonnes*m.railKm/1000+dr.co2Kg+dr2.co2Kg,trains,perTrain:per};}
 function road(p,m){const K=KINDS[m.kind];const L=roadLeg(p,m.kind,m.tonnes,m.truck,m.roadKm);
  return{feasible:true,warn:'',lines:L.lines,hours:[['Driving and rest (at '+p.truckKmPerDay+' km per day)',L.hours],['Loading and unloading',p.truckLoadH]],cost:L.cost,co2Kg:L.co2Kg,trucks:L.n,perTruckKm:L.perTruckKm,effKm:L.effKm};}
 function compare(p,m){const out={};out.rail=rail(p,m);out.vb=vb(p,m);out.road=road(p,m);out.air=air(p,m);
  ['rail','vb','road','air'].forEach(k=>{const o=out[k];if(!o.feasible)return;o.hoursTotal=o.hours.reduce((a,x)=>a+x[1],0);
   const inv=m.valuePerT*m.tonnes*(p.carryRate/100)*(o.hoursTotal/8760);if(inv>0)o.lines.push(['Cargo in-transit financing',inv]);o.cost+=inv;
   o.perT=o.cost/m.tonnes;o.perTkm=o.cost/(m.tonnes*(k==='air'?m.airKm:(k==='rail'||k==='vb')?m.railKm:m.roadKm));o.co2PerT=o.co2Kg/m.tonnes;});
  return out;}
 const api={haversine,KINDS,roadLeg,rail,vb,road,air,compare,interp,tariff,MODES:['rail','vb','road','air']};
 if(typeof module!=='undefined')module.exports=api;else S.MM=api;
})();
