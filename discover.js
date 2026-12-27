// Named places outside the catalogue act as origins for nearby research.
let anchor=null, lookupId=0, candidates=[], limitRows=12
function distance(a,b){
 const r=Math.PI/180
 return 12742*Math.asin(Math.sqrt(Math.sin((b.lat-a.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((b.lon-a.lon)*r/2)**2))
}
function nearest(a,n=8){
 return places.filter(p=>p!==a).sort((x,y)=>distance(a,x)-distance(a,y)).slice(0,n)
}
function searchMenu(){
 const el=$('matches')
 if(!q.trim()){el.hidden=true;return}
 const list=matches(q).sort((a,b)=>Number(norm(b.name)===norm(q))-Number(norm(a.name)===norm(q)))
 el.hidden=false
 el.innerHTML=list.slice(0,5).map(p=>'<div class="match">'+go(p)+'<small>'+p.region+' · '+p.country+'</small>'+action(p)+'</div>').join('')+
 '<button class="wide" onclick="lookup()">Find ski areas near “'+esc(q)+'”</button><div id="geo" aria-live="polite"></div>'
}
async function lookup(){
 const n=++lookupId,box=$('geo')
 if(!box)return
 box.textContent='Searching Open-Meteo / GeoNames…'
 try{
 const results=await geocode(q.trim())
 if(n!==lookupId||!box.isConnected)return
 candidates=results
 box.innerHTML=results.length?results.map((r,i)=>'<button class="town" onclick="around('+i+')">'+esc([r.name,r.admin1,r.country].filter(Boolean).join(' · '))+'</button>').join(''):'No places found. Try a town or valley.'
 }catch{box.textContent='Geographic search unavailable. The Alpine catalogue still works.'}
}
function around(i){
 const a=candidates[i]
 anchor={name:a.name,lat:a.latitude,lon:a.longitude}
 $('matches').hidden=true
 q=$('search').value=a.name
 update()
 $('results').scrollIntoView({block:'start'})
}
function clearSearch(){
 anchor=null;q=$('search').value='';$('matches').hidden=true;limitRows=12;update()
}
function filtersChanged(){limitRows=12;update()}
function searchEvents(){
 $('search').oninput=()=>{
  lookupId++;anchor=null;q=$('search').value;limitRows=12
  if(page!=='explore')location.hash='explore'
  else update()
  searchMenu()
 }
 $('search').onfocus=searchMenu
 $('search').onkeydown=e=>{
  if(e.key==='Escape'&&!$('matches').hidden){e.preventDefault();$('matches').hidden=true}
  if(e.key!=='Enter'||!q.trim())return
  const p=matches(q).find(x=>norm(x.name)===norm(q))||matches(q)[0]
  if(p){$('matches').hidden=true;location.hash='conditions/'+p.id}
  else {if($('matches').hidden)searchMenu();lookup()}
 }
 document.addEventListener('click',e=>{if(!e.target.closest('.finder')||e.target.closest('.finder a'))$('matches').hidden=true})
}
function discovery(p){
 const d=data[p.id]
 return '<article><div class="row"><small>'+p.country+' &nbsp; / &nbsp; '+p.region+'</small>'+fav(p)+'</div><h3>'+go(p)+'</h3><div class="areaNames">'+p.kind+' · '+p.area+'</div>'+travelSummary(p)+
 (anchor?'<small>'+unit(distance(anchor,p),'km',1)+' straight line</small>':'')+
 '<div class="facts"><div><small>'+periodName()+'</small><b>'+snow(amount(d))+'</b></div><div><small>Elevation</small><b>'+z(d?.z)+'</b></div></div><div class="row">'+action(p)+focus(p)+'</div></article>'
}
function more(list){
 return list.length<=limitRows?'':'<button class="more" onclick="limitRows+=24;update()">Show more · '+limitRows+' of '+list.length+'</button>'
}
function action(p){
 const active=s.compare.includes(p.id)
 return '<button class="pick" '+(!active&&s.compare.length>=4?'disabled ':'')+'data-pick="'+p.id+'" aria-label="Compare '+p.name+'" aria-pressed="'+active+'" onclick="compare('+p.id+')">'+(active?'✓ Selected':'Add to compare')+'</button>'
}
function compare(id){
 s.compare=cleanSelections(s.compare)
 if(!Number.isInteger(id)||!places[id])return
 const selected=s.compare.includes(id)
 if(selected)delete reports[id]
 if(!selected&&s.compare.length>=4){
  $('hint').textContent='Four selected. Remove one to add another.'
  return
 }
 s.compare=selected?s.compare.filter(i=>i!==id):[...s.compare,id]
 save();comparison()
 if(map)markers.eachLayer(m=>{if(m.options.placeId===id)m.getElement()?.classList.toggle('active',!selected)})
}
function comparison(){
 s.compare=cleanSelections(s.compare)
 const list=s.compare.map(i=>places[i])
 document.querySelectorAll('[data-pick]').forEach(b=>{
  const active=s.compare.includes(+b.dataset.pick)
  b.disabled=!active&&list.length>=4;b.setAttribute('aria-pressed',active);b.textContent=active?'✓ Selected':'Add to compare'
 })
 const tray=$('tray')
 tray.hidden=false;tray.classList.toggle("empty",!list.length)
 document.body.classList.add('hasTray')
 tray.innerHTML='<div class="chips">'+list.map(p=>'<button aria-label="Remove '+p.name+'" onclick="compare('+p.id+')"><span>'+p.name+'</span> ×</button>').join('')+'</div><button class="openCompare" onclick="openCompare()">Compare '+list.length+'/4</button><small id="hint" role="status"></small>'
 if(!list.length){tray.querySelector('.openCompare').disabled=true;tray.querySelector('.chips').textContent='Select up to four destinations'}
 if($('comparison'))$('comparison').innerHTML=(list.length?'<button onclick="openCompare()">Compare selected locations ('+list.length+')</button>':'Select up to four locations above.')+'<h3>Favorites</h3>'+(s.fav.map(i=>go(places[i])).join(' · ')||'Use ♡ to save a destination.')
 if($('matrix').open){if(list.length)matrix();else $('matrix').close()}
}
function openCompare(){
 if(!s.compare.length){$('areas')?.scrollIntoView();return}
 matrix();$('matrix').showModal()
}
function matrix(){
 const list=s.compare.map(i=>places[i])
 const rows=[...skyRows(),
 ['Snowfall · '+periodName(),d=>snow(amount(d))],
 ['Snowfall · '+periodName(otherWindow()),d=>snow(amount(d,otherWindow()))],
 ['Modeled snow depth',d=>snow(d?.depth)],
 ['Reference · '+bandNames[level],(d,p)=>locationRow(p)],['Elevation · meters',d=>Number.isFinite(d?.z)?fmt(d.z)+' m':'—'],['Temperature',d=>temp(d?.temp)],
 ['Wind',d=>wind(d?.wind)],['Gusts',d=>wind(d?.gust)],['Freezing level',d=>z(d?.freeze)],
 ['Official avalanche bulletin',(d,p)=>warningLink(p)],
 ['Regional danger · confirm region first',(d,p)=>warningValue(p)],
 ['Validity · Alpine time',(d,p)=>validity(p)],
 ['Driving time'+(s.start?.name?' from '+esc(s.start.name):''),(d,p)=>'<a href="#plan/'+p.id+'">'+(routes[p.id]?Math.round(routes[p.id].hours*60)+' min':'Plan route')+'</a>'],
 ['Road distance',(d,p)=>unit(routes[p.id]?.km,'km',1)]]
 const columns=fn=>'<div class="columns">'+list.map(p=>'<div>'+fn(p)+'</div>').join('')+'</div>'
 $('matrix').style.setProperty('--n',list.length)
 $('matrix').innerHTML='<div class="fixed"><div class="row"><h2>Compare conditions</h2><button onclick="document.getElementById(&quot;matrix&quot;).close()">Close</button></div>'+
 columns(p=>go(p)+'<button class="plain" aria-label="Remove '+p.name+'" onclick="compare('+p.id+')">×</button>')+'</div>'+
 forecastChoices()+travelControls(true)+(tripDay>=0?'<p class="meta">'+skyNote()+'</p>':'')+'<details class="notes"><summary>Model &amp; coverage</summary><p class="meta">'+esc(pointNote())+'</p></details>'+rows.map(([l,fn])=>'<div class="metricRow"><div class="measure">'+l+'</div>'+columns(p=>fn(data[p.id],p))+'</div>').join('')+
 '<p class="meta">Selected regional extracts · '+[...new Set(list.filter(p=>reports[p.id]).map(p=>issuer(p)[3]))].join(' / ')+' · '+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+'. Confirm changes at source.</p><p class="meta">'+stamp(data.find(Boolean))+' · Requested elevations vary. — unavailable.</p><p>'+notice+'</p>'
}

// Group markers in screen space without averaging or transferring forecasts.
function grouped(list){
 const groups=[]
 for(const p of list){
  const pos=map.latLngToLayerPoint([p.lat,p.lon])
  const group=groups.find(g=>Math.abs(g.pos.x-pos.x)<(layer==='Destinations'||layer==='Ski areas'?39:layer==='Snowfall'?51:layer==='Weather'?98:82)&&Math.abs(g.pos.y-pos.y)<(layer==='Weather'?39:33))
  if(group)group.items.push(p)
  else groups.push({pos,items:[p]})
 }
 return groups.map(g=>g.items)
}
function groupMarker(items){
 const p=items[0],label=items.length+' locations · Zoom in'
 L.marker([p.lat,p.lon],{title:label,alt:label,icon:L.divIcon({className:'groupPin',html:'<span>'+items.length+'</span>',iconSize:[32,32]})})
 .on('click',()=>map.fitBounds(items.map(p=>[p.lat,p.lon]),{padding:[65,60],animate:false,maxZoom:14})).addTo(markers)
}
const reports={}
function issuer(p){
 return p.country==='CH'?providers.Switzerland:providers[p.region]||(['Trentino','Tyrol'].includes(p.region)?providers.Euregio:null)
}
function warningLink(p){
 if(p.country==='XY')return official(p)
 const provider=issuer(p)
 const name=({CH:'SLF',FR:'Météo-France',AT:'Tyrol'})[p.country]||(p.region==='Trentino'?'Trentino':'AINEVA')
 return link(provider?.[2]||services[p.country][2],name)
}
function warningValue(p){
 const item=reports[p.id]
 if(!item)return issuer(p)?'<button class="chooseRegion" onclick="selectRegion('+p.id+')">Choose region</button>':'See source'
 const {b,r}=item,state=status(b)
 return '<button class="chooseRegion" onclick="selectRegion('+p.id+')">'+esc(r.name)+'</button><br>'+
 (state==='Within published interval'?(b.dangerRatings||[]).map(x=>esc([x.mainValue,band(x.elevation),x.validTimePeriod].join(' · ')).replaceAll('_',' ')).join('<hr>')||'Unavailable':state)
}
async function selectRegion(id){
 const p=places[id],provider=issuer(p)
 modal(p.name,'<div id="regionChoice">Loading official regions…</div>')
 const el=$('regionChoice')
 try{
  const {bulletins}=await get(provider[1],p.country==='CH'?300000:60000)
  const choices=bulletins.flatMap(b=>b.regions.map(r=>({b,r})))
  if(!choices.length)throw Error()
  el.innerHTML='<p>Check your exact warning region with '+link(provider[2],provider[3])+'. The selected region applies only to this comparison.</p><select aria-label="Select official warning region"><option value="">No region selected</option>'+choices.map(({r,b},i)=>'<option value="'+i+'">'+esc(r.name+' · '+r.regionID+' · '+status(b)+' · '+b.validTime?.startTime)+'</option>').join('')+'</select><p>'+notice+'</p>'
  el.querySelector('select').onchange=e=>{
   reports[id]=choices[e.target.value];panel.close();matrix()
  }
 }catch{el.textContent='Warning regions unavailable. Consult the issuing authority.'}
}
function validity(p){
 const item=reports[p.id]
 if(!item)return '—'
 const {b,r}=item
 const stamp=t=>Number.isFinite(Date.parse(t))?date(Date.parse(t)/1000):'—'
 return esc(r.regionID)+'<br>'+stamp(b.validTime?.startTime)+' – '+stamp(b.validTime?.endTime)+'<br>Issued '+stamp(b.publicationTime)
}
