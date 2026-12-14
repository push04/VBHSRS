(function(){setTimeout(function(){var r={w:innerWidth,over:[]};var tabs=[].slice.call(document.querySelectorAll('#tabs button[data-t]'));
function chk(n){var sw=document.documentElement.scrollWidth;if(sw>innerWidth+1)r.over.push(n+':'+sw);
[].forEach.call(document.querySelectorAll('.panel.on canvas'),function(c){var b=c.getBoundingClientRect();if(b.right>innerWidth+1)r.over.push(n+' canvas '+c.id)});}
if(document.documentElement.classList.contains('phone')){chk('phone');r.phone=1;r.verdict=!!document.querySelector('.verdict');}
else tabs.forEach(function(t){t.click();chk(t.dataset.t);});
document.title='LAY'+JSON.stringify(r);},3000);})();
