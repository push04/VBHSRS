function interactive(r,done){
 document.querySelector('[data-t=rake]').click();
 setTimeout(function(){
  r.cards=document.querySelectorAll('.gcard').length;
  var before=document.getElementById('rk-out').textContent;
  var sl=document.querySelector('[data-sr=payloadT]');sl.value=85;sl.dispatchEvent(new Event('input',{bubbles:true}));
  setTimeout(function(){
   r.sliderUpdatesGraph=document.getElementById('rk-out').textContent!==before&&document.querySelector('[data-k=payloadT][data-f=value]').value==='85'&&CH['g-rk1'].data.datasets.length>=2;
   document.querySelector('[data-cv=g-rk1] [data-gx=exp]').click();
   r.modalOpen=!!(MODAL&&MODAL.chart)&&document.getElementById('modal').classList.contains('on');
   var v=document.querySelector('#mvars [data-sr=mu]');v.value=0.2;v.dispatchEvent(new Event('input',{bubbles:true}));
   setTimeout(function(){r.modalRedraw=!!(MODAL&&MODAL.chart);closeModal();r.modalClosed=!document.getElementById('modal').classList.contains('on');
    document.querySelector('[data-t=net]').click();var lt=document.getElementById('livetog');lt.checked=true;lt.dispatchEvent(new Event('change'));if(sim.paused)document.getElementById('go').click();
    setTimeout(function(){r.liveSpeed=LIVE.on&&LIVE.speed>0;lt.checked=false;lt.dispatchEvent(new Event('change'));done();},3500);},800);
  },800);},500);}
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
   if(gi>=ids.length){interactive(r,function(){setTimeout(function(){r.mc=/percentile/.test(document.getElementById('mc-res').textContent);
     r.mcTornado=!!(CH['mc-tch']&&CH['mc-tch'].data.datasets[0].data.length);r.errors=__e;document.title='SMOKE'+JSON.stringify(r);},3000);});return;}
   var id=ids[gi++];document.querySelector('[data-t='+id+']').click();
   setTimeout(function(){GR[id].forEach(function(g){var cid=g[0],ok=false;r.nGraphs++;
     if(cid==='g-co1'){var cv=document.getElementById(cid),d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;for(var i=3;i<d.length;i+=200)if(d[i]){ok=true;break;}}
     else{var c=CH[cid];ok=!!(c&&c.data.datasets.some(function(ds){return ds.data.length>0&&ds.data.some(function(v){return v!=null&&(typeof v==='number'?isFinite(v):(v.y==null||isFinite(v.y)));});}));}
     if(!ok)r.badGraphs.push(cid);});nextTab();},500);}
  nextTab();},3500);
},5000);})();
