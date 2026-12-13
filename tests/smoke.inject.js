(function(){window.__e=[];window.onerror=function(m,u,l){__e.push(m+' L'+l);};window.addEventListener('unhandledrejection',function(e){__e.push('rej '+e.reason);});
setTimeout(function(){var r={};
 try{
  document.querySelectorAll('#tabs button').forEach(function(b){b.click();});
  ['tr-run','sl-trac','sl-brk','st-run','mc-run','rp-view'].forEach(function(i){var b=document.getElementById(i);if(b)b.click();});
  var csv=toCSV();fromCSV(csv);r.csvRoundTrip=(csv===toCSV());
  r.tabs=document.querySelectorAll('#tabs button').length;
  r.rake=/Train mass/.test(document.getElementById('rk-out').textContent);
  r.trip=/total time/.test(document.getElementById('tr-out').textContent);
  r.slack=/max draft/.test(document.getElementById('sl-out').textContent);
  r.report=/Freight Lab report/.test(document.getElementById('rp-out').textContent);
 }catch(e){__e.push('EXC '+e.message);}
 setTimeout(function(){
  var ids=Object.keys(GR).filter(function(k){return GR[k].length;});r.badGraphs=[];r.nGraphs=0;var gi=0;
  function nextTab(){
   if(gi>=ids.length){setTimeout(function(){r.mc=/percentile/.test(document.getElementById('mc-res').textContent);
     r.mcTornado=!!(CH['mc-tch']&&CH['mc-tch'].data.datasets[0].data.length);r.errors=__e;document.title='SMOKE'+JSON.stringify(r);},3000);return;}
   var id=ids[gi++];document.querySelector('[data-t='+id+']').click();
   setTimeout(function(){GR[id].forEach(function(g){var cid=g[0],ok=false;r.nGraphs++;
     if(cid==='g-co1'){var cv=document.getElementById(cid),d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;for(var i=3;i<d.length;i+=200)if(d[i]){ok=true;break;}}
     else{var c=CH[cid];ok=!!(c&&c.data.datasets.some(function(ds){return ds.data.length>0&&ds.data.some(function(v){return v!=null&&(typeof v==='number'?isFinite(v):(v.y==null||isFinite(v.y)));});}));}
     if(!ok)r.badGraphs.push(cid);});nextTab();},500);}
  nextTab();},3500);
},5000);})();
