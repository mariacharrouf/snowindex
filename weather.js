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
  d.daily.precipitation_sum=[];d.h={precipitation:[],cloud_cover:[],sunshine_duration:[],...d.h,visibility:[],precipitation_probability:[]}
  noticeCache('Live detail unavailable. Shared forecast retrieved '+date(d.received/1000)+' Alpine time. Extended range, hourly probabilities and visibility limited.')
  return d
 }
}
async function geocode(name){
 return (await get('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name,count:8}))).results||[]
}
let nextRoute=0
async function drive(a,p){
 if(Date.now()<nextRoute)throw Error('Please wait a second before another route.')
 nextRoute=Date.now()+1500
 const url='https://routing.openstreetmap.de/routed-car/route/v1/driving/'+[a.longitude,a.latitude].join(',')+';'+[p.lon,p.lat].join(',')+'?overview=full&geometries=geojson&alternatives=true'
 const d=await get(url)
 if(!d.routes?.length||d.waypoints.some(w=>w.distance>3000))throw Error('Road connection unavailable.')
 let r=d.routes.find(r=>!crossesForcola(r.geometry.coordinates)),via=''
 if(!r&&p.id===5){
  // Respect the public router's one-request-per-second limit on a second lookup.
  const pass=places.find(x=>x.name==='Passo di Foscagno')
  const after=nextRoute
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,after-Date.now())))
  if(nextRoute!==after)throw Error('Forcola')
  nextRoute=Date.now()+1500
  try{
   const alt=await get(url.replace(';',';'+pass.lon+','+pass.lat+';'))
   if(alt.waypoints?.length===3&&alt.waypoints.every(w=>w.distance<=3000)){
    r=alt.routes.find(x=>!crossesForcola(x.geometry.coordinates))
    via=pass.name
   }
  }catch{throw Error('Forcola')}
 }
 if(!r)throw Error('Forcola')
 return {via,km:r.distance/1000,hours:r.duration/3600,line:r.geometry.coordinates.map(([x,y])=>[y,x]),time:Date.now()}
}

// Geographic screen only. GeoNames 8436240. Never infer road status from the date.
function crossesForcola(coords){
 const pts=coords.map(([lon,lat])=>[(lon-10.05618)*76.7,(lat-46.44093)*111.2])
 return pts.some(([x,y],i)=>{
  const [a,b]=pts[i+1]||[x,y],u=a-x,v=b-y
  const t=Math.max(0,Math.min(1,-(x*u+y*v)/(u*u+v*v||1)))
  return Math.hypot(x+t*u,y+t*v)<0.6
 })
}
