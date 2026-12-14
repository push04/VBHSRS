const fs=require('fs');
const S={NDLS:['New Delhi',28.643,77.219],MTJ:['Mathura Jn',27.481,77.669],AGC:['Agra Cantt',27.158,77.990],GWL:['Gwalior',26.222,78.182],JHS:['Jhansi Jn',25.449,78.570],BPL:['Bhopal Jn',23.267,77.412],NGP:['Nagpur',21.152,79.088],BPQ:['Balharshah',19.846,79.348],WL:['Warangal',17.977,79.601],BZA:['Vijayawada Jn',16.518,80.620],MAS:['Chennai Central',13.082,80.275],
KOTA:['Kota Jn',25.180,75.846],RTM:['Ratlam Jn',23.332,75.040],BRC:['Vadodara Jn',22.311,73.181],ST:['Surat',21.205,72.840],BCT:['Mumbai Central',18.969,72.820],
CNB:['Kanpur Central',26.454,80.351],ALD:['Prayagraj Jn',25.443,81.826],DDU:['Pt DD Upadhyaya Jn',25.280,83.119],GAYA:['Gaya Jn',24.800,85.001],DHN:['Dhanbad Jn',23.795,86.435],ASN:['Asansol Jn',23.685,86.975],HWH:['Howrah Jn',22.585,88.343],
LTT:['Lokmanya Tilak T',19.069,72.893],PUNE:['Pune Jn',18.529,73.874],SUR:['Solapur',17.659,75.907],RC:['Raichur',16.205,77.356],GTL:['Guntakal Jn',15.170,77.380],RU:['Renigunta Jn',13.640,79.420],
BSL:['Bhusaval Jn',21.047,75.785],G:['Gondia Jn',21.456,80.195],DURG:['Durg',21.190,81.280],R:['Raipur Jn',21.250,81.630],BSP:['Bilaspur Jn',22.070,82.140],TATA:['Tatanagar Jn',22.775,86.200],KGP:['Kharagpur Jn',22.330,87.320],
NLR:['Nellore',14.440,79.980],RJY:['Rajahmundry',17.000,81.780],VSKP:['Visakhapatnam',17.720,83.290],BBS:['Bhubaneswar',20.270,85.840],
GIMB:['Gandhidham',23.080,70.130],ADI:['Ahmedabad Jn',23.027,72.601],PNU:['Palanpur Jn',24.170,72.430],ABR:['Abu Road',24.480,72.780],AII:['Ajmer Jn',26.450,74.640],JP:['Jaipur',26.920,75.790],RE:['Rewari Jn',28.200,76.620],
UMB:['Ambala Cantt',30.360,76.780],PNP:['Panipat Jn',29.390,76.970],LDH:['Ludhiana Jn',30.900,75.850],
MLDT:['Malda Town',25.000,88.140],NJP:['New Jalpaiguri',26.680,88.430],GHY:['Guwahati',26.180,91.750]};
const C=[
['wdfc','Western DFC (Dadri to JNPT)','#e6b800','dfc',[],'Drawn from the schematic already on this page; listed for completeness.'],
['edfc','Eastern DFC (Ludhiana to Sonnagar and Dankuni)','#d00','dfc',[],'Drawn from the schematic already on this page.'],
['del-bom','Delhi to Mumbai (Kota, Vadodara)','#1F5FBF','trunk',['NDLS','MTJ','KOTA','RTM','BRC','ST','BCT']],
['del-how','Delhi to Howrah (Grand Chord)','#0E8F8F','trunk',['NDLS','CNB','ALD','DDU','GAYA','DHN','ASN','HWH']],
['del-maa','Delhi to Chennai (Jhansi, Nagpur)','#7C5CC4','trunk',['NDLS','AGC','GWL','JHS','BPL','NGP','BPQ','WL','BZA','MAS']],
['bom-maa','Mumbai to Chennai (Pune, Raichur)','#D9822B','trunk',['LTT','PUNE','SUR','RC','GTL','RU','MAS']],
['bom-how','Mumbai to Howrah (Nagpur, Bilaspur)','#B0396B','trunk',['LTT','BSL','NGP','G','DURG','R','BSP','TATA','KGP','HWH']],
['maa-how','Chennai to Howrah (east coast)','#3C8D2F','trunk',['MAS','NLR','BZA','RJY','VSKP','BBS','KGP','HWH']],
['mun-del','Gujarat ports to Delhi (Gandhidham, Ajmer)','#8A5A2B','trunk',['GIMB','ADI','PNU','ABR','AII','JP','RE','NDLS']],
['del-ldh','Delhi to Ludhiana (Punjab)','#555','trunk',['NDLS','PNP','UMB','LDH']],
['how-ghy','Howrah to Guwahati (north-east)','#C2185B','trunk',['HWH','MLDT','NJP','GHY']]];
const out={schema:'freight-corridors-v1',note:'Station coordinates are approximate city-centre positions typed from general knowledge, not surveyed. Station codes are Indian Railways codes. The route sequence lists only major junctions, so the drawn line is a schematic, not the track alignment.',
 retrieved:'2026-12-14',confidence:'estimate',stations:Object.fromEntries(Object.entries(S).map(([k,v])=>[k,{name:v[0],lat:v[1],lon:v[2]}])),
 corridors:C.map(c=>({id:c[0],name:c[1],color:c[2],kind:c[3],stations:c[4],note:c[5]||'Major freight trunk route. Junction sequence only.'}))};
fs.writeFileSync(require('path').join(__dirname,'..','data','corridors.json'),JSON.stringify(out,null,1));
