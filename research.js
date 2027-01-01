const feed='https://static.avalanche.report/bulletins/latest/EUREGIO_en_CAAMLv6.json'
const providers={
 Switzerland:['Switzerland · SLF','https://aws.slf.ch/api/bulletin/caaml/v4/en/json',services.CH[2],'WSL Institute for Snow and Avalanche Research SLF'],
 Euregio:['Tyrol, South Tyrol & Trentino',feed,'https://avalanche.report/bulletin/latest','Avalanche.report · regional warning services'],
 ...Object.fromEntries([['Piedmont','21','ARPA Piemonte'],['Aosta Valley','23','Regione Valle d’Aosta'],['Lombardy','25','ARPA Lombardia'],['Veneto','34','ARPAV']].map(([name,code,owner])=>[name,[name,'https://bollettini.aineva.it/albina_files/latest/IT-'+code+'_en_CAAMLv6.json',services.IT[2],owner+' / AINEVA']]))
}
function bulletinBox(p){return '<p>Choose the issuing area and check the full bulletin.</p><select aria-label="Issuing area" id="provider" onchange="document.getElementById(&quot;bulletin&quot;).textContent=&quot;Validity unverified&quot;">'+Object.entries(providers).map(([k,a])=>'<option value="'+k+'" '+(k===(p?.country==='CH'?'Switzerland':p?.region||'Euregio')?'selected':'')+'>'+a[0]+'</option>').join('')+'</select> <button onclick="bulletins()">Check official regions</button><div id="bulletin" aria-live="polite">Validity unverified until loaded. Other regions require the official links above.</div>'}
function status(b,now=Date.now()){
 const from=Date.parse(b.validTime?.startTime),to=Date.parse(b.validTime?.endTime),published=Date.parse(b.publicationTime)
 if(!(published<=now&&from<to))return 'Validity unavailable'
 return now>=to?'Expired':now<from?'Not yet valid':'Within published interval'
}
let bulletList=[]
async function bulletins(){
 const target=$('bulletin');target.textContent='Checking validity…'
 try{
 const key=$('provider').value,provider=providers[key]
 const {bulletins}=await get(provider[1],key==='Switzerland'?300000:60000)
 if(!target.isConnected||key!==$('provider').value)return
 bulletList=bulletins.flatMap(b=>b.regions.map(r=>({b,provider,label:r.name+' · '+r.regionID+' · '+b.validTime?.startTime}))).sort((a,b)=>a.label.localeCompare(b.label))
 if(!bulletList.length)throw Error()
 target.innerHTML='<p>Select the exact warning region independently.</p><select aria-label="Warning region" onchange="showBulletin(this.value)"><option value="">Select region</option>'+bulletList.map((r,i)=>'<option value="'+i+'">'+esc(r.label)+'</option>').join('')+'</select><div id="report"></div>'
 }catch{target.textContent='Bulletin unavailable. Consult the official service directly.'}
}
const bound=x=>String(x)+(/^\d+$/.test(x)?' m':'')
const band=e=>[e?.lowerBound!=null?'from '+bound(e.lowerBound):'',e?.upperBound!=null?'to '+bound(e.upperBound):''].join(' ').trim()||'No bounds supplied'
// EAWS / CAAML mainValue only. Unknown or absent danger is never assigned a colour.
function dangerLabel(value){
 const normalized=String(value??'').toLowerCase().replace(/[_ -]/g,'')
 const names=['','Low','Moderate','Considerable','High','Very high']
 const n=names.findIndex((s,i)=>i>0&&(normalized===String(i)||normalized===s.toLowerCase().replace(' ','')))
 return n>0?'<span class="danger d'+n+'">'+n+' · '+names[n]+'</span>':esc(value||'Unrated').replaceAll('_',' ')
}
function showBulletin(i){
 const target=$('report')
 if(i===''){target.innerHTML='';return}
 const {b,provider,label}=bulletList[i]
 const state=status(b)
 target.dataset.index=i
 const rows=a=>(a||[]).map(x=>[x.mainValue?dangerLabel(x.mainValue)+' '+esc(x.customData?.CH?.subdivision):esc(x.problemType).replaceAll('_',' '),...[band(x.elevation),x.validTimePeriod,x.aspects?.join(' ')||'—'].map(y=>esc(y).replaceAll('_',' '))])
 target.innerHTML='<p class="warn">'+esc(label)+' · '+state+'</p><p>Published '+esc(b.publicationTime)+'<br>Valid '+esc(b.validTime?.startTime)+' – '+esc(b.validTime?.endTime)+' · UTC (Z)</p>'+(state==='Within published interval'?table(['Danger / problem','Elevation','Period','Aspects'],[...rows(b.dangerRatings),...rows(b.avalancheProblems)]):'Ratings withheld. Check the original.')+'<p>Selected fields reformatted from the responsible regional warning service via '+link(provider[2],provider[3])+' · '+(provider===providers.Switzerland?link('https://www.slf.ch/','SLF')+' · '+link('https://pro.slf.ch/','Feedback')+' · ':'')+link(provider[1],'CAAML')+' · '+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+'. Read the complete official bulletin above.</p>'
}
setInterval(()=>{
 if($('matrix').open&&s.compare.some(id=>reports[id]&&status(reports[id].b)==='Expired'&&!reports[id].expired)){
  s.compare.forEach(id=>{if(reports[id])reports[id].expired=status(reports[id].b)==='Expired'})
  matrix()
 }
 if($('report')?.innerHTML)showBulletin($('report').dataset.index)
 if(data.some(Boolean)&&Date.now()/1000-data.find(Boolean).t>7200&&page==='explore')update(false)
 if($('validAt')&&Date.now()/1000-Number($('validAt').dataset.time)>7200)$('validAt').textContent='STALE · Reload for current data'
},30000)
function nearby(p){
 return nearest(p,4).map(x=>'<div class="row neighbor"><div>'+go(x)+' · '+unit(distance(p,x),'km',1)+'<br><small>'+x.area+'</small></div>'+action(x)+'</div>').join('')
}
function chart(a,labels){
 const max=Math.max(1,...a.filter(Number.isFinite))
 return '<div class="chart" aria-hidden="true">'+a.map((v,i)=>'<i title="'+labels[i]+' · '+snow(v)+'" style="height:'+(Number.isFinite(v)?Math.max(1,v/max*100):0)+'%"></i>').join('')+'</div>'
}
function conditions(p){
 main.innerHTML=`<section class="row">${dest()}<a href="#plan/${p.id}">Plan trip →</a></section>
 <div class="row"><h1>${p.name} ${fav(p)}</h1>${action(p)}</div><p>${p.region} / ${services[p.country][0]} · ${Math.abs(p.lat)}° ${p.lat<0?'S':'N'} &nbsp; ${Math.abs(p.lon)}° ${p.lon<0?'W':'E'}</p>
 <div class="resources">${externalWeather(p)}</div>
 <section id="weekAhead" aria-live="polite"></section>
 <section id="readings"></section>
 <section id="bulletinArea"><h2>Official avalanche information</h2><p class="warn">${notice}</p>${official(p)} · Confirm validity at source.${p.country==='XY'?' No warning area assigned to map points.':p.country==='FR'?frenchBox():bulletinBox(p)}</section>
 <div id="detail" aria-live="polite"></div>
 <section><h2>Nearby alternatives</h2><p>Straight-line distance from ${p.name}</p>${nearby(p)}</section>`
 station(p)
 weatherAt(reference(p,level)?level:1)
}
let request=0
async function weather(p,alt,point=p){
 const week=$('weekAhead');week.textContent="Loading seven-day weather…"
 const id=++request,target=$('detail')
 target.textContent='Loading forecast…'
 try{
 const d=await detail(point,alt)
 if(id!==request||!target.isConnected)return
 if(p.id>=108){data[p.id]=d;comparison()}
 const {h,i,daily:a}=d
 const hours=h.time.slice(i+1,i+49).map((t,j)=>{
 const k=i+j+1
 return [date(t),sky(h,k),temp(h.temperature_2m[k]),snow(h.snowfall[k]),unit(h.precipitation[k],'mm',1),wind(h.wind_speed_10m[k]),unit(h.wind_direction_10m[k],'dir'),wind(h.wind_gusts_10m[k]),z(h.freezing_level_height[k]),z(h.visibility[k]),fmt(h.cloud_cover[k])+(h.cloud_cover[k]==null?'':'%'),pct(h.precipitation_probability[k]),sunshine(h.sunshine_duration[k])]
 })
 const days=a.time.map((t,j)=>[date(t,'day'),temp(a.temperature_2m_min[j]),temp(a.temperature_2m_max[j]),snow(a.snowfall_sum[j]),unit(a.precipitation_sum[j],'mm',1),wind(a.wind_gusts_10m_max[j]),sky(a,j),sunshine(a.sunshine_duration[j]),pct(a.cloud_cover_mean[j]),pct(a.precipitation_probability_max[j]),wind(a.wind_speed_10m_max[j]),unit(a.wind_direction_10m_dominant[j],'dir')])
 const heads=['Day','Low','High','Snow','Precip.','Gust','Weather','Sun','Cloud','Chance · max','Max wind','From']
 week.innerHTML='<h2>Seven-day weather & snow</h2><p>'+source+' · Best Match · '+esc(point.label||point.name)+' · '+z(d.z)+' · retrieved '+date(d.received/1000)+' Alpine time</p>'+dayStrip(a)+'<div class="weatherNav"><button onclick="showHours()">48 hours ↓</button><button onclick="document.getElementById(&quot;longRange&quot;).open=true;document.getElementById(&quot;longRange&quot;).scrollIntoView()">Days 8–14 ↓</button>'+[1,3].filter(k=>selectedPoint(p,k)).map(k=>'<button aria-pressed="'+(k===(point.height&&sharedBand(point)===3?3:1))+'" onclick="weatherAt('+k+')">'+(p.id>=108?'Selected point':!point.height&&!reference(p,1)?'Location':bandNames[k])+'</button>').join('')+'</div><small>Low / high · peak precipitation probability · most severe daily code. Rain + snow may occur at different hours.</small>'
 target.innerHTML=`<section><p id="validAt" data-time="${d.t}">${source} · model valid ${date(d.t)} Alpine time · retrieved ${date(d.received/1000)} · ${z(d.z)}. Model run time unavailable.</p>
 <div class="metrics">${[['Temperature',temp(d.temp)],['Depth estimate',snow(d.depth)],['Wind',wind(d.wind)],['Gust',wind(d.gust)],['Freezing level',z(d.freeze)]].map(([l,v])=>'<div>'+l+'<strong>'+v+'</strong></div>').join('')}</div>
 <p>Freezing level is not snowline. Snowline and resort reports unavailable. See separate station readings where available. Changing elevation adjusts the model point without resolving local terrain or producing a station reading.</p></section>
 <details><summary>Recent snow & snowfall totals</summary><p>Yesterday ${snow(calendarSnow(d,-1))} · Overnight 18–08 ${snow(calendarSnow(d,'night'))} · Today ${snow(calendarSnow(d,0))}</p>
 ${table(['Period','Past estimate','Forecast'],periods.map(n=>[n+' h',snow(d.snow(n,false)),snow(d.snow(n))]))}</details>

 <section><h2>Wind & snowfall · 48 hours</h2><p>Wind direction is the bearing the wind comes from. Snow transport and slope stability are not estimated.</p>
 ${chart(h.snowfall.slice(i+1,i+49),hours.map(r=>r[0]))}
 <details id="hourlyPanel"><summary>Hourly forecast · snowfall chart above</summary>${table(['Time','Weather','Temp','Snow','Precip.','Wind','From','Gust','Freezing','Visibility','Cloud','Precip. chance','Sun'],hours)}</details></section>
 <section><details><summary>Daily forecast details</summary>${table(heads,days.slice(0,7))}</details>
 <details id="longRange"><summary>Days 8–14 · higher uncertainty</summary>Model availability varies. Longer-range amounts and timing can change substantially.${table(heads,days.slice(7))}</details></section>
`
 }catch{if(id!==request)return;week.textContent='Weather unavailable.';target.innerHTML='Forecast unavailable. Please try again later.'}
}
function costs(a){
 const fuel=2*a.distance*a.consumption*a.price/100
 const total=fuel+a.tolls+a.parking+a.stay+a.food+a.other
 return [fuel,total,total/a.people]
}
const fields={distance:'One-way road km',people:'Travelers',consumption:'Fuel · L/100 km',price:'€/liter',tolls:'Return tolls · €',parking:'Parking · €',stay:'Accommodation · €',food:'Food · €',other:'Other / passes · €'}
let draft={people:1},tripDate=''
function calc(){
 const form=$('costs'),v={}
 for(const k in fields){const field=form.elements[k];draft[k]=field.value;v[k]=Number(field.value)}
 $('totals').innerHTML=form.checkValidity()?costs(v).map((x,i)=>'<div>'+['Return fuel','Trip total','Per person'][i]+'<strong>€'+x.toFixed(2)+'</strong></div>').join(''):'Complete the distance, travelers, consumption and price fields with valid numbers.'
}
function plan(p){
 if(draft.id!==p.id||draft.origin!==s.origin){draft.id=p.id;draft.origin=s.origin;draft.distance=routes[p.id]?.km.toFixed(1)||''}
 main.innerHTML=`<div class="row"><h1>Plan a trip</h1>${action(p)}</div><form class="controls" id="drive"><label>Departure town<input id="from" required minlength="2" value="${esc(s.origin)}"></label><label>Destination${dest()}</label><label>Departure date<input type="date" value="${tripDate}" onchange="setTrip(this.value)"></label><button>Find departure</button></form>
 <p class="warn">Mountain roads may close seasonally. Forcola di Livigno closes in winter. Routes near the pass are excluded regardless of date. ${link("https://www.livigno.eu/en/arrive-by-car","Check Livigno access and tunnel hours")}</p><section><div id="towns"></div><div id="route" aria-live="polite"></div><div id="road" hidden></div><p class="meta">OSRM · FOSSGIS · © OpenStreetMap contributors. Estimates exclude live traffic, seasonal closures and date-specific restrictions. Verify road access independently. You can enter road distance manually below.</p></section>
 <section><h2>Trip costs</h2><p>Enter shared round-trip expenses. Blank optional costs count as €0.</p><form class="controls" id="costs">${Object.entries(fields).map(([k,l],i)=>'<label>'+l+'<input type="number" min="'+(k==='people'?1:0)+'" step="'+(k==='people'?1:'any')+'" name="'+k+'" '+(i<4?'required':'')+' value="'+esc(draft[k])+'"></label>').join('')}</form><div class="metrics" id="totals" aria-live="polite"></div></section>
 <section><h2>Nearby alternatives</h2>Straight-line distances · ${nearby(p)}<p>${official(p)} · <a href="#conditions/${p.id}">Research conditions</a></p></section>`
 $('costs').oninput=calc;$('costs').onsubmit=e=>e.preventDefault();calc()
 if(routes[p.id])routeView(p)
 $('from').oninput=()=>{pref('origin',$('from').value);$('route').textContent='';$('road').hidden=true;$('towns').innerHTML='';$('costs').elements.distance.value='';calc()}
 $('drive').onsubmit=async e=>{
 e.preventDefault()
 const el=$('towns'),name=$('from').value.trim()
 el.textContent='Finding towns…'
 try{
 const towns=await geocode(name)
 if(name!==$('from')?.value.trim())return
 el.innerHTML=towns.length?'<p>Confirm departure</p><select aria-label="Departure match">'+towns.map((t,i)=>'<option value="'+i+'">'+esc([t.name,t.admin1,t.country].filter(Boolean).join(', '))+'</option>').join('')+'</select> <button>Calculate road route</button>':'No town found.'
 if(!towns.length)return
 el.querySelector('button').onclick=async()=>{
 const a=towns[el.querySelector('select').value],output=$('route')
 delete routes[p.id];output.textContent='Calculating…';$('road').hidden=true
 if(a.id!==s.start?.id)routes={}
 s.start={id:a.id,name:[a.name,a.admin1,a.country].filter(Boolean).join(', ')};save()
 $('costs').elements.distance.value='';calc()
 try{
 const r=await drive(a,p)
 if(!output.isConnected||s.start?.id!==a.id)return
 routes[p.id]=r;routeView(p);$('costs').elements.distance.value=r.km.toFixed(1);calc()
 }catch(e){output.textContent=e.message==='Forcola'?'Route withheld because it approaches Forcola di Livigno. Verify winter access and enter a confirmed distance manually.':'Route unavailable. Wait a moment and retry or enter a verified road distance.'}
 }
 }catch{el.textContent='Departure lookup unavailable.'}
 }
}
function routeView(p){
 const r=routes[p.id]
 $('route').textContent=s.start.name+' → '+p.name+(r.via?' via '+r.via+' · verify pass conditions':'')+' · '+fmt(r.km,1)+' km · '+Math.round(r.hours*60)+' min · retrieved '+date(r.time/1000)+' Alpine time'
 $('road').hidden=false
 road?.remove();road=baseMap('road')
 const poly=L.polyline(r.line,{color:'#59634e',weight:5}).addTo(road)
 road.fitBounds(poly.getBounds(),{animate:false,padding:[24,24],maxZoom:12})
}
const pages={
 about:['About','Snow Index is an independent winter mountain research platform for Alpine skiing, freeride and ski touring. We aggregate information without certifying conditions.'],
 methodology:['Methodology & data sources',`<a href="sources.html">Full source register</a><br><br>Mountain data · ${credit}. Terminal heights are terrain estimates. ${link('https://www.openskidata.org/','OpenSkiData')} · ${link('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0')}. Station metadata · Source: MeteoSwiss and ARPA Lombardia. Swiss warnings · ${link('https://www.slf.ch/','WSL Institute for Snow and Avalanche Research SLF')}. Weather by ${source} · ${link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')}. We convert units and sum hourly snowfall ending at each timestamp. Past periods end at the last full hour and forecasts begin there. Alpine time uses Europe/Rome. Depth is modeled snow on the ground. Missing values are shown as —. Estimates may differ from actual conditions, especially in complex terrain. The 108 catalogue locations were selected editorially for winter skiing, freeride and ski touring across Italy, Switzerland, France and Austria. Coverage includes ski areas, smaller local bases, valleys, passes, peaks and winter access points. No minimum snowfall, drive time or lift requirement applies. Valley uses a mapped lower terminal where available. Eight locations use their own coordinates instead and have no upper reference. Upper Mountain uses mapped high terminals or named Chamonix references. This is a selection, not an exhaustive inventory or suitability assessment. Regional snowfall uses ECMWF IFS 0.25° cells delivered by Open-Meteo with model terrain and hourly time processing. Amounts use the provider’s 0.7 cm per mm conversion. Marker groups show the largest visible destination amount. Markers use Best Match at each reference elevation. Historical snowfall is modeled. Region colors are independent of destination filters.<br><br>Geocoding via Open-Meteo / GeoNames. Maps and routes © ${link('https://www.openstreetmap.org/copyright','OpenStreetMap contributors')} · Leaflet · FOSSGIS OSRM. Boundaries from ${link('https://gitlab.com/eaws/eaws-regions','EAWS')} CC0, selected regions only. Official services ${Object.values(services).map(a=>link(a[2],a[1])).join(' · ')}. SLF, AINEVA and Euregio excerpts are reformatted from CC BY 4.0 bulletins.<br><br>${link('https://commons.wikimedia.org/wiki/File:Matterhorn_winter.jpg','Matterhorn winter')} by dibaer · grayscale, mirrored crop under ${link('https://creativecommons.org/licenses/by-sa/2.0/','CC BY-SA 2.0')}. V5 cover · ${link('https://commons.wikimedia.org/wiki/File:Wintermatterhorn.jpg','Wintermatterhorn')} by Oerflee, ${link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')}. Cropped and displayed in monochrome. Manrope · SIL OFL 1.1.`],
 disclaimer:['Disclaimer & limitations',disclaimer+' '+notice],
 terms:['Terms','Provisional terms pending legal review. Use this research service for personal, non-commercial purposes. Verify information at the original sources. Third-party licenses apply. Availability and accuracy are not guaranteed.'],
 privacy:['Privacy','Map points are stored on this device. Their coordinates are sent to Open-Meteo for forecasts. Preferences, favorites, comparisons and departure town stay in local storage until cleared. GitHub Pages hosts shared forecasts and receives request metadata. Browser storage records request times and weights, cooldowns and short-lived point data. No account, advertising or analytics. Requests expose IP and browser metadata to providers. Weather requests include destination coordinates. Departure searches send the entered town to Open-Meteo. Routing sends selected coordinates to FOSSGIS. Hosted map tiles share the viewed area with OpenStreetMap. Hosting providers may keep request logs. Clear site data in your browser to remove saved preferences.'],
 contact:['Contact & corrections','Report a location, source URL, timestamp and correction via '+link('https://github.com/mariacharrouf/snowindex/issues','GitHub Issues')+'. Reports are public. Omit private trip or personal details.']
}
document.querySelector('footer').innerHTML=Object.entries(pages).map(([k,[title]])=>'<a href="#'+k+'">'+title+'</a>').join('')+'<p>'+disclaimer+'</p>'
function render(){
 map?.remove();map=null;road?.remove();road=null
 const [name,id]=location.hash.slice(1).split('/')
 page=name||'explore'
 if(id!==undefined&&places[+id]){s.id=+id;save()}
 document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+page?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'))
 if(page==='conditions')conditions(places[s.id])
 else if(page==='plan')plan(places[s.id])
 else if(Object.hasOwn(pages,page)){const [title,body]=pages[page];main.innerHTML='<h1>'+title+'</h1><p>'+body+'</p>'}
 else{page='explore';explore()}
 comparison()
}
window.onhashchange=()=>{if($('matrix').open)$('matrix').close();render();scrollTo(0,0)}
function jump(e,a){e.preventDefault();$(a.hash.slice(1)).scrollIntoView()}
$('matrix').onclick=e=>{if(e.target.closest('a'))$('matrix').close()}
searchEvents();render();load()

function externalWeather(p){
 const camera={5:'https://webview.livigno.eu/webcam/index',13:'https://www.andermatt-sedrun-disentis.ch/andermatt/en/stories/webcams'}
 const weatherSites={
  CH:['https://www.meteoswiss.admin.ch/','MeteoSwiss'],
  IT:['https://www.meteoam.it/','Meteo Aeronautica'],
  FR:['https://meteofrance.com/meteo-montagne','Météo-France'],
  AT:['https://www.geosphere.at/','GeoSphere Austria']
 }
 const at=p.lat+','+p.lon+',11'
 return [link(camera[p.id]||'https://www.windy.com/webcams?'+at,camera[p.id]?'Local webcams':'Webcam map'),
 weatherSites[p.country]?link(...weatherSites[p.country]):'',link('https://www.windy.com/?'+at,'Windy weather'),
 links[p.id]?link(links[p.id][0],'Ski area'):''].filter(Boolean).join(' ')
}
