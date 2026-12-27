// Named providers only. A missing field must never inherit values from Best Match.
const guidance={
 best_match:['Best Match','Automatic regional blend',168],
 icon_d2:['ICON-D2','DWD · central Europe · 2.1 km',48],
 meteofrance_arome_france:['AROME France','Météo-France · 2.5 km',48],
 meteoswiss_icon_ch1:['ICON CH1','MeteoSwiss · 1 km',33],
 meteoswiss_icon_ch2:['ICON CH2','MeteoSwiss · 2 km',120]
}
const bandNames=['Town','Valley / base','Mid-mountain','Upper / summit']
let throttled=false
let pointModel='best_match',level=0,baseData=[],pending=false,loadGeneration=0,profileGeneration=0
function reference(p,k=level){
 if(!k)return {...p,label:p.name}
 if(p.id===18){
  const [label,lat,lon,height,url]=chamonixLevels[k-1]
  return {id:p.id,lat,lon,height,label,url}
 }
 const terminal=terminals[p.id]?.[k]
 if(!terminal)return null
 const [lat,lon,height,lift,way,end]=terminal
 return {id:p.id,lat,lon,height,label:lift+(end?' · upper terminal':' · lower terminal'),url:'https://www.openstreetmap.org/'+way}
}
function forecastChoices(){
 return '<div class="forecastChoices"><label>Destination elevation<select data-level onchange="switchPoints(+this.value,pointModel)">'+bandNames.map((x,i)=>'<option value="'+i+'" '+(level===i?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'+
 '<label>Point model<select data-guidance onchange="switchPoints(level,this.value)">'+Object.entries(guidance).map(([k,v])=>'<option value="'+k+'" '+(pointModel===k?'selected':'')+'>'+v[0]+'</option>').join('')+'</select></label></div>'
}
function method(){
 const [name,info,max]=guidance[pointModel]
 return bandNames[level]+' · '+name+' · '+info+' · up to '+max+' h. '+(s.period>max?'Selected forecast exceeds model horizon. ':'')+'Incomplete periods show —. Regional colors always use ECMWF IFS.'
}
function mapControls(){
 return forecastChoices()+'<div class="regionBar"><label>Zoom to region<select id="regionZoom" onchange="zoomArea(this.value)">'+options(['All Alps',...new Set(regions)],'All Alps')+'</select></label><small id="pointMethod" aria-live="polite"></small></div>'
}
function zoomArea(name){
 const points=filtered().filter(p=>name==='All Alps'||p.region===name)
 if(!points.length){$('pointMethod').textContent='No matches here. Adjust Powder Radar filters or clear your search.';return}
 $('pointMethod').textContent=method()
 map.fitBounds(points.map(p=>reference(p)||p),{padding:[36,28],maxZoom:11,animate:false})
}
async function requestPoints(points,model){
 if(model==='best_match'&&points.every(p=>p.id<108))return Promise.all(points.map(sharedPoint))
 const url=query(points,{...(points[0].height!=null?{elevation:points.map(p=>p.height)}:{}),models:model,past_hours:72,forecast_hours:169,hourly})
 const rows=[].concat(await get(url))
 if(rows.length!==points.length)throw Error('Incomplete response')
 return rows.map((row,i)=>{
  const p=points[i]
  if(p.height!=null&&row.elevation!==p.height||distance(p,{lat:row.latitude,lon:row.longitude})>25)return null
  try{return {...parse(row),model,received:row.received??(row.received=Date.now()),point:p}}catch{return null}
 })
}
let switchTimer
function switchPoints(k,model){
 if(!guidance[model]||!bandNames[k])return
 level=k;pointModel=model
 if(tripDay>=0||skyAt)fetchSky()
 document.querySelectorAll('[data-level]').forEach(x=>x.value=k)
 document.querySelectorAll('[data-guidance]').forEach(x=>x.value=model)
 clearTimeout(switchTimer)
 ++loadGeneration
 data=[];pending=true;failed=false
 update();comparison()
 if(page==='conditions')mountainProfile(places[s.id])
 switchTimer=setTimeout(load,300)
}
async function load(){
 const generation=++loadGeneration,model=pointModel,k=level
 const points=places.map(p=>reference(p,k)).filter(Boolean)
 const town=!k&&model==='best_match'
 const rows=[]
 let errors=false
 pending=true;throttled=false
 if(town&&baseData.filter(Boolean).length===places.length&&Date.now()-baseData[0].received<900000&&baseData[0].t===Math.floor(Date.now()/3600000)*3600){
  Object.assign(rows,baseData)
 }else{
  const chunks=[]
  for(const group of [points.filter(p=>p.id<108),points.filter(p=>p.id>=108)]){
   for(let i=0;i<group.length;i+=26)chunks.push(group.slice(i,i+26))
  }
  const result=await Promise.allSettled(chunks.map(a=>town?overview(a):requestPoints(a,model)))
  if(generation!==loadGeneration)return
  result.forEach((v,j)=>{
   if(v.status!=='fulfilled'){if(v.reason?.message==='429')throttled=true;errors=true;return}
   v.value.forEach((d,i)=>{if(d)rows[chunks[j][i].id]=d})
  })
 }
 if(generation!==loadGeneration)return
 pending=false;failed=errors;data=rows
 if(town)baseData=rows
 loaded=date((data.find(Boolean)?.received||Date.now())/1000)
 const grid=loadGrid()
 update();comparison()
 await grid
 if(page==='explore')draw(filtered(),false)
}
function pointNote(){
 const complete=data.filter(d=>Number.isFinite(amount(d))).length
 return (throttled?'Provider rate limit reached. Retry later. ':'')+(pending?'Loading points… ':complete+' / '+places.length+' complete totals · ')+method()
}
function locationRow(p){
 const point=reference(p)
 return point?'<a class="meta" href="#conditions/'+p.id+'">'+esc(point.label)+'</a>':'No reference'
}
const credit='Lift references · '+link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')+' · '+link('https://openskimap.org','OpenSkiMap.org')+' · Skimap.org · Who’s On First · © Mapterhorn · '+link('terrain.js','ODbL extract')
async function mountainProfile(p){
 const target=$('profile'),generation=++profileGeneration,model=pointModel
 if(!target)return
 const points=[1,2,3].map(k=>reference(p,k)).filter(Boolean)
 if(!points.length){target.innerHTML='<p>Mountain reference elevations unavailable. Town forecasts and custom model elevations are below.</p>';return}
 target.innerHTML='<p>Loading elevation profile…</p>'
 try{
  const rows=await requestPoints(points,model)
  if(!target.isConnected||generation!==profileGeneration)return
  const n=Math.min(72,Math.abs(s.period)),future=s.period>0?s.period:n
  const amounts=points.map((point,i)=>{
   const d=rows[i],k=point===points[0]?1:point===points.at(-1)?3:2
   return ['<b>'+bandNames[k]+'</b><br>'+link(point.url,esc(point.label)),point.height+' m',snow(d?.snow(n,false)),snow(d?.snow(+future)),snow(d?.depth),temp(d?.temp),wind(d?.wind),wind(d?.gust),z(d?.freeze)]
  })
  const sample=rows.find(Boolean)
  target.innerHTML='<h3>Elevation profile</h3><p class="meta">'+source+' · '+guidance[model][0]+' · '+(sample?'valid '+date(sample.t)+' Alpine time · retrieved '+date(sample.received/1000):'unavailable')+'</p>'+
   table(['Reference','Elevation','Past '+n+' h','Next '+future+' h','Model depth','Temp','Wind','Gust','Freezing'],amounts)+
   '<p class="meta">Modeled values at requested coordinates and heights. Wind and snow can share one grid cell. Missing fields are unavailable. '+(points.length===2?'No verified intermediate point. ':'')+''+(p.id===18?'Named terrain points.':esc(terminals[p.id][0])+'. Upper means a mapped lift terminal, not necessarily the summit. '+credit)+'</p>'
  const captions=[...target.querySelectorAll('th')].map(th=>th.textContent)
  target.querySelectorAll('tbody tr').forEach((row,i)=>{
   row.classList.toggle('currentBand',reference(p)?.url===points[i].url&&reference(p)?.height===points[i].height)
   ;[...row.cells].forEach((cell,j)=>cell.dataset.caption=captions[j])
  })
 }catch{if(generation===profileGeneration)target.textContent='Elevation forecast unavailable for this model.'}
}
