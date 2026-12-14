// Builds freight/js/data/mm_data.js (loaded by the page, works from file://) from the JSON data files.
const fs=require('fs'),path=require('path');const r=p=>JSON.parse(fs.readFileSync(path.join(__dirname,'..',p),'utf8'));
const mm=r('data/multimodal.json'),ap=r('data/airports_in.json'),tf=r('data/rail_tariff.json'),co=r('data/corridors.json'),sc=r('data/schematic.json'),tk=r('data/schematic_routes.json');
fs.writeFileSync(path.join(__dirname,'..','freight/js/data/mm_data.js'),'window.MMDATA='+JSON.stringify({params:mm.params,bench:mm.bench,wagons:mm.wagons,trucks:mm.trucks,aircraft:mm.aircraft,routes:mm.routes,corridors:{stations:co.stations,list:co.corridors,note:co.note,confidence:co.confidence,schem:sc.pos,track:tk.routes},tariff:tf,airports:ap.items.map(a=>({iata:a.iata,name:a.name,city:a.city,state:a.state,lat:a.lat.value,lon:a.lon.value,cargo:a.cargo_t_year?a.cargo_t_year.value:null,cto:a.cto||'',cold:a.cold||''}))})+';');
console.log('mm_data.js written');
