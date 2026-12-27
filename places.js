const services={
 IT:['Italy','AINEVA','https://bollettini.aineva.it/'],
 CH:['Switzerland','SLF','https://www.slf.ch/en/avalanche-bulletin-and-snow-situation/'],
 FR:['France','Météo-France · Northern Alps','https://meteofrance.com/meteo-montagne/alpes-du-nord/risques-avalanche'],
 AT:['Austria','Avalanche.report · Tyrol','https://avalanche.report/bulletin/latest']
};
const places=[
 ['Arabba','IT',46.497,11.876],['Foppolo','IT',46.043,9.757],['Madesimo','IT',46.428,9.345],
 ['Cortina d’Ampezzo','IT',46.54,12.136],
 ['Courmayeur','IT',45.792,6.968],
 ['Livigno','IT',46.538,10.135],
 ['Bormio','IT',46.468,10.372],
 ['Breuil-Cervinia','IT',45.934,7.632],
 ['Alagna Valsesia','IT',45.851,7.937],
 ['Passo del Tonale','IT',46.259,10.581],
 ['Madonna di Campiglio','IT',46.23,10.826],
 ['Sestriere','IT',44.957,6.88],
 ['Zermatt','CH',46.02,7.75],
 ['Andermatt','CH',46.635,8.594],
 ['Verbier','CH',46.096,7.228],
 ['Davos','CH',46.802,9.835],
 ['St. Moritz','CH',46.498,9.839],
 ['Engelberg','CH',46.821,8.404],
 ['Chamonix','FR',45.924,6.869],
 ['Val d’Isère','FR',45.448,6.98],
 ['Tignes','FR',45.469,6.907],
 ['La Clusaz','FR',45.905,6.424],
 ['Les Deux Alpes','FR',45.01,6.123],
 ['Sölden','AT',46.969,11.01],
 ['St. Anton am Arlberg','AT',47.13,10.269],
 ['Ischgl','AT',47.012,10.29],
 ['Mayrhofen','AT',47.166,11.864]
].map(([name,country,lat,lon])=>({name,country,lat,lon}));
const regions=['Veneto','Lombardy','Lombardy','Veneto','Aosta Valley','Lombardy','Lombardy','Aosta Valley','Piedmont','Trentino','Trentino','Piedmont','Valais','Uri','Valais','Graubünden','Graubünden','Obwalden','Haute-Savoie','Savoie','Savoie','Haute-Savoie','Isère','Tyrol','Tyrol','Tyrol','Tyrol']
const areas=['Porta Vescovo · Dolomites','Val Brembana · Montebello','Valchiavenna · Val di Lei','Tofana · Dolomites','Mont Blanc · Val Ferret','Carosello 3000 · Mottolino','Valtellina · Vallecetta','Matterhorn · Valtournenche','Monte Rosa · Valsesia','Presena · Val di Sole','Brenta · Val Rendena · Grostè','Via Lattea · Val di Susa','Matterhorn · Gornergrat','Gemsstock · Nätschen–Gütsch · Sedrun–Disentis · Realp · Urseren','Mont Fort · 4 Vallées','Parsenn · Jakobshorn','Corviglia · Engadin','Titlis','Mont Blanc · Grands Montets · Brévent','Bellevarde · Tarentaise','Grande Motte · Tarentaise','Aravis','Oisans','Ötztal · Gaislachkogl','Ski Arlberg · Valluga','Paznaun · Silvretta','Zillertal · Penken']
places.forEach((p,i)=>Object.assign(p,{id:i,region:regions[i],area:areas[i]}))
const links={
 13:['https://www.andermatt-sedrun-disentis.ch/en/','https://www.slf.ch/en/'],
 5:['https://www.livigno.eu/en/'],18:['https://www.montblancnaturalresort.com/en/'],24:['https://www.skiarlberg.at/en/'],0:['https://www.arabba.it/en/'],10:['https://www.ski.it/en'],7:['https://www.cervinia.it/en'],14:['https://verbier4vallees.ch/en'],12:['https://www.matterhornparadise.ch/en']
}

// Append only. Numeric ids are persisted in V1 profiles and deep links.
const additions=`IT|Lombardy
Colere|45.975|10.083|Presolana · Val di Scalve
Lizzola|46.024|9.993|Val Seriana · Valbondione
Gromo|45.965|9.927|Spiazzi di Gromo · Val Seriana · Monte Timogno
Carona|46.023|9.784|Val Brembana · Carisole
Piazzatorre|45.993|9.689|Torcola Vaga · Val Brembana
Aprica|46.153|10.153|Palabione · Magnolta
Ponte di Legno|46.258|10.51|Val Camonica · Tonale
Santa Caterina Valfurva|46.412|10.493|Valtellina · Sobretta
Chiesa in Valmalenco|46.266|9.85|Alpe Palù · Bernina
Valgerola|46.038|9.568|Pescegallo · Gerola Alta
Barzio|45.944|9.466|Piani di Bobbio · Valtorta · Valsassina
IT|Aosta Valley
La Thuile|45.714|6.95|Espace San Bernardo · La Rosière
Champoluc|45.832|7.727|Val d’Ayas · Monterosa
Gressoney-La-Trinité|45.828|7.823|Lys · Staffal · Monte Rosa
Pila|45.685|7.307|Aosta · Gressan
Cogne|45.608|7.355|Gran Paradiso · Lillaz
Valgrisenche|45.63|7.064|Grande Sassière · Arvier
Saint-Rhémy|45.83553|7.18393|Crévacol · Saint-Rhémy-en-Bosses · Grand Saint Bernard
IT|Piedmont
Bardonecchia|45.078|6.705|Jafferau · Val di Susa
Sauze d’Oulx|45.026|6.86|Via Lattea · Val di Susa
Pragelato|45.013|6.943|Val Troncea · Val Chisone
Macugnaga|45.969|7.967|Monte Moro · Monte Rosa
Alpe Devero|46.314|8.261|Baceno · Ossola
Riale|46.423|8.418|Val Formazza · Ossola
Limone Piemonte|44.202|7.575|Riserva Bianca · Valle Vermenagna
Prali|44.894|7.047|Val Germanasca · Ghigo
IT|Trentino
Peio Fonti|46.356|10.664|Val di Pejo · Val di Sole
San Martino di Castrozza|46.262|11.8|Pale di San Martino · Rolle
Canazei|46.476|11.77|Belvedere · Val di Fassa
Andalo|46.166|11.005|Paganella · Brenta
IT|Veneto
Alleghe|46.408|12.021|Civetta · Dolomites
Falcade|46.357|11.872|San Pellegrino · Valle del Biois
CH|Uri
Realp|46.599|8.504|Furka · Urseren · Gotthard
Hospental|46.619|8.569|Gotthard · Urseren
CH|Graubünden
Sedrun|46.68|8.774|Oberalp · Dieni · Surselva
Disentis|46.706|8.855|Mustér · Caischavedra · Surselva
Laax|46.807|9.258|Flims · Falera · Vorab
Lenzerheide|46.729|9.557|Arosa · Rothorn
Pontresina|46.49|9.903|Diavolezza · Bernina
Bivio|46.468|9.651|Julier · Surses
Splügen|46.554|9.322|Tambo · Rheinwald
St. Antönien|46.97|9.814|Prättigau · Rätikon
Samnaun|46.944|10.36|Silvretta · Ischgl
CH|Valais
Arolla|46.025|7.481|Val d’Hérens · Evolène
Grimentz|46.18|7.576|Zinal · Val d’Anniviers
Saas-Fee|46.109|7.928|Allalin · Saastal
Crans-Montana|46.31|7.48|Plaine Morte · Aminona
Nendaz|46.182|7.294|Tracouet · 4 Vallées
Champéry|46.176|6.87|Portes du Soleil · Dents du Midi
Lauchernalp|46.411|7.775|Lötschental · Wiler
CH|Bern
Grindelwald|46.624|8.036|First · Jungfrau · Eiger
Mürren|46.56|7.893|Schilthorn · Lauterbrunnen
Adelboden|46.492|7.561|Lenk · Engstligenalp
Kandersteg|46.495|7.674|Oeschinensee · Kandertal
CH|Ticino
Airolo|46.528|8.61|Pesciüm · Leventina
FR|Haute-Savoie
Argentière|45.981|6.927|Grands Montets · Chamonix
Les Houches|45.89|6.798|Prarion · Mont Blanc
Saint-Gervais-les-Bains|45.892|6.713|Évasion Mont Blanc · Le Bettex
Megève|45.857|6.619|Rochebrune · Mont d’Arbois
Le Grand-Bornand|45.942|6.427|Aravis · Chinaillon
Morzine|46.179|6.706|Avoriaz · Portes du Soleil
Samoëns|46.083|6.727|Grand Massif · Flaine
Les Contamines-Montjoie|45.822|6.728|Val Montjoie · Hauteluce
FR|Savoie
La Rosière|45.628|6.849|San Bernardo · Tarentaise
Les Arcs 1800|45.572|6.779|Paradiski · Bourg-Saint-Maurice
La Plagne|45.506|6.678|Paradiski · Bellecôte
Sainte-Foy-Tarentaise|45.59|6.884|Bonconseil · Tarentaise
Val Thorens|45.298|6.583|Trois Vallées · Belleville
Pralognan-la-Vanoise|45.381|6.722|Vanoise · Doron
Bonneval-sur-Arc|45.372|7.047|Haute Maurienne · Iseran
Valloire|45.165|6.429|Galibier · Valmeinier
FR|Isère
Alpe d’Huez|45.091|6.068|Pic Blanc · Oisans
Chamrousse|45.126|5.878|Belledonne · Grenoble
AT|Tyrol
Kühtai|47.213|11.023|Sellrain · Stubai Alps
Obergurgl|46.87|11.027|Gurgl · Ötztal`
let country,region
for(const line of additions.split('\n')){
 const [name,lat,lon,area]=line.split('|')
 if(!area){country=name;region=lat;continue}
 regions.push(region)
 places.push({id:places.length,name,lat:+lat,lon:+lon,area,country,region})
}

// Keep the original catalogue IDs stable for saved comparisons and lift references.
for(const p of places)p.kind=[43,50,59,68].includes(p.id)?'Ski touring area':[60,80].includes(p.id)?'Winter access':'Ski area'
for(const [name,lat,lon,area,kind,country='IT'] of [
 ['Schilpario',46.00879,10.15776,'Val di Scalve · Bergamo Alps','Winter access'],
 ['Val Tartano',46.10589,9.67865,'Tartano · Valtartano · Valtellina','Valley'],
 ['Passo di Foscagno',46.495,10.209,'Passo del Foscagno · Valtellina','Mountain pass'],
 ['Passo del Vivione',46.03333,10.2,'Val di Scalve · Bergamo Alps','Mountain pass'],
 ['Julierpass',46.4722,9.7278,'Pass dal Güglia · Silvaplana · Engadin','Mountain pass','CH'],
 ['Piz d’Agnel',46.51131,9.70228,'Julier · Engadin · Graubünden','Peak','CH']
])places.push({id:places.length,name,lat,lon,area,kind,country,region:country==='IT'?'Lombardy':'Graubünden'})
services.XY=['Map point','Check local authority','https://www.avalanches.org/']
function addPin(lat,lon){
 const p={id:places.length,name:lat.toFixed(4)+'°, '+lon.toFixed(4)+'°',lat,lon,kind:'Map point',region:'Unassigned',area:'User-selected point',country:'XY'}
 places.push(p)
 return p
}
try{for(const [a,b] of JSON.parse(localStorage.snowPins||'[]'))if(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a)<=90&&Math.abs(b)<=180)addPin(a,b)}catch{}
