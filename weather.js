const cache=new Map(), api='https://api.open-meteo.com/v1/forecast?'
async function get(url,ttl=900000){
 const last=cache.get(url)
 if(last && Date.now()-last.at<ttl)return last.value
 const meteo=new URL(url).hostname.endsWith('.open-meteo.com')
 const task=(meteo?limited(url):fetch(url,{signal:AbortSignal.timeout(20000)})).then(r=>{
  if(!r.ok)throw Error(r.status)
  return r.json()
 })
 cache.set(url,{at:Date.now(),value:task})
 try{return await task}catch(e){cache.delete(url);throw e}
}
const sums=(a,n)=>a?.length===n&&a.every(Number.isFinite)?a.reduce((x,y)=>x+y,0):null
const hourly='snowfall,temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,freezing_level_height,snow_depth'
function parse(d){
 const h=d.hourly, i=h.time.findLastIndex(t=>t<=Date.now()/1000)
 if(i<72||h.time.length-i<=72)throw Error('Insufficient coverage')
 const at=(key)=>h[key]?.[i]??null
 const snow=(n,future=true)=>sums(h.snowfall.slice(future?i+1:i-n+1,future?i+n+1:i+1),n)
 let daily
 if(d.daily){
  const first=d.daily.time.findLastIndex(t=>t<=h.time[i])
  if(first<0)throw Error('Missing current day')
  daily=Object.fromEntries(Object.entries(d.daily).map(([k,a])=>[k,a.slice(first,first+14)]))
 }
 return {h,i,at,snow,received:d.received,z:d.elevation,t:h.time[i],depth:at('snow_depth')==null?null:at('snow_depth')*100,
 wind:at('wind_speed_10m'),gust:at('wind_gusts_10m'),freeze:at('freezing_level_height'),temp:at('temperature_2m'),daily}
}
function query(list,params){
 return api+new URLSearchParams({latitude:list.map(p=>p.lat),longitude:list.map(p=>p.lon),timezone:'Europe/Rome',timeformat:'unixtime',...params})
}
async function overview(list){
 return Promise.all(list.map(async p=>p.id<108?sharedPoint(p):parse(await get(query([p],{past_hours:72,forecast_hours:169,hourly})))))
}
async function detail(p,elevation){
 try{
 const row=await get(query([p],{past_days:4,forecast_days:14,hourly:hourly+',precipitation,visibility,cloud_cover,'+skyFields,daily:dayFields+','+'temperature_2m_min,temperature_2m_max,snowfall_sum,wind_gusts_10m_max,precipitation_sum',...elevation?{elevation}:{}}))
 row.received??=Date.now()
 return parse(row)
 }catch(e){
  if(p.id>=108||elevation&&+elevation!==p.height)throw e
  const d=await sharedPoint(p)
  d.daily.precipitation_sum=[];d.h={...d.h,visibility:[],precipitation_probability:[]}
  noticeCache('Live detail unavailable. Shared forecast retrieved '+date(d.received/1000)+' Alpine time. Extended range, hourly probabilities and visibility limited.')
  return d
 }
}
async function models(p,elevation){
 return (await get(query([p],{forecast_days:5,models:'ecmwf_ifs025,icon_global,gfs_global',hourly:'snowfall',elevation}))).hourly
}
async function geocode(name){
 return (await get('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name,count:8}))).results||[]
}
let nextRoute=0
async function drive(a,p){
 if(Date.now()<nextRoute)throw Error('Please wait a second before another route.')
 nextRoute=Date.now()+1500
 const d=await get('https://routing.openstreetmap.de/routed-car/route/v1/driving/'+[a.longitude,a.latitude].join(',')+';'+[p.lon,p.lat].join(',')+'?overview=simplified&geometries=geojson')
 if(!d.routes?.length||d.waypoints.some(w=>w.distance>3000))throw Error('Road connection unavailable.')
 const r=d.routes[0]
 return {km:r.distance/1000,hours:r.duration/3600,line:r.geometry.coordinates.map(([x,y])=>[y,x]),time:Date.now()}
}
