// WMO interpretation groups used by Open-Meteo. Never infer precipitation from temperature.
const skyFields='weather_code,precipitation_probability,sunshine_duration,rain,showers,is_day'
const dayFields='weather_code,sunshine_duration,cloud_cover_mean,precipitation_probability_max,wind_speed_10m_max,wind_direction_10m_dominant,rain_sum,showers_sum'
const pct=n=>Number.isFinite(n)?fmt(n)+'%':'—'
const sunshine=n=>Number.isFinite(n)?fmt(n/3600,1)+' h':'—'
const dayTitle=t=>new Date(t*1000).toLocaleDateString('en-GB',{timeZone:'Europe/Rome',weekday:'short',day:'numeric',month:'short'})
function sky(a,i,short=false){
 const code=a?.weather_code?.[i],night=a?.is_day?.[i]===0
 const mixed=(a?.snowfall?.[i]??a?.snowfall_sum?.[i])>0&&[a?.rain,a?.showers,a?.rain_sum,a?.showers_sum].some(x=>x?.[i]>0)
 const pair=[
 [[0,1],night?'🌙':'☀️',night?'Clear':'Sunny'],[[2],night?'☁️':'⛅','Partly cloudy'],[[3],'☁️','Cloudy'],
 [[45,48],'🌫️','Fog'],[[51,53,55],'🌧️','Drizzle'],[[56,57,66,67],'🧊','Freezing rain / drizzle'],
 [[61,63,65,80,81,82],'🌧️','Rain'],[[71,73,75,77,85,86],'🌨️','Snow'],[[95,96,99],'⛈️','Thunderstorms']
 ].find(x=>x[0].includes(code))
 if(!pair)return '—'
 const [,symbol,label]=mixed&&code<95&&![56,57,66,67].includes(code)?[0,'🌧️❄️','Rain + snow']:pair
 return '<span class="skyIcon" role="img" aria-label="'+label+'" title="'+label+'">'+symbol+'</span>'+(short?'':' '+label)
}
function dayStrip(a){
 return '<div class="week">'+a.time.slice(0,7).map((t,j)=>'<div><strong>'+dayTitle(t)+'</strong><span>'+sky(a,j)+'</span><b>'+temp(a.temperature_2m_min[j])+' / '+temp(a.temperature_2m_max[j])+'</b><small>Sun '+sunshine(a.sunshine_duration[j])+' · '+pct(a.precipitation_probability_max[j])+' precip.</small></div>').join('')+'</div>'
}
// Fetch the additional travel fields on demand, separate from the snow model.
let travel=[],skyBusy=false,skyKey='',skyAt=0,skySeq=0,tripDay=-1,clockHour=12,skyFilter='',minSun='',maxWind='',kind='',picking=false
const travelKey=()=>level+'/'+places.length+'/'+localISO(Date.now()/1000)
const localISO=t=>new Date(t*1000).toLocaleDateString('sv-SE',{timeZone:'Europe/Rome'})
function nextDates(){
 const today=localISO(Date.now()/1000)
 return Array.from({length:7},(_,i)=>Date.parse(today+'T12:00Z')/1000+86400*i)
}
function travelControls(compareOnly=false){
 return '<div class="travel"><label>Travel date · Alpine time<select class="travelDay" onchange="pickDay(+this.value)"><option value="-1">Choose a day</option>'+nextDates().map((t,i)=>'<option value="'+i+'" '+(tripDay===i?'selected':'')+'>'+dayTitle(t)+'</option>').join('')+'</select></label>'+
 (compareOnly?'':'<label>Weather<select onchange="skyFilter=this.selectedIndex?this.value:0;activateSky()">'+options(['All weather','Sunny','Partly cloudy','Cloudy','Rain','Rain + snow','Snow','Fog','Thunderstorms','Drizzle','Freezing rain / drizzle'],skyFilter)+'</select></label>'+
 '<label>Min. sun · h<input type="number" min="0" max="24" value="'+esc(minSun)+'" onchange="minSun=this.value;activateSky()"></label><label>Max. daily wind · km/h<input type="number" min="0" value="'+esc(maxWind)+'" onchange="maxWind=this.value;activateSky()"></label>')+'</div>'
}
function activateSky(){pickDay(Math.max(0,tripDay))}
function pickDay(i){
 tripDay=i
 tripDate=i<0?'':localISO(nextDates()[i])
 if(i<0){minSun=maxWind=skyFilter='';if(layer==='Weather')layer='Snowfall'}
 limitRows=12
 if(i>=0)fetchSky()
 update(false);comparison()
}
function accepts(p){
 if(kind&&kind!==p.kind)return false
 if(tripDay<0)return true
 const a=travel[p.id]?.daily
 return (!skyFilter||sky(a,tripDay).endsWith('</span> '+skyFilter))&&valid(a?.sunshine_duration[tripDay]/3600,minSun)&&valid(a?.wind_speed_10m_max[tripDay],maxWind,false)
}
function skyNote(){
 return skyBusy?'Loading weather…':!travel.some(Boolean)?'Weather unavailable · Open-Meteo Best Match. If rate limited, wait before retrying.':'Open-Meteo Best Match · '+bandNames[level]+' · '+travel.filter(Boolean).length+' points · '+(skyAt?'retrieved '+date(skyAt/1000):'unavailable')+' Alpine time. Daily symbol shows the most severe code. Rain + snow means both during the period. — unavailable.'
}
async function skyRequest(url,index){
 const key='sky-v5-'+index
 try{
  const saved=JSON.parse(sessionStorage.getItem(key))
  if(saved?.url===url&&Date.now()-saved.at<900000&&localISO(saved.at/1000)===localISO(Date.now()/1000))return saved
 }catch{}
 const rows=await get(url),entry={url,rows,at:cache.get(url)?.at||Date.now()}
 try{sessionStorage.setItem(key,JSON.stringify(entry))}catch{}
 return entry
}
function retrySky(){
 if(skyBusy)return
 skyKey=''
 fetchSky()
 update(false);comparison()
}
function skyStatus(){
 return '<small>'+esc(skyNote())+'</small>'+(!skyBusy&&travel.filter(Boolean).length<places.filter(p=>reference(p)).length?'<button onclick="retrySky()">Retry missing weather</button>':'')
}
async function fetchSky(){
 const key=travelKey()
 if(skyKey===key&&(skyBusy||Date.now()-skyAt<900000))return
 const seq=++skySeq
 skyBusy=true;skyKey=key;travel=[];skyAt=0
 const band=level
 const points=places.filter(p=>p.id>=108).map(p=>reference(p)).filter(Boolean)
 const jobs=[snapshot(band).then(rows=>{
  if(seq!==skySeq)return
  for(const [id,row] of Object.entries(rows)){
   const d=parse(row)
   travel[id]={...row,daily:d.daily}
   skyAt=skyAt?Math.min(skyAt,row.received):row.received
  }
 })]
 for(let i=0;i<points.length;i+=24){
  const batch=points.slice(i,i+24)
  jobs.push(skyRequest(query(batch,{forecast_days:7,hourly:'weather_code,is_day,temperature_2m,wind_speed_10m,wind_gusts_10m,sunshine_duration,cloud_cover,precipitation,snowfall,rain,showers',daily:dayFields+',snowfall_sum,temperature_2m_min,temperature_2m_max,wind_gusts_10m_max',...level?{elevation:batch.map(p=>p.height)}:{}}),i).then(({rows,at})=>{
   if(seq!==skySeq)return
   skyAt=skyAt?Math.min(skyAt,at):at
   ;[].concat(rows).forEach((row,j)=>{
    const p=batch[j]
    if(row.daily&&localISO(row.daily.time[0])===localISO(Date.now()/1000)&&(!p.height||p.height===row.elevation))travel[p.id]=row
   })
  }))
 }
 await Promise.allSettled(jobs)
 if(seq!==skySeq)return
 skyBusy=false;skyAt=skyAt||Date.now();update(false);comparison()
}
function skyRows(){
 const i=tripDay
 if(i<0)return []
 return [['Weather · '+dayTitle(nextDates()[i]),a=>sky(a,i)],['Low / high',a=>temp(a?.temperature_2m_min[i])+' / '+temp(a?.temperature_2m_max[i])],['Sunshine',a=>sunshine(a?.sunshine_duration[i])],['Cloud · mean',a=>pct(a?.cloud_cover_mean[i])],['Precip. · max chance',a=>pct(a?.precipitation_probability_max[i])],['Max wind / gust',a=>wind(a?.wind_speed_10m_max[i])+' / '+wind(a?.wind_gusts_10m_max[i])],['From',a=>unit(a?.wind_direction_10m_dominant[i],'dir')]].map(([l,f])=>[l,(_,p)=>f(travel[p.id]?.daily)])
}
function travelSummary(p){
 const a=travel[p.id]?.daily,i=tripDay
 return i<0?'':'<div class="dayBrief">'+sky(a,i)+' · '+sunshine(a?.sunshine_duration[i])+' sun · '+wind(a?.wind_speed_10m_max[i])+' max</div>'
}
function showWeather(){
 layer='Weather'
 if(tripDay<0)activateSky()
 else update(false)
 $('snowMap').scrollIntoView()
}
function refreshSky(){
 if(layer==='Weather'&&tripDay<0){tripDay=0;tripDate=localISO(nextDates()[0])}
 if(tripDay>=0&&tripDate&&tripDate!==localISO(nextDates()[tripDay]))setTrip(tripDate)
 if(tripDay>=0)fetchSky()
 $('layerTitle').textContent=layer==='Snowfall'?'Alpine snowfall':layer
 document.querySelector('[aria-label="Map layer"]').value=layer
 document.querySelector('.mapSide [data-guidance]').parentElement.hidden=layer==='Weather'
 $('travelBox').innerHTML=travelControls()+(tripDay>=0?skyStatus():'')
 $('dayTools').innerHTML=layer==='Weather'?travelControls(true)+'<label>Hour<select id="clockHour" onchange="clockHour=+this.value;update(false)">'+Array.from({length:24},(_,i)=>'<option value="'+i+'" '+(i===clockHour?'selected':'')+'>'+String(i).padStart(2,'0')+':00</option>').join('')+'</select></label>':''
}
function skyPin(items){
 const day=localISO(nextDates()[tripDay]||nextDates()[0]),p=items[0],d=travel[p.id],h=d?.hourly,i=h?.time.findIndex(t=>localISO(t)===day&&parseInt(date(t,'hour'))===clockHour)
 const text=sky(h,i,true)+' '+temp(h?.temperature_2m[i]).replace(' ','')
 const marker=L.marker([p.lat,p.lon],{title:p.name,alt:p.name,icon:L.divIcon({className:'skyPin',iconSize:[91,34],html:text+(items.length>1?' +':'')})}).addTo(markers)
 marker.bindPopup(()=>'<strong>'+go(p)+'</strong><br>'+sky(h,i)+' · '+temp(h?.temperature_2m[i])+' · '+z(d?.elevation)+'<br>'+action(p)+(items.length>1?'<br><button class="closer">Zoom to '+items.length+' points</button>':'')).on('popupopen',e=>{
 const b=e.popup.getElement().querySelector('.closer')
 if(b)b.onclick=()=>map.fitBounds(items.map(x=>[x.lat,x.lon]),{maxZoom:14,padding:[50,50]})
 })
}
function pickPoint({latlng}){
 if(!picking)return
 picking=false
 $('pickPoint').setAttribute('aria-pressed','false')
 const a=+latlng.lat.toFixed(5),b=+latlng.wrap().lng.toFixed(5)
 let p=places.find(x=>x.lat===a&&x.lon===b)
 if(!p){
  p=addPin(a,b)
  try{localStorage.snowPins=JSON.stringify(places.filter(x=>x.country==='XY').map(x=>[x.lat,x.lon]))}catch{$('pickNote').textContent='Storage unavailable. This point lasts only for this visit.'}
 }
 location.hash='conditions/'+p.id
 if(level||pointModel!=='best_match')switchPoints(0,'best_match')
 else load()
}
function weatherAt(k){
 const p=places[s.id],point=reference(p,k)
 $('alt').value=point.height??''
 weather(p,point.height,point)
}
function showHours(){
 $('hourlyPanel').open=true
 $('hourlyPanel').scrollIntoView()
}
function setTrip(v){
 tripDate=v;tripDay=nextDates().findIndex(t=>localISO(t)===v)
 if(tripDay>=0)fetchSky()
 else minSun=maxWind=skyFilter=''
}
function windowFor(p){
 const h=travel[p.id]?.hourly
 if(!h)return '—'
 return windows({h,i:h.time.findLastIndex(t=>t<=Date.now()/1000)})
}
function togglePick(){
 picking=!picking
 $('pickPoint').setAttribute('aria-pressed',picking)
 $('pickNote').textContent=picking?'Tap the map to open a forecast. Coordinates are stored on this device.':''
 map.getContainer().classList.toggle('picking',picking)
}
