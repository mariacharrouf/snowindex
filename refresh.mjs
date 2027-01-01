// Build immutable forecast snapshots. No credentials or runtime dependencies.
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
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
const fields=hourly
const days=dayFields+',snowfall_sum,temperature_2m_min,temperature_2m_max,wind_gusts_10m_max'
const weight=(fields.split(',').length+days.split(',').length)/10
const recent=[]
let total=0
async function charge(n){
 if(total+n>950)throw Error('Refresh budget exhausted')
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
   // Explicit connection and transfer timeouts. Charge every attempt, including retries.
   const raw=execFileSync('curl',['-sS','--connect-timeout','20','--max-time','60','-w','%{http_code}',url],{encoding:'utf8',maxBuffer:4000000})
   const status=Number(raw.slice(-3))
   const r={status,ok:status===200}
   if(r.status===429)backoff=Math.max(65000,backoff)
   if(!r.ok)throw Error('Provider '+r.status)
   const rows=[].concat(JSON.parse(raw.slice(0,-3)))
   if(rows.length!==batch.length)throw Error('Partial response')
   return rows.map((r,j)=>{
    const p=batch[j],h=r.hourly
    if(!Number.isFinite(r.elevation)||!h?.snowfall?.some(Number.isFinite)||h.time.length<330||
      (grid?(p.lat!==r.latitude||p.lon!==r.longitude):(r.daily?.time.length!==14||p.height!=null&&p.height!==r.elevation||Math.abs(r.latitude-p.lat)>.25||Math.abs(r.longitude-p.lon)>.25)))throw Error('Invalid forecast '+p.id)
    return {latitude:r.latitude,longitude:r.longitude,elevation:r.elevation,received:Date.now(),hourly:h,daily:r.daily}
   })
  }catch(e){console.warn(e.message,e.cause?.code||'');if(attempt>=3)throw e;await sleep(backoff)}
 }
}
// Only locations without a lower terminal need a separate base-point record.
for(const k of [1,0,4,3]){
 const points=k===4?nodes:places.filter(p=>k||!reference(p,1)).map(p=>reference(p,k)).filter(Boolean)
 if(points.length!==[8,100,0,100,244][k])throw Error('Unexpected coverage')
 const rows={},size=k===4?20:10
 let prior
 for(let i=0;i<points.length;i+=size){
  const part=points.slice(i,i+size)
  try{
   const result=await request(part,k)
   result.forEach((v,j)=>rows[part[j].id??(i+j)]=v)
  }catch(e){
   // A bad batch must not discard successful updates elsewhere.
   console.warn('Batch unavailable',k,i,e.message.slice(0,100))
   if(!prior){
    prior={}
    try{prior=JSON.parse(execFileSync('curl',['-fsS','--max-time','25','https://mariacharrouf.github.io/snowindex/forecast/'+k+'.json'],{encoding:'utf8',maxBuffer:5000000}))}catch{}
   }
   for(const [j,p] of part.entries()){
    const id=p.id??(i+j),row=prior[id]
    if(row?.hourly?.time?.length&&row.received<=Date.now()&&Date.now()-row.received<23*3600000&&(!p.height||row.elevation===p.height)&&Math.abs(row.latitude-p.lat)<.25&&Math.abs(row.longitude-p.lon)<.25)rows[id]=row
   }
  }
 }
 if(!Object.keys(rows).length)throw Error('No usable data for band '+k)
 fs.writeFileSync(out+'/forecast/'+k+'.json',JSON.stringify(rows))
 console.log(k,Object.keys(rows).length,total.toFixed(1),new Date())
}
