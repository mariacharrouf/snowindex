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
 const max=Math.max(1,...a.snowfall_sum.slice(0,7).filter(Number.isFinite))
 return '<div class="week">'+a.time.slice(0,7).map((t,j)=>{
  const v=a.snowfall_sum[j],width=Number.isFinite(v)?100*v/max:0
  return '<div><strong>'+dayTitle(t)+'</strong><span class="symbol">'+sky(a,j)+'</span><b>'+temp(a.temperature_2m_min[j])+' / '+temp(a.temperature_2m_max[j])+'</b><div class="snowBar">Snow '+snow(v)+'<i style="width:'+width+'%;background:'+(colors[bin(v)]||'transparent')+'"></i></div><small>Sun '+sunshine(a.sunshine_duration[j])+' · '+pct(a.precipitation_probability_max[j])+' precip.</small></div>'
 }).join('')+'</div>'
}
let tripDay=-1
const localISO=t=>new Date(t*1000).toLocaleDateString('sv-SE',{timeZone:'Europe/Rome'})
function nextDates(){
 const today=localISO(Date.now()/1000)
 return Array.from({length:7},(_,i)=>Date.parse(today+'T12:00Z')/1000+86400*i)
}
function travelControls(compareOnly=false){
 return '<div class="travel"><label>Travel date · Alpine time<select class="travelDay" onchange="pickDay(+this.value)"><option value="-1">Choose a day</option>'+nextDates().map((t,i)=>'<option value="'+i+'" '+(tripDay===i?'selected':'')+'>'+dayTitle(t)+'</option>').join('')+'</select></label>'+
 '</div>'
}
function pickDay(i){tripDay=i;matrix()}
function skyRows(){
 const i=tripDay
 if(i<0)return []
 return [['Weather · '+dayTitle(nextDates()[i]),a=>sky(a,i)],['Low / high',a=>temp(a?.temperature_2m_min[i])+' / '+temp(a?.temperature_2m_max[i])],['Sunshine',a=>sunshine(a?.sunshine_duration[i])],['Cloud · mean',a=>pct(a?.cloud_cover_mean[i])],['Precip. · max chance',a=>pct(a?.precipitation_probability_max[i])],['Max wind / gust',a=>wind(a?.wind_speed_10m_max[i])+' / '+wind(a?.wind_gusts_10m_max[i])],['From',a=>unit(a?.wind_direction_10m_dominant[i],'dir')]].map(([l,f])=>[l,(_,p)=>f(data[p.id]?.daily)])
}
function pickPoint({latlng}){
 const a=+latlng.lat.toFixed(5),b=+latlng.wrap().lng.toFixed(5)
 let p=places.find(x=>x.lat===a&&x.lon===b)
 if(!p){
  p=addPin(a,b)
  try{localStorage.snowPins=JSON.stringify(places.filter(x=>x.country==='XY').map(x=>[x.lat,x.lon]))}catch{$('cacheNote').hidden=false;$('cacheNote').textContent='Storage unavailable. This point lasts only for this visit.'}
 }
 location.hash='conditions/'+p.id
}
function weatherAt(k){
 const p=places[s.id],point=selectedPoint(p,k)
 if(point)weather(p,point.height,point)
}
function showHours(){
 $('hourlyPanel').open=true
 $('hourlyPanel').scrollIntoView()
}
function setTrip(v){tripDate=v}
