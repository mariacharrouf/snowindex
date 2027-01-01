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
function settings(){panel.dataset.config='true';modal('Settings',select('units','Weather units',['Metric','Imperial']))}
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
const periods=[12,24,48,72], layers=['Snowfall','Wind','Freezing Level']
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
 if(list.length)map.fitBounds(list.map(p=>reference(p)||p),{animate:false,padding:[26,24],maxZoom:10})
  map.on('zoomend',()=>draw(filtered(),false))
 }
 markers.clearLayers()
 snowSurface()
 const groups=grouped(list.map(p=>{const r=reference(p);return r?{...p,lat:r.lat,lon:r.lon}:p}))
 for(const items of groups){
 if(layer==='Snowfall'){snowMarker(items);continue}
 if(items.length>1){groupMarker(items);continue}
 const p=items[0]
 const d=data[p.id],value=layer==='Wind'?wind(d?.wind):z(d?.freeze)
 L.marker([p.lat,p.lon],{icon:L.divIcon({className:s.compare.includes(p.id)?'pin active':'pin',html:'<span>'+value+'</span>',iconSize:[80,24]}),placeId:p.id,title:p.name,alt:p.name}).bindPopup(()=>'<b>'+go(p)+'</b><br>'+p.area+'<br>'+value+' · '+z(d?.z)+'<br>'+locationRow(p)+'<br>'+action(p)+'<br>'+official(p)).addTo(markers)
 }
 $('mapNote').textContent=layer==='Snowfall'?'Markers show destination estimates in cm. + shows the largest value in a group. Tap the map to select a location.':(layer==='Wind'?'Wind at 10 m':'Freezing level · 0°C')+' · Numbered groups zoom in. Tap the map to select a location.'
}
function official(p){const [,name,url]=services[p.country];return p.region==='Trentino'?link(providers.Euregio[2],'Avalanche.report · Trentino'):link(url,name)}
const notice='Regional avalanche bulletins do not assess individual slopes or itineraries. Conditions vary locally. Consult the current official bulletin and independently assess actual conditions.'
const disclaimer='Snow Index is an independent mountain research resource. Information may be incomplete, inaccurate or outdated. It does not constitute a safety assessment or professional advice. Users are responsible for independently verifying information and making their own decisions.'
function explore(){
 main.innerHTML=`<div id="results"></div>
 <section id="snowMap"><div class="mapBar"><label>Map layer<select aria-label="Map layer" onchange="layer=this.value;update(false)">${options(layers,layer)}</select></label>${mapControls()}</div>
 <div id="snowTools">${periodControls()}</div><div id="map"></div>
 <div id="scaleBox">${legend()}</div><div id="gridInfo" class="meta"></div>
 <details class="notes"><summary>Map sources &amp; interpretation</summary><div id="mapNote" class="meta"></div><div id="pointInfo" class="meta"></div><small id="pointMethod"></small></details></section>
 <section id="radarTop"><div class="row"><h2>Snowfall Ranking</h2><button onclick="resetFilters()">Reset filters</button></div>
 ${radarControls()}<div id="count" aria-live="polite"></div><div id="radar"></div></section>
 <section class="bulletinLinks"><h3>Official avalanche bulletins</h3>${['IT','CH','FR','AT'].map(c=>link(services[c][2],services[c][1])).join(' ')}</section>`
 map=baseMap('map');map.on('click',pickPoint);markers=L.layerGroup().addTo(map);map.on('resize',()=>{if(page==='explore'&&map)draw(filtered())});update()
}
function resetFilters(){
 delete s.country;delete s.region;s.sort='Forecast snow';s.period=24
 anchor=null;limitRows=12;q=$('search').value='';save();render()
}
function filtered(){
 return (anchor?nearest(anchor,12):matches(q)).filter(p=>
 (!s.country||s.country==='All countries'||s.country===services[p.country][0])&&(!s.region||s.region==='All regions'||s.region===p.region)).sort(order)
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
 const d=data[p.id],value=s.sort==='Lowest gust'?wind(d?.gust):s.sort==='Depth'?snow(d?.depth):snow(amount(d))
 return ['<div class="rankName"><b class="rank">'+(rank+1)+'</b><span>'+go(p)+'<small>'+p.country+' · '+z(d?.z)+'</small></span></div>',value,action(p)]
}
function update(fit=true){
 if(page!=='explore')return
 const list=filtered(),visible=list.slice(0,limitRows)
 $('pointMethod').textContent=pointNote()
 if(fit)$('regionZoom').value='All Alps'
 document.querySelectorAll('[data-hour]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.hour===+s.period))
 $('pointInfo').innerHTML=stamp(data.find(Boolean))
 draw(list,fit)
 $('results').innerHTML=q?'<div class="row">'+(anchor?'Nearest to ':'Results for ')+esc(q)+'<button onclick="clearSearch()">Clear search</button></div>':''
 $('count').innerHTML=list.length+' destinations · '+bandNames[level]+(pending?' · Loading…':' · Missing values last')+(failed?' · Some forecasts unavailable. <button onclick="load()">Retry</button>':'')
 const metric=s.sort==='Depth'?'Depth':s.sort==='Lowest gust'?'Gusts':periodName()
 $('radar').innerHTML=table(['Destination',metric,'Compare'],visible.map(radarRow))+more(list)
 const max=Math.max(1,...list.map(ranking).filter(Number.isFinite))
 $('radar').querySelectorAll('tbody td:nth-child(2)').forEach((cell,j)=>{
  const v=ranking(visible[j]);if(Number.isFinite(v)){cell.className='snow';cell.style.setProperty('--amount',100*v/max+'%')}
 })
 comparison()
}
