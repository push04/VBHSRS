// Traces real track alignment on the Wikimedia schematic: builds a graph from its line segments and finds the shortest
// path between consecutive corridor stations. Output: data/schematic_routes.json. Usage: node tests/mk_tracks.js path/to/svg
const fs=require('fs'),path=require('path');
const svg=fs.readFileSync(process.argv[2],'utf8');
const lay=svg.slice(svg.indexOf('<g id="Layer_2">'),svg.indexOf('<g id="station">'));
const segs=[];// polylines
function parseD(d){const t=d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g)||[];let i=0,cmd='',x=0,y=0,sx=0,sy=0,cur=[];const out=[];
 const num=()=>parseFloat(t[i++]);
 while(i<t.length){if(/[a-zA-Z]/.test(t[i]))cmd=t[i++];const rel=cmd===cmd.toLowerCase(),C=cmd.toUpperCase();
  if(C==='M'){let nx=num(),ny=num();if(rel){nx+=x;ny+=y;}x=sx=nx;y=sy=ny;if(cur.length>1)out.push(cur);cur=[[x,y]];cmd=rel?'l':'L';}
  else if(C==='L'){let nx=num(),ny=num();if(rel){nx+=x;ny+=y;}x=nx;y=ny;cur.push([x,y]);}
  else if(C==='H'){let nx=num();if(rel)nx+=x;x=nx;cur.push([x,y]);}
  else if(C==='V'){let ny=num();if(rel)ny+=y;y=ny;cur.push([x,y]);}
  else if(C==='C'){let a=[num(),num(),num(),num(),num(),num()];if(rel)a=a.map((v,k)=>v+(k%2?y:x));const p0=[x,y];for(let k=1;k<=6;k++){const u=k/6,v=1-u;cur.push([v*v*v*p0[0]+3*v*v*u*a[0]+3*v*u*u*a[2]+u*u*u*a[4],v*v*v*p0[1]+3*v*v*u*a[1]+3*v*u*u*a[3]+u*u*u*a[5]]);}x=a[4];y=a[5];}
  else if(C==='S'){let a=[num(),num(),num(),num()];if(rel)a=a.map((v,k)=>v+(k%2?y:x));cur.push([a[2],a[3]]);x=a[2];y=a[3];}
  else if(C==='Z'){cur.push([sx,sy]);x=sx;y=sy;}else{i++;}}
 if(cur.length>1)out.push(cur);return out;}
for(const m of lay.matchAll(/<path[^>]*?stroke="(#[0-9A-Fa-f]+)"[^>]*?d="([^"]*)"/g)){if(m[1].toUpperCase()==='#E8E8E8'||m[1].toUpperCase()==='#000000'||m[1].toUpperCase()==='#82FF7F')continue;parseD(m[2]).forEach(s=>segs.push(s));}
for(const m of lay.matchAll(/<line[^>]*?stroke="(#[0-9A-Fa-f]+)"[^>]*?x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"/g)){const c=m[1].toUpperCase();if(c==='#E8E8E8'||c==='#000000'||c==='#82FF7F')continue;segs.push([[+m[2],+m[3]],[+m[4],+m[5]]]);}
console.log('polylines',segs.length);
// graph on a 2px snap grid
const G=2,key=p=>Math.round(p[0]/G)+','+Math.round(p[1]/G);const nodes=new Map(),adj=new Map();
const nid=p=>{const k=key(p);if(!nodes.has(k)){nodes.set(k,[Math.round(p[0]/G)*G,Math.round(p[1]/G)*G]);adj.set(k,new Map());}return k;};
const link=(a,b)=>{if(a===b)return;const d=Math.hypot(nodes.get(a)[0]-nodes.get(b)[0],nodes.get(a)[1]-nodes.get(b)[1]);adj.get(a).set(b,d);adj.get(b).set(a,d);};
for(const s of segs){for(let i=1;i<s.length;i++){const a=s[i-1],b=s[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/G));let prev=nid(a);for(let k=1;k<=n;k++){const q=[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n];const id=nid(q);link(prev,id);prev=id;}}}
// bridge near-miss gaps up to 5px
const keys=[...nodes.keys()];const cell=new Map();keys.forEach(k=>{const p=nodes.get(k),c=Math.floor(p[0]/6)+','+Math.floor(p[1]/6);(cell.get(c)||cell.set(c,[]).get(c)).push(k);});
for(const k of keys){const p=nodes.get(k),cx=Math.floor(p[0]/6),cy=Math.floor(p[1]/6);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const o of cell.get((cx+a)+','+(cy+b))||[]){if(o<=k)continue;const q=nodes.get(o);if(Math.hypot(p[0]-q[0],p[1]-q[1])<=4.5)link(k,o);}}
console.log('nodes',nodes.size);
const near=(p,r)=>{let b=null,bd=r;for(const [k,q] of nodes){const d=Math.hypot(p[0]-q[0],p[1]-q[1]);if(d<bd){bd=d;b=k;}}return b;};
function dijk(a,b){const dist=new Map([[a,0]]),prev=new Map(),done=new Set();const q=[[0,a]];while(q.length){q.sort((x,y)=>x[0]-y[0]);const [d,u]=q.shift();if(done.has(u))continue;done.add(u);if(u===b)break;for(const [v,w] of adj.get(u)){const nd=d+w;if(nd<(dist.get(v)??1e18)){dist.set(v,nd);prev.set(v,u);q.push([nd,v]);}}}
 if(!dist.has(b))return null;const p=[];let u=b;while(u!==undefined){p.push(nodes.get(u));u=prev.get(u);}return p.reverse();}
const sch=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','schematic.json'),'utf8')).pos;
const co=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','corridors.json'),'utf8'));
const out={},stat={};
for(const c of co.corridors.filter(c=>c.kind==='trunk')){const pts=[];let ok=0,bad=0;
 for(let i=1;i<c.stations.length;i++){const A=sch[c.stations[i-1]],B=sch[c.stations[i]];if(!A||!B)continue;const na=near(A,14),nb=near(B,14);
  let seg=na&&nb?dijk(na,nb):null;const direct=Math.hypot(A[0]-B[0],A[1]-B[1]);
  if(seg){let L=0;for(let k=1;k<seg.length;k++)L+=Math.hypot(seg[k][0]-seg[k-1][0],seg[k][1]-seg[k-1][1]);if(L>direct*2.6+30)seg=null;}
  if(seg){ok++;pts.push(...(pts.length?seg.slice(1):seg).map(p=>p.map(v=>+v.toFixed(1))));}else{bad++;if(!pts.length)pts.push(A);pts.push(B);}}
 out[c.id]=pts;stat[c.id]=ok+' traced, '+bad+' straight';}
console.log(stat);
fs.writeFileSync(path.join(__dirname,'..','data','schematic_routes.json'),JSON.stringify({schema:'freight-schematic-routes-v1',note:'Route polylines traced along the line work of the Wikimedia schematic (not to scale). Sections that could not be traced are straight. Confidence estimate.',routes:out}));
