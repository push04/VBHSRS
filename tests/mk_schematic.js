// Maps corridor station codes to label positions read from the Wikimedia Commons schematic SVG (Railway network map of India - Schematic).
// Positions are label anchors (approximate, map is not to scale). Output: data/schematic.json
const fs=require('fs'),path=require('path');
const svgPath=process.argv[2];const out=path.join(__dirname,'..','data','schematic.json');
const s=fs.readFileSync(svgPath,'utf8');
const t=s.slice(s.indexOf('id="sbold"'),s.indexOf('id="min"'));
const labs=[];const gre=/<g>\s*((?:<text[\s\S]*?<\/text>\s*)+)<\/g>/g;let g;
while((g=gre.exec(t))){const tre=/<text transform="matrix\(([^)]*)\)"[^>]*>([\s\S]*?)<\/text>/g;let m,name='',pos=null;
 while((m=tre.exec(g[1]))){const p=m[1].trim().split(/\s+/).map(Number);if(!pos)pos=[p[4],p[5]];name+=m[2].replace(/<[^>]+>/g,'');}
 labs.push([name.replace(/\s+/g,' ').trim(),pos[0],pos[1]]);}
const co=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','corridors.json'),'utf8'));
const find=n=>{const a=labs.filter(l=>l[0].toLowerCase()===n.toLowerCase());return a[0];};
const NM={NDLS:'Delhi*',MTJ:'Mathura',AGC:'Agra',GWL:'Gwalior',JHS:'Jhansi',KOTA:'Kota',RTM:'Ratlam',BRC:'Vadodara',ST:'Surat',BCT:'Mumbai',LTT:'Mumbai',CNB:'Kanpur',ALD:'Allahabad',DDU:'Varanasi',GAYA:'Gaya',DHN:'Dhanbad',ASN:'Asansol',HWH:'Howrah',BPL:'Bhopal',NGP:'Nagpur',BZA:'Vijayawada',MAS:'Chennai',PUNE:'Pune',SUR:'Solapur',R:'Raipur',RJY:'Rajahmundry',GHY:'Guwahati',ADI:'Ahmedabad',AII:'Ajmer',JP:'Jaipur',UMB:'Ambala',LDH:'Ludhiana',KGP:'Kharagpur',MLDT:'Malda',NJP:'Siliguri',BSP:'Bilaspur',G:'Gondia',BSL:'Bhusaval',TATA:'Tatanagar',DURG:'Durg',GIMB:'Gandhidham',PNP:'Panipat',RE:'Rewari',ABR:'Abu Road',PNU:'Palanpur',WL:'Warangal',RU:'Renigunta',GTL:'Guntakal',RC:'Raichur',NLR:'Nellore',VSKP:'Visakhapatnam',BBS:'Bhubaneswar',BPQ:'Balharshah'};
const res={},miss=[];
for(const k of Object.keys(co.stations)){const n=NM[k];if(!n){miss.push(k);continue;}
  let l;if(n==='Delhi*')l=[ 'Delhi',281.2,293];else l=find(n);
  if(l)res[k]=[+(l[1]-1).toFixed(1),+(l[2]-2).toFixed(1)];else miss.push(k+'('+n+')');}
fs.writeFileSync(out,JSON.stringify({schema:'freight-schematic-v1',source:'Wikimedia Commons: Railway network map of India - Schematic.svg',note:'Label anchors read from the SVG; schematic is not to scale. Confidence estimate.',viewBox:[879.08,964.6],pos:res},null,0));
console.log('mapped',Object.keys(res).length,'missing',miss.join(' '));
