(function(){setTimeout(function(){var r={opts:0,runs:[],errors:[]};
 try{var sel=document.getElementById('cor');r.opts=sel.options.length;
 [].slice.call(sel.options).forEach(function(o){sel.value=o.value;sel.dispatchEvent(new Event('change'));
   try{start();sim.paused=false;var t=performance.now();for(var i=0;i<400;i++){t+=100;sim.last=t-100;frame(t);}
     r.runs.push([o.value,Math.round(sim.s),sim.P.km,Math.round(sim.v*3.6)]);runTrip();r.runs[r.runs.length-1].push(!!LASTTRIP&&LASTTRIP.stns.length);}catch(e){r.errors.push(o.value+': '+e.message);}});
 var cs=document.getElementById('cs');cs.value='bom-how';cs.dispatchEvent(new Event('change'));netDraw();
 r.netMarkers=document.getElementById('netov').querySelectorAll('circle').length;r.corSynced=sel.value;
 }catch(e){r.errors.push(e.message);}
 document.title='ROUTES'+JSON.stringify(r);},5000);})();
