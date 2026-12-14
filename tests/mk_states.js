// Builds freight/assets/india_map.js: state shapes for the Freight Lab rail network view.
// Usage: node tests/mk_states.js path/to/india_state.geojson   (GADM-derived GeoJSON, e.g. datameet/geohacker "india_state.geojson")
// States are projected onto the DFCCIL schematic with a quadratic fit through the 53 corridor stations (lat/lon -> schematic xy),
// drawn under the schematic's own sea and neighbouring-country shapes so the outer outline always comes from the schematic.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
global.window={};require(path.join(root,'freight/js/data/mm_data.js'));
const CO=window.MMDATA.corridors;
const gj=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
// --- least squares quadratic fit
const feat=(lon,lat)=>{const u=(lon-80)/10,v=(lat-22)/10;return[1,u,v,u*u,u*v,v*v];};
function solve(A,b){const n=A.length;const M=A.map((r,i)=>[...r,b[i]]);for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(M[r][i])>Math.abs(M[p][i]))p=r;[M[i],M[p]]=[M[p],M[i]];for(let r=i+1;r<n;r++){const k=M[r][i]/M[i][i];for(let c=i;c<=n;c++)M[r][c]-=k*M[i][c];}}const x=new Array(n).fill(0);for(let i=n-1;i>=0;i--){let s=M[i][n];for(let c=i+1;c<n;c++)s-=M[i][c]*x[c];x[i]=s/M[i][i];}return x;}
const keys=Object.keys(CO.schem).filter(k=>CO.stations[k]);
function fit(deg){const nf=deg===1?3:6;const AtA=Array.from({length:nf},()=>new Array(nf).fill(0)),Bx=new Array(nf).fill(0),By=new Array(nf).fill(0);
  keys.forEach(k=>{const f=feat(CO.stations[k].lon,CO.stations[k].lat).slice(0,nf);for(let i=0;i<nf;i++){for(let j=0;j<nf;j++)AtA[i][j]+=f[i]*f[j];Bx[i]+=f[i]*CO.schem[k][0];By[i]+=f[i]*CO.schem[k][1];}});
  for(let i=0;i<nf;i++)AtA[i][i]+=1e-6;return{cx:solve(AtA,Bx),cy:solve(AtA,By),nf};}
const F=fit(2);
const proj=(lon,lat)=>{const f=feat(lon,lat);return[f.reduce((s,v,i)=>s+v*F.cx[i],0),f.reduce((s,v,i)=>s+v*F.cy[i],0)];};
let se=0,mx=0;keys.forEach(k=>{const p=proj(CO.stations[k].lon,CO.stations[k].lat),d=Math.hypot(p[0]-CO.schem[k][0],p[1]-CO.schem[k][1]);se+=d*d;mx=Math.max(mx,d);});
console.log('fit rms px',Math.sqrt(se/keys.length).toFixed(1),'max',mx.toFixed(1),'stations',keys.length);
// --- simplify (Douglas-Peucker in projected px)
function dp(pts,tol){if(pts.length<3)return pts;let mi=0,md=0;const a=pts[0],b=pts[pts.length-1];const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1;
  for(let i=1;i<pts.length-1;i++){const d=Math.abs((pts[i][0]-a[0])*dy-(pts[i][1]-a[1])*dx)/L;if(d>md){md=d;mi=i;}}
  if(md<=tol)return[a,b];return dp(pts.slice(0,mi+1),tol).slice(0,-1).concat(dp(pts.slice(mi),tol));}
const area=r=>{let s=0;for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length];s+=a[0]*b[1]-b[0]*a[1];}return s/2;};
const out=[];
if(process.env.RES)keys.map(k=>{const p=proj(CO.stations[k].lon,CO.stations[k].lat),q=CO.schem[k];return[k,CO.stations[k].name,q,p.map(Math.round),Math.round(Math.hypot(p[0]-q[0],p[1]-q[1]))];}).sort((a,b)=>b[4]-a[4]).forEach(r=>console.log(r.join(' ')));
gj.features.forEach(ft=>{const name=ft.properties.NAME_1;const g=ft.geometry;const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;let d='',tot=0,cx=0,cy=0,best=0,bx=0,by=0;
  polys.forEach(poly=>{const ring=poly[0].map(c=>proj(c[0],c[1]));const A=Math.abs(area(ring));if(A<6)return; // drop specks and far islands
    const h=Math.floor(ring.length/2),s=dp(ring.slice(0,h+1),0.45).slice(0,-1).concat(dp(ring.slice(h).concat([ring[0]]),0.45).slice(0,-1));if(s.length<4)return;d+='M'+s.map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L')+'Z';tot+=A;
    let ax=0,ay=0;ring.forEach(p=>{ax+=p[0];ay+=p[1];});ax/=ring.length;ay/=ring.length;if(A>best){best=A;bx=ax;by=ay;}});
  if(d&&bx>-50&&bx<930&&by>-50&&by<1010)out.push({n:name,d,cx:+bx.toFixed(1),cy:+by.toFixed(1),a:Math.round(tot)});});
// --- neighbour colouring: two states touch if any vertices are within 1.2 px
const pts=out.map(o=>[...o.d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]));
const adj=out.map(()=>new Set());
for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length;j++){let t=false;const A=pts[i],B=pts[j];
  for(let a=0;a<A.length&&!t;a+=1){for(let b=0;b<B.length;b+=1){if(Math.abs(A[a][0]-B[b][0])<1.6&&Math.abs(A[a][1]-B[b][1])<1.6){t=true;break;}}}
  if(t){adj[i].add(j);adj[j].add(i);}}
const NC=8,cnt=new Array(NC).fill(0),col=new Array(out.length).fill(-1);
[...out.keys()].sort((a,b)=>adj[b].size-adj[a].size).forEach(i=>{const used=new Set([...adj[i]].map(j=>col[j]));let c=-1;for(let k=0;k<NC;k++)if(!used.has(k)&&(c<0||cnt[k]<cnt[c]))c=k;if(c<0)c=0;col[i]=c;cnt[c]++;});
out.forEach((o,i)=>o.c=col[i]);
// --- take sea and neighbouring countries from the schematic SVG
const svg=fs.readFileSync(path.join(root,'freight/assets/india-base-map.svg'),'utf8');
const poly=id=>{const m=svg.match(new RegExp('<g id="'+id+'">[\\s\\S]*?points="([^"]+)"'));return m[1].replace(/\s+/g,' ').trim().split(' ').map(s=>s.split(',').map(Number));};
const toPath=p=>'M'+p.map(q=>q[0]+' '+q[1]).join('L')+'Z';
const data={vb:[879.08,964.6],sea:toPath(poly('sea')),nb:toPath(poly('count')),states:out.sort((a,b)=>b.a-a.a)};
fs.writeFileSync(path.join(root,'freight/assets/india_map.js'),'window.INDIA_MAP='+JSON.stringify(data)+';\n');
console.log(out.length+' states, colours used '+new Set(col).size+', file '+(fs.statSync(path.join(root,'freight/assets/india_map.js')).size/1024).toFixed(0)+' KB');
console.log(out.map(o=>o.n+'('+o.c+')').join(', '));
