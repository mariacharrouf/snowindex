const $=id=>document.getElementById(id), main=$('main'), panel=$('panel')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const read=()=>{try{return JSON.parse(localStorage.snowIndex||'{}')}catch{return {}}}
const s={fav:[],compare:[],id:5,period:24,units:'Metric',...read()}
function save(){try{localStorage.snowIndex=JSON.stringify(s)}catch{$('settings').title='Storage unavailable'}}
function appearance(){document.documentElement.classList.toggle('dark',!!s.dark)}
appearance()
const link=(url,label)=>'<a target="_blank" rel="noopener" href="'+url+'">'+label+' ↗</a>'
const source=link('https://open-meteo.com/','Open-Meteo')
const fmt=(x,n=0)=>Number.isFinite(x)?Number(x.toFixed(n)):'—'
const unit=(x,k,n=0)=>{if(!Number.isFinite(x))return '—'
 const [factor,suffix,offset=0]=s.units==='Imperial'?({dir:[1,'°'],cm:[1/2.54,'in'],m:[3.28084,'ft'],km:[.621371,'mi'],wind:[.621371,'mph'],temp:[1.8,'°F',32],mm:[1/25.4,'in']})[k]:[1,({dir:'°',wind:'km/h',temp:'°C'})[k]||k]
 return fmt(x*factor+offset,k==='mm'&&factor!==1?2:n)+' '+suffix}
const snow=x=>unit(x,'cm',1),z=x=>unit(x,'m'),wind=x=>unit(x,'wind'),temp=x=>unit(x,'temp',1)
const formats={}
const date=(t,mode='both')=>(formats[mode]??=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Rome',...mode==='hour'?{}:{day:'2-digit',month:'short'},...mode==='day'?{}:{hour:'2-digit',minute:'2-digit'}})).format(t*1000)
const options=(a,v)=>a.map(x=>'<option '+(x==v?'selected':'')+'>'+esc(x)+'</option>').join('')
const dest=(id=s.id)=>'<select aria-label="Destination" onchange="choose(this.value)">'+[...places].sort((a,b)=>a.name.localeCompare(b.name)).map(p=>'<option value="'+p.id+'" '+(id==p.id?'selected':'')+'>'+p.name+' · '+p.country+'</option>').join('')+'</select>'
const table=(heads,rows)=>'<div class="scroll" tabindex="0"><table><thead><tr>'+heads.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const norm=x=>x.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'')
const matches=q=>places.filter(p=>norm([p.name,p.area,p.region,services[p.country][0],p.country].join(' ')).includes(norm(q)))
const go=p=>'<a href="#conditions/'+p.id+'">'+p.name+'</a>'
const fav=p=>'<button class="plain" data-fav="'+p.id+'" aria-label="Favorite '+p.name+'" aria-pressed="'+s.fav.includes(p.id)+'" onclick="toggleFav('+p.id+',this)">'+(s.fav.includes(p.id)?'♥':'♡')+'</button>'
function toggleFav(id,b){s.fav=s.fav.includes(id)?s.fav.filter(x=>x!==id):[...s.fav,id];save();document.querySelectorAll('[data-fav="'+id+'"]').forEach(el=>el.outerHTML=fav(places[id]));if(page==='explore')comparison()}
function modal(title,body){panel.innerHTML='<div class="row"><h2>'+title+'</h2><button onclick="panel.close()">Close</button></div>'+body;panel.showModal()}
$('faves').onclick=()=>modal('Favorites',s.fav.map(id=>'<div class="row"><span onclick="panel.close()">'+go(places[id])+'</span>'+action(places[id])+'</div>').join('')||'Use ♡ to save a destination on this device.')
$('theme').onclick=()=>{s.dark=!s.dark;appearance();save()}
const select=(key,label,a)=>'<label>'+label+'<select onchange="pref(\''+key+'\',this.value)">'+options(a,s[key])+'</select></label>'
const input=(key,label,type='number')=>'<label>'+label+'<input type="'+type+'" '+(type==='number'?'min="0" step="any"':'')+' value="'+esc(s[key])+'" onchange="pref(\''+key+'\',this.value)"></label>'
const activities=['All activities','Alpine skiing','Freeride','Ski touring']
function settings(){panel.dataset.config='true';modal('Settings','<div class="controls">'+select('units','Weather units',['Metric','Imperial'])+select('activity','Research focus',activities)+input('origin','Departure town','text')+input('limit','Maximum drive · h')+input('min','Minimum forecast · cm')+'</div><p>Filters use metric inputs. Driving limits apply to routes calculated in Plan this session.</p>')}
$('settings').onclick=settings
panel.onclose=()=>{if(!$('matrix').open&&panel.dataset.config==='true')render();delete panel.dataset.config}
let data=[],routes={},map,markers,road,page,failed=false,loaded,layer='Snowfall',q=''
function pref(k,v){
 if(k==='origin'&&v!==s.origin){routes={};delete s.start}
 s[k]=v;save()
 if(k==='sort'||k==='country'||k==='region')limitRows=12
 if(!panel.open)filtersChanged()
}
function choose(id){s.id=+id;save();if(page==='conditions'||page==='plan')location.hash=page+'/'+id;else render()}
const periods=[12,24,48,72], layers=['Destinations','Snowfall','Modeled depth','Wind','Freezing level','Ski areas','Warning regions','Driving routes','Weather']
function borderLayer(active){
 return L.geoJSON(boundaries,{interactive:active,style:f=>({color:'#59634E',weight:active?1:.45,fillColor:({'IT':'#a49a83','FR':'#59634e','CH':'#c9c8be','AT':'#a49a83'})[f.properties.id.slice(0,2)],fillOpacity:active?.4:.18}),onEachFeature:(f,l)=>{if(active)l.bindPopup('EAWS · '+esc(f.properties.id)+'<br>Boundary only. Check the current official bulletin.')}})
}
function baseMap(id){
 const m=L.map(id,{zoomSnap:.1,scrollWheelZoom:false,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false}).setView([46.4,10],6)
 if(location.protocol!=='file:')L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© '+link('https://www.openstreetmap.org/copyright','OpenStreetMap contributors'),maxZoom:18}).addTo(m)
 if(location.protocol==='file:')borderLayer(false).addTo(m)
 if(window.ResizeObserver){
  const observer=new ResizeObserver(()=>m.invalidateSize({animate:false}))
  observer.observe(m.getContainer())
  m.once('unload',()=>observer.disconnect())
 }
 return m
}
function draw(list,fit=true){
 if(fit){
  map.off('zoomend')
 if(list.length)map.fitBounds(layer==='Driving routes'&&list.some(p=>routes[p.id])?list.flatMap(p=>routes[p.id]?.line||[]):list.map(p=>reference(p)||p),{animate:false,padding:[26,24],maxZoom:10})
  map.on('zoomend',()=>draw(filtered(),false))
 }
 markers.clearLayers()
 snowSurface()
 if(layer==='Warning regions')markers.addLayer(borderLayer(true))
 const groups=layer==='Warning regions'?[]:layer==='Driving routes'?list.map(p=>[p]):grouped(list.filter(p=>layer!=='Ski areas'||p.kind==='Ski area').map(p=>{const r=reference(p);return r?{...p,lat:r.lat,lon:r.lon}:p}))
 for(const items of groups){
 if(layer==='Weather'){skyPin(items);continue}
 if(layer==='Snowfall'){if($('pointSwitch').checked)snowMarker(items);continue}
 if(items.length>1){groupMarker(items);continue}
 const p=items[0]
 const d=data[p.id],route=routes[p.id],i=layers.indexOf(layer)
 if(i===6||i===7&&!route)continue
 if(i===7)L.polyline(route.line,{color:'#59634e'}).addTo(markers)
 const value=[list.length<=5?p.name:p.country,snow(amount(d)),snow(d?.depth),wind(d?.wind),z(d?.freeze),'◆',services[p.country][1].split(' ')[0],'→'][i]
 L.marker([p.lat,p.lon],{icon:L.divIcon({className:s.compare.includes(p.id)?'pin active':'pin',html:'<span>'+value+'</span>',iconSize:[i===6?110:i===0&&list.length>5?32:i===0?Math.min(150,18+p.name.length*7):i===5?32:78,24]}),placeId:p.id,title:p.name,alt:p.name}).bindPopup(()=>'<b>'+go(p)+'</b><br>'+p.area+'<br>'+value+' · '+z(d?.z)+'<br>'+locationRow(p)+'<br>'+action(p)+'<br>'+official(p)).addTo(markers)
 }
 const leaders=list.filter(p=>Number.isFinite(amount(data[p.id]))).sort((a,b)=>amount(data[b.id])-amount(data[a.id])).slice(0,3)
 $('leaders').innerHTML=layer==='Snowfall'&&leaders.length?'<b>Highest snowfall · '+periodName()+'</b>'+leaders.map((p,i)=>'<a href="#conditions/'+p.id+'"><small>0'+(i+1)+'</small><span>'+p.name+'</span><strong>'+cm(amount(data[p.id]))+' cm</strong></a>').join(''):''
 $('mapNote').innerHTML=['Destination reference points',periodName()+' · '+(+s.period<0?'past model estimates':'forecast')+' · Markers show Open-Meteo point estimates in cm. + marks the highest amount in a group. Tap for elevation or zoom. Grid and point models can differ.','Modeled depth at selected reference. Station observations unavailable.','10 m model wind','Modeled 0°C level, not snowline','Research locations, not lift coordinates','EAWS micro-regions · Dec 2026 snapshot. Select a polygon for its ID. No danger ratings shown.','Calculated in Plan during this session.',skyNote()+' Symbols show a single point. + means zoom for more. Earlier hours are model estimates.'][layers.indexOf(layer)]+(layer!=='Snowfall'&&layer!=='Weather'&&groups.some(g=>g.length>1)?' · Tap a numbered circle to zoom into nearby locations.':'')+(location.protocol==='file:'?' Run the local preview server for map tiles.':'')
}
function official(p){const [,name,url]=services[p.country];return p.region==='Trentino'?link(providers.Euregio[2],'Avalanche.report · Trentino'):link(url,name)}
const notice='Regional avalanche bulletins do not assess individual slopes or itineraries. Conditions vary locally. Consult the current official bulletin and independently assess actual conditions.'
const disclaimer='Snow Index is an independent mountain research resource. Information may be incomplete, inaccurate or outdated. It does not constitute a safety assessment or professional advice. Users are responsible for independently verifying information and making their own decisions.'
function explore(){
 main.innerHTML=`<div class="hero">
 <img src="vendor/wintermatterhorn.jpg" alt="Snowfields below the Matterhorn in winter" fetchpriority="high" width="960" height="1280">
 <div class="folio">Alpine weather outlook · Public Beta</div>
 <h1>Explore the<br>conditions<span>.</span></h1>
 <a class="byline" href="#methodology" aria-label="Matterhorn, Switzerland. Photography credit and methodology">Matterhorn &nbsp; / &nbsp; CH</a></div>
 <div id="outlook" aria-live="polite"></div>
 <div class="jump"><a href="#snowMap" onclick="jump(event,this)">Snow map</a><a href="#snowMap" onclick="event.preventDefault();showWeather()">Weather map</a><a href="#radarTop" onclick="jump(event,this)">Powder Radar</a><a href="#catalog" onclick="jump(event,this)">Destinations</a><a href="#warnings" onclick="jump(event,this)">Avalanche</a><a href="#windows" onclick="jump(event,this)">Weather Window</a></div><div id="results"></div><section id="snowMap"><div class="row sectionHead"><h2><i>01</i><span id="layerTitle">Alpine snowfall</span></h2><select aria-label="Map layer" onchange="layer=this.value;update(false)">${options(layers,layer)}</select></div>
 <div class="mapActions"><button id="pickPoint" aria-pressed="false" onclick="togglePick()">＋ Pick a point</button><small id="pickNote"></small><div id="dayTools"></div></div><div class="atlas"><div id="snowTools">${periodControls()}${legend()}<div class="switches"><label class="check"><input id="gridSwitch" type="checkbox" checked onchange="toggleSurface(this)"> Regional grid</label><label class="check"><input id="pointSwitch" type="checkbox" checked onchange="toggleSurface(this)"> Destinations</label></div></div>
 <div id="map"></div><aside class="mapSide"><div id="leaders"></div>${mapControls()}</aside></div>
 <div id="gridInfo" class="meta"></div><div id="mapNote" class="meta"></div><details class="notes"><summary>Map sources &amp; interpretation</summary><div id="pointInfo" class="meta"></div></details></section>
 <section id="radarTop"><div class="row"><h2><i>02</i>Powder Radar</h2><button onclick="resetFilters()">Reset filters</button></div>
 ${forecastChoices()}${radarControls()}<label>Location type<select id="kind" onchange="kind=this.selectedIndex?this.value:0;filtersChanged()">${options(['All locations',...new Set(places.map(p=>p.kind))],kind)}</select></label><div id="travelBox"></div><div id="count" aria-live="polite"></div><small id="sortNote"></small>
 <details class="notes"><summary>Forecast coverage &amp; filters</summary><div id="radarMethod" class="meta"></div><p class="meta">Activity filters editorial research tags. Driving filters use routes calculated this session in <a href="#plan">Plan</a>. Modeled values. <a href="#conditions/18">Elevation profiles</a> use mapped terminals where available. Upper does not imply a mountain summit.</p></details><div id="radar"></div></section>
 <section id="catalog"><h2><i>03</i>Destinations & ski areas</h2><div id="areas" class="grid"></div></section>
 <section id="warnings"><h2><i>04</i>Avalanche information</h2><p class="warn">${notice}</p><p>${Object.values(services).map(([c,n,u])=>link(u,c+' · '+n)).join(' &nbsp; ')}</p>${bulletinBox()}${frenchBox()}</section>
 <section id="windows"><h2><i>05</i>Weather Window</h2><div id="window"></div></section>
 <section><h2><i>06</i>Compare conditions</h2><div id="comparison"></div></section><section><a class="planLink" href="#plan">Plan a trip · Driving and shared costs</a></section>`
 picking=false;map=baseMap('map');map.on('click',pickPoint);markers=L.layerGroup().addTo(map);map.on('resize',()=>{if(page==='explore'&&map)draw(filtered())});update()
}
function resetFilters(){kind=minSun=maxWind=skyFilter=tripDate="";tripDay=-1;layer="Snowfall";for(const key of ['country','region','activity','min','height','gust','limit','sort'])delete s[key];s.sort='Forecast snow';s.period=24;if(level||pointModel!=='best_match')switchPoints(0,'best_match');anchor=null;limitRows=12;q=$('search').value='';save();render()}
function valid(x,limit,low=true){return !limit||Number.isFinite(x)&&(low?x>=+limit:x<=+limit)}
function filtered(){
 return (anchor?nearest(anchor,12):matches(q)).filter(p=>{
 const d=data[p.id]
 return accepts(p)&&(!activityTags[s.activity]||activityTags[s.activity].includes(p.id))&&(!s.country||s.country==='All countries'||s.country===services[p.country][0])&&(!s.region||s.region==='All regions'||s.region===p.region)&&valid(d?.z,s.height)&&valid(d?.gust,s.gust,false)&&valid(amount(d),s.min)&&valid(routes[p.id]?.hours,s.limit,false)
 }).sort(order)
}
function range(a,fn){a=a.filter(Number.isFinite);return a.length?fn(Math.min(...a))+' to '+fn(Math.max(...a)):'—'}
function outlook(){
 const data=baseData
 if(!data.some(Boolean))return !pending||failed?'Regional forecasts unavailable.':'Retrieving regional forecasts…'
 const totals=data.map(d=>d.snow(24))
 const changes=data.map(d=>Number.isFinite(d.temp)&&Number.isFinite(d.h.temperature_2m[d.i+24])?d.h.temperature_2m[d.i+24]-d.temp:null)
 const change=range(changes,x=>fmt(s.units==='Imperial'?1.8*x:x,1)+(s.units==='Imperial'?'°F':'°C'))
 const metric=(title,value,path)=>'<div class="reading"><svg aria-hidden="true" viewBox="0 0 28 28"><path d="'+path+'"/></svg><div><span>'+title+'</span><b>'+value.replace(' to ',' – ')+'</b></div></div>'
 const readings=[
  metric('Snowfall · next 24 h',range(totals,snow),'M14 2v24M4 8l20 12M4 20 24 8M10 5l4 4 4-4M10 23l4-4 4 4M5 12l5-1-1-5M23 16l-5 1 1 5M9 22l1-5-5-1M19 6l-1 5 5 1'),
  metric('Wind · now',range(data.map(d=>d.wind),wind),'M2 10h12a3.5 3.5 0 1 0-3.5-3.5M2 14h20a3 3 0 1 0-3-3M2 18h13a3.5 3.5 0 1 1-3.5 3.5'),
  metric('Freezing level',range(data.map(d=>d.freeze),z),'M2 23l8-13 4 6 4-8 8 15H2M2 5h4m4 0h5m5 0h5'),
  metric('Temperature change · 24 h',change,'M10 16V6a3 3 0 0 1 6 0v10a5.5 5.5 0 1 1-6 0M13 11v10M20 6h4m-4 5h3')
 ]
 return '<div class="readings">'+readings.join('')+'</div><div class="summaryLine"><span>Open-Meteo · '+date(data.find(Boolean).t)+' Alpine time · cached '+date(data.find(Boolean).received/1000)+(Date.now()/1000-data.find(Boolean).t>7200?' · STALE':'')+'</span><details><summary>Snowfall by country</summary><div class="countryList">'+Object.keys(services).map(c=>'<div>'+services[c][0]+'<b>'+range(places.filter(p=>p.country===c).map(p=>totals[p.id]),snow)+'</b></div>').join('')+'</div></details><span>Best Match · '+data.filter(Boolean).length+' town points</span></div>'

}
function stamp(d){return pending?'Loading…':d?source+' · '+guidance[pointModel][0]+' · modeled at '+date(d.t)+' Alpine time · retrieved '+loaded+' · provider run time unavailable'+(Date.now()/1000-d.t>7200?' · STALE':''):failed?'Forecast unavailable. <button onclick="load()">Retry</button>':'No available model values.'}
function localDay(d,delta){
 const t=d.t+delta*86400
 return date(t,'day')
}
function calendarSnow(d,when){
 d.days??={}
 if(when in d.days)return d.days[when]
 const a=d.h.time.flatMap((t,j)=>{
 if(Math.abs(t-d.t)>180000)return []
 const day=date(t-1,'day'),hour=+date(t-1,'hour').slice(0,2)
 const use=when==='night'?(day===localDay(d,-1)&&hour>=18||day===localDay(d,0)&&hour<8):day===localDay(d,when)
 return use?[d.h.snowfall[j]]:[]})
 return d.days[when]=a.length?sums(a,a.length):null
}
function radarRow(p,rank){
 const d=data[p.id],r=routes[p.id]
 return ['<div class="rankName"><b class="rank">'+String(rank+1).padStart(2,'0')+'</b><span>'+go(p)+'<small>'+p.region+' · '+p.country+'</small></span>'+fav(p)+'</div>'+(level?'<br><small>'+fmt(d?.z)+' m</small>':''),action(p),snow(amount(d)),...(tripDay>=0?[travelSummary(p)]:[]),snow(amount(d,otherWindow())),snow(d?.depth),z(d?.z),wind(d?.wind),wind(d?.gust),z(d?.freeze),unit(r?.km,'km',1),r?fmt(r.hours,2)+' h':'—',lastSnow(d)==null?'—':lastSnow(d)<0?'None':date(lastSnow(d)),...['night',0,-1].map(k=>snow(d&&calendarSnow(d,k))),...periods.flatMap(n=>[snow(d?.snow(n,false)),snow(d?.snow(n))])]
}
function windows(d){
 if(!d)return 'Unavailable'
 const a=[];let gaps=false
 for(let j=d.i+1;j<=d.i+48;j++){
 const h=d.h,t=h.time[j]
 if(!t){gaps=true;continue}
 const hour=+date(t,'hour').slice(0,2)
 if(hour<9||hour>17)continue
 if(![h.wind_gusts_10m[j],h.wind_speed_10m[j],h.snowfall[j],h.cloud_cover[j],h.sunshine_duration[j],h.precipitation[j]].every(Number.isFinite)){gaps=true;continue}
 if(h.cloud_cover[j]>50||h.sunshine_duration[j]<1800||h.precipitation[j]>.2||h.wind_gusts_10m[j]>35||h.wind_speed_10m[j]>20||h.snowfall[j]>.2)continue
 if(a.at(-1)?.[1]===t-3600)a.at(-1)[1]=t
 else a.push([t-3600,t])
 }
 return a.filter(([l,r])=>r-l>=7200).map(([l,r])=>date(l)+'–'+date(r,'hour')).join(', ')||(gaps?'Incomplete data':'No matching period')
}
const windowNote='Next 48 h · at least two consecutive hourly samples from 08–17 Alpine time with ≥30 min sun per hour, cloud ≤50%, precipitation ≤0.2 mm/h, wind ≤20 km/h, gusts ≤35 km/h and snowfall ≤0.2 cm/h. Weather only. No assessment of terrain, snow stability or safety.'
function update(fit=true){
 if(page!=='explore')return
 refreshSky()
 const list=filtered(),visible=list.slice(0,limitRows)
 $('outlook').innerHTML=outlook()
 $('pointMethod').textContent=layer==='Weather'?'Hourly weather · Open-Meteo Best Match · Alpine time':pointNote()
 $('radarMethod').textContent=pointNote()
 if(fit)$('regionZoom').value='All Alps'
 $('period').value=s.period
 document.querySelectorAll('[data-hour]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.hour===+s.period))
 $('gridInfo').hidden=layer!=='Snowfall'||!$('gridSwitch').checked
 $('pointInfo').innerHTML=stamp(data.find(Boolean))
 draw(list,fit)
 $('results').innerHTML=q?'<div class="row"><h2>'+(anchor?'Nearest to ':'Results for ')+esc(q)+'</h2><button onclick="clearSearch()">Clear search</button></div>'+(list.length?'<div class="grid">'+visible.slice(0,4).map(discovery).join('')+'</div><button onclick="document.getElementById(&quot;catalog&quot;).scrollIntoView()">View '+list.length+' matches</button>':'No matches with current filters. <button onclick="resetFilters()">Reset filters</button>'):''
 $('count').innerHTML=list.length+' of '+places.length+' destinations · '+periodName()+(failed?' Some forecasts unavailable. <button onclick="load()">Retry missing forecasts</button>':'')
 $('sortNote').textContent=(s.sort==='Forecast snow'?'Highest accumulation first · '+periodName():s.sort==='Recent snow'?'Latest hour with modeled snow in the past 72 h':sortNames[sorts.indexOf(s.sort)])+' · Missing values last'
 $('radar').innerHTML='<p class="meta">All snow values are model estimates. Today and overnight (18–08) include forecast hours. — unavailable. Scroll for all periods.</p>'+table(['Location','Compare',periodName(),...(tripDay>=0?[dayTitle(nextDates()[tripDay])]:[]),periodName(otherWindow()),'Model depth','Elevation','Wind','Gust','Freezing','Road','Drive','Last snow · 72h','Overnight','Today','Yesterday',...periods.flatMap(n=>['−'+n+' h','+'+n+' h'])],visible.map(radarRow))+more(list)
 const cells=[...$('radar').querySelectorAll('tbody td:nth-child(3)')]
 const amounts=list.map(p=>amount(data[p.id]))
 const max=Math.max(1,...amounts.filter(Number.isFinite))
 cells.forEach((cell,j)=>{if(Number.isFinite(amounts[j])){cell.className='snow';cell.style.setProperty('--amount',100*amounts[j]/max+'%')}})
 $('areas').innerHTML=visible.map(discovery).join('')+more(list)
 $('window').innerHTML='<p>'+windowNote+'</p><button onclick="retrySky()">Check sunshine &amp; wind</button><p class="meta">'+(skyAt||skyBusy?skyStatus():'Load Best Match hourly forecasts for the selected elevation.')+'</p>'+table(['Location','Matching hours'],visible.map(p=>[go(p),windowFor(p)]))+more(list)
 comparison()
}
function focus(p){return s.activity==='Alpine skiing'?(links[p.id]?link(links[p.id][0],'Ski area'):'Operations unavailable'):s.activity==='Freeride'?official(p):s.activity==='Ski touring'?'<a href="#conditions/'+p.id+'">Wind & snow</a>':'<a href="#plan/'+p.id+'">Plan trip</a>'}
