// Station positions on the schematic: snaps each station label to the nearest station symbol. Usage: node tests/mk_schematic.js path/to/svg
const fs=require('fs');const s=fs.readFileSync(process.argv[2],'utf8');
const st=s.slice(s.indexOf('<g id="station">'));
const dots=[];let m;
const re=/<circle[^>]*cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g;while((m=re.exec(st))){const r=+m[3];if(r>=1.3)dots.push([+m[1],+m[2],r>=2.1?2:1]);}
const ur=/<use xlink:href="#(New_Symbol_[0-9]+|es|sd)"[^>]*transform="matrix\(([^)]*)\)"/g;
while((m=ur.exec(st))){if(m[1]==='New_Symbol_3'||m[1]==='New_Symbol_8')continue;const p=m[2].trim().split(/\s+/).map(Number);dots.push([p[4],p[5],2]);}
const rr=/<rect[^>]*x="([\d.]+)" y="([\d.]+)"[^>]*width="(3\.5|4|4\.89)"/g;let w;while((w=rr.exec(st)))dots.push([+w[1]+1.75,+w[2]+1.75,2]);
console.log('dots',dots.length);
const t=s.slice(s.indexOf('id="main"'));const lab=[];const gre=/<g>\s*((?:<text[\s\S]*?<\/text>\s*)+)<\/g>/g;let g;
while((g=gre.exec(t))){const tre=/<text transform="matrix\(([^)]*)\)"[^>]*>([\s\S]*?)<\/text>/g;let mm,name='',pos=null;
 while((mm=tre.exec(g[1]))){const p=mm[1].trim().split(/\s+/).map(Number);if(!pos)pos=[p[4],p[5]];name+=mm[2].replace(/<[^>]+>/g,'');}
 lab.push([name.replace(/\s+/g,' ').trim(),pos[0],pos[1]]);}
const co=JSON.parse(fs.readFileSync('data/corridors.json','utf8'));
const NM={NDLS:'Delhi*',MTJ:'Mathura',AGC:'Agra',GWL:'Gwalior',JHS:'Jhansi',KOTA:'Kota',RTM:'Ratlam',BRC:'Vadodara',ST:'Surat',BCT:'Mumbai',LTT:'Mumbai',CNB:'Kanpur',ALD:'Allahabad',DDU:'Varanasi',GAYA:'Gaya',DHN:'Dhanbad',ASN:'Asansol',HWH:'Kolkata',BPL:'Bhopal',NGP:'Nagpur',BZA:'Vijayawada',MAS:'Chennai',PUNE:'Pune',SUR:'Solapur',R:'Raipur',RJY:'Rajahmundry',GHY:'Guwahati',ADI:'Ahmedabad',AII:'Ajmer',JP:'Jaipur',UMB:'Ambala',LDH:'Ludhiana',KGP:'Kharagpur',MLDT:'Malda',NJP:'Siliguri',BSP:'Bilaspur',G:'Gondia',BSL:'Bhusawal',TATA:'Tatanagar',DURG:'Durg',GIMB:'Gandhidam',PNP:'Panipat',RE:'Rewari',ABR:'Abu Road',PNU:'Palanpur',WL:'Warangal',RU:'Renigunta',GTL:'Guntakal',RC:'Raichur',NLR:'Nellore',VSKP:'Vishakapatnam',BBS:'Bhubaneshwar',BPQ:'Balharshah'};
const cand=[];
for(const k of Object.keys(co.stations)){const n=NM[k];let l=n==='Delhi*'?['Delhi',281.2,293]:lab.find(x=>x[0].toLowerCase()===n.toLowerCase())||lab.find(x=>x[0].toLowerCase().startsWith(n.split(' ')[0].toLowerCase()+' ')||x[0].toLowerCase()===n.split(' ')[0].toLowerCase());
 if(!l){console.log(k,n,'NOLABEL');continue;}
 const wd=l[0].length*3.2,anc=[[l[1],l[2]-2],[l[1]+wd/2,l[2]-2],[l[1]+wd,l[2]-2],[l[1]-3,l[2]-2]];
 dots.forEach((d,di)=>{const dist=Math.min(...anc.map(q=>Math.hypot(d[0]-q[0],d[1]-q[1])));const lim=d[2]===2?12:8;if(dist<=lim)cand.push([dist+(d[2]===2?0:2),k,di,l]);});
 co.stations[k]._l=l;}
cand.sort((a,b)=>a[0]-b[0]);const used=new Set(),done={NDLS:1},res={NDLS:[270,292.3]};dots.forEach((d,di)=>{if(Math.hypot(d[0]-270,d[1]-292.3)<1)used.add(di);});
for(const c of cand){if(done[c[1]]||used.has(c[2]))continue;done[c[1]]=1;used.add(c[2]);res[c[1]]=[+dots[c[2]][0].toFixed(1),+dots[c[2]][1].toFixed(1)];}
for(const k of Object.keys(co.stations)){if(res[k])continue;const l=co.stations[k]._l;if(!l)continue;res[k]=[+(l[1]-1).toFixed(1),+(l[2]-2).toFixed(1)];console.log('FALLBACK label',k,l.join(','));}
console.log(Object.keys(res).length);
const out=require('path').join(__dirname,'..','data','schematic.json');fs.writeFileSync(out,JSON.stringify({schema:'freight-schematic-v2',source:'Wikimedia Commons: Railway network map of India - Schematic.svg',note:'Positions snapped from label anchors to the nearest station symbol in the SVG (fallback: label anchor). Schematic is not to scale. Confidence estimate.',viewBox:[879.08,964.6],pos:res}));
