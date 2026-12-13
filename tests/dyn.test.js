const D=require('../freight/js/physics/dyn.js'),{rake}=require('../freight/js/physics/rake.js');let f=0;
const ok=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'  '+x));if(!c)f=1;},near=(a,b,t)=>Math.abs(a-b)<=t*Math.max(1e-9,Math.abs(b));
const p={locos:1,locoMassT:100,locoMaxTEkN:300,wagons:20,wagonTareT:20,payloadT:60,wagonAxles:4,locoAxles:6,A:0,B:0,C:0,rotFrac:0,mu:.3,speedKmh:0,gradePct:0,brakeDecel:0.5,driveEff:1,regenFrac:0,
 kcN:5e7,ccN:1e5,slackM:0,tractRampS:0.5,brakeWaveS:0.05,brakeRiseS:0.5,wheelRadiusM:.46,railCrownRadiusM:.3,E:2.1e11,nu:.3,polachMu0:.5,polachA:.4,polachB:.6,
 gaugeM:1.676,cantMm:100,b0:.75,conicity:.15,muFlange:.3,flangeDeg:70,bogieWbM:2.0};
// trip on flat, no resistance: energy = KE at cruise + 0 (eff 1), distance covered
let r=D.trip(p,{km:20,secs:[],vmaxKmh:60},{dt:0.5});const m=1700e3,v=60/3.6;
ok('trip finishes, not stalled',!r.stalled&&r.timeS>0);
ok('trip time >= distance/vmax',r.timeS>=20000/v-1);
ok('flat frictionless energy ~ KE (traction only to cruise)',near(r.kWhGross,0.5*m*v*v/3.6e6,0.1),r.kWhGross+' vs '+0.5*m*v*v/3.6e6);
// grade adds potential energy: 1% over 20 km with enough TE
const rg=D.trip({...p,locoMaxTEkN:900,mu:1},{km:20,secs:[{from:0,to:20,grad:1}],vmaxKmh:30},{dt:0.5});
ok('uphill costs more than flat',rg.kWhGross>r.kWhGross*1.5);
// regen on downhill
const rd=D.trip({...p,regenFrac:0.5},{km:20,secs:[{from:0,to:20,grad:-1}],vmaxKmh:30},{dt:0.5});
ok('downhill regenerates energy',rd.kWhRegen>0);
// speed limit section slows trip
const rs=D.trip(p,{km:20,secs:[{from:5,to:15,vlim:20}],vmaxKmh:60},{dt:0.5});ok('section limit lengthens trip',rs.timeS>r.timeS);
// slack: no free play, steady coupler force i = m_behind * a
const sl=D.slack({...p,wagons:10,locoMaxTEkN:200,mu:1},{T:20,dt:0.001});
const a=200e3/(100e3+10*80e3),Fexp=10*80e3*a/1000;
const mid=sl.rec.filter(x=>x[0]>10).map(x=>x[1]),avg=mid.reduce((x,y)=>x+y,0)/mid.length;
ok('first coupler carries all wagons: m_behind*a',near(avg,Fexp,0.05),avg+' vs '+Fexp);
ok('free play raises peak draft force',D.slack({...p,wagons:10,locoMaxTEkN:200,mu:1,slackM:0.1},{T:20,dt:0.001}).maxDraftKN>sl.maxDraftKN*0.99);
const sb=D.slack({...p,wagons:10,speedKmh:60},{T:25,dt:0.001,mode:'brake'});
ok('braking: train slows',sb.vLast<60/3.6&&sb.vFirst<60/3.6);ok('braking produces buff forces',sb.maxBuffKN>0);
// curving
const c=D.curving(p,100,1000),aq=(100/3.6)**2/1000;
ok('lateral accel',near(c.aLat,aq-9.80665*0.1/1.676,1e-9));
ok('Klingel wavelength 2pi sqrt(b r/lam)',near(c.huntWaveM,2*Math.PI*Math.sqrt(.75*.46/.15),1e-9));
ok('Nadal at mu=0.3,70deg ~1.33',near(c.nadal,(Math.tan(70*Math.PI/180)-.3)/(1+.3*Math.tan(70*Math.PI/180)),1e-9)&&c.nadal>1.2&&c.nadal<1.5);
ok('tighter curve -> more creepage',D.curving(p,60,500).creepage>c.creepage);
// polach
const pc=D.polach(p,130e3,60);
ok('polach mu_eff positive and below mu0',pc.muMax>0&&pc.muMax<=0.5+1e-9,pc.muMax);
ok('polach force rises from zero',pc.pts[0][1]<pc.pts[10][1]);
ok('contact semi-axes sane (mm)',pc.a>1e-3&&pc.a<20e-3&&pc.b>1e-3&&pc.b<20e-3,pc.a+' '+pc.b);
process.exit(f);
