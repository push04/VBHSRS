// Checks the station list inside freight.html matches data/stations.json.
const fs=require('fs');const h=fs.readFileSync(__dirname+'/../freight.html','utf8');
const rows=[...h.matchAll(/\['([^']+)',(\d+),(\d+),([\d.]+),([\d.]+)\]/g)];
const d=JSON.parse(fs.readFileSync(__dirname+'/../data/stations.json','utf8')).items.filter(i=>i.id.startsWith('station:'));
let bad=0;if(rows.length!==d.length){console.log('count mismatch',rows.length,d.length);bad++;}
rows.forEach(r=>{const x=d.find(i=>i.name===r[1]);if(!x||x.lat.value!==+r[4]||x.lon.value!==+r[5]||x.map_px[0]!==+r[2]||x.map_px[1]!==+r[3]){console.log('mismatch',r[1]);bad++;}});
console.log(bad?'FAIL':'stations in sync ('+rows.length+')');process.exit(bad?1:0);
