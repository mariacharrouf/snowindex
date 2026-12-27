// Build immutable forecast snapshots. No credentials or runtime dependencies.
import fs from 'node:fs'
import vm from 'node:vm'
import {setTimeout as sleep} from 'node:timers/promises'
const read=f=>fs.readFileSync(f+'.js','utf8')
const extract=(f,start,end)=>read(f).split(start)[1].split(end)[0]
const {places,reference,nodes,hourly,dayFields}=vm.runInNewContext([
 read('places'),read('terrain'),'const nodes=[]'+extract('alpine','const nodes=[]','let regional'),
 'const chamonixLevels='+read('alpine').split('const chamonixLevels=')[1],
 'function reference('+extract('mountain','function reference(','function forecastChoices'),
 'const hourly='+extract('weather','const hourly=','function parse'),
 'const dayFields='+extract('sky','const dayFields=','const pct'),
 ';({places,reference,nodes,hourly,dayFields})'
].join('\n'))
const out=process.argv[2]||'_site'
fs.mkdirSync(out+'/forecast',{recursive:true})
const fields=hourly+',weather_code,is_day,sunshine_duration,cloud_cover,precipitation,rain,showers'
const days=dayFields+',snowfall_sum,temperature_2m_min,temperature_2m_max,wind_gusts_10m_max'
const weight=(fields.split(',').length+days.split(',').length)/10
const recent=[]
let total=0
async function charge(n){
 if(total+n>1460)throw Error('Refresh budget exhausted')
 while(true){
  const now=Date.now()
  while(recent.length&&now-recent[0].at>=62000)recent.shift()
  if(recent.reduce((s,x)=>s+x.n,0)+n<=350)break
  await sleep(62001-(now-recent[0].at))
 }
 recent.push({at:Date.now(),n});total+=n
}
async function request(batch,k){
 const grid=k===4
 const params={latitude:batch.map(p=>p.lat),longitude:batch.map(p=>p.lon),timezone:'Europe/Rome',timeformat:'unixtime',past_days:4,forecast_days:10,
 ...(grid?{models:'ecmwf_ifs025',cell_selection:'nearest',elevation:batch.map(()=>'nan'),hourly:'snowfall'}:{hourly:fields,daily:days,...k?{elevation:batch.map(p=>p.height)}:{}})}
 const url='https://api.open-meteo.com/v1/forecast?'+new URLSearchParams(params)
 for(let attempt=0;;attempt++){
  await charge(batch.length*(grid?1:weight))
  let backoff=5000*2**attempt
  try{
   const r=await fetch(url,{signal:AbortSignal.timeout(45000)})
   if(r.status===429)backoff=Math.max(65000,Number(r.headers.get('retry-after'))*1000||0)
   if(!r.ok)throw Error('Provider '+r.status)
   const rows=[].concat(await r.json())
   if(rows.length!==batch.length)throw Error('Partial response')
   return rows.map((r,j)=>{
    const p=batch[j],h=r.hourly
    if(!Number.isFinite(r.elevation)||!h?.snowfall?.some(Number.isFinite)||h.time.length<330||
      (grid?(p.lat!==r.latitude||p.lon!==r.longitude):(r.daily?.time.length!==14||p.height!=null&&p.height!==r.elevation||Math.abs(r.latitude-p.lat)>.25||Math.abs(r.longitude-p.lon)>.25)))throw Error('Invalid forecast '+p.id)
    return {latitude:r.latitude,longitude:r.longitude,elevation:r.elevation,received:Date.now(),hourly:h,daily:r.daily}
   })
  }catch(e){console.warn(e.message);if(attempt>=2)throw e;await sleep(backoff)}
 }
}
for(const k of [0,4,1,2,3]){
 const points=k===4?nodes:places.map(p=>reference(p,k)).filter(Boolean)
 if(points.length!==[108,100,93,100,244][k])throw Error('Unexpected coverage')
 const rows={},size=k===4?40:22
 for(let i=0;i<points.length;i+=size){
  const part=points.slice(i,i+size),result=await request(part,k)
  result.forEach((v,j)=>rows[part[j].id??(i+j)]=v)
 }
 fs.writeFileSync(out+'/forecast/'+k+'.json',JSON.stringify(rows))
 console.log(k,points.length,total.toFixed(1),new Date())
}
