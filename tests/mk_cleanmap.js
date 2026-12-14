// Builds a clean base map from the Wikimedia schematic: land, sea and state names only (no tracks, stations, legend or zone boxes).
// Usage: node tests/mk_cleanmap.js path/to/Railway_network_map_of_India_-_Schematic.svg
const fs=require('fs'),path=require('path');
const s=fs.readFileSync(process.argv[2],'utf8');
const a=s.indexOf('<g id="Layer_4">'),b=s.indexOf('<g id="Layer_2">');
let body=s.slice(a,b);
// drop the state boundary lines group, the zone label boxes (Layer_47) by matching nested <g>
function cut(str,startTag){let i=str.indexOf(startTag);if(i<0)return str;let d=0,j=i;const re=/<g[\s>]|<\/g>/g;re.lastIndex=i;let m;while((m=re.exec(str))){if(m[0]==='</g>'){d--;if(d===0){j=m.index+4;break;}}else d++;}return str.slice(0,i)+str.slice(j);}
body=cut(body,'<g id="Layer_47">');
body=cut(body,'<g id="state">');
const out='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 879.08 964.6" width="879.08" height="964.6"><rect width="879.08" height="964.6" fill="#fff"/>'+body+'</svg>';
fs.writeFileSync(path.join(__dirname,'..','freight','assets','india-base-map.svg'),out);console.log('bytes',out.length);
