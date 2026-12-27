// Fixed catalogue requests always use Pages. A missing file never triggers a bulk API fallback.
const snapshotCache=new Map(), HOUR=3600000
function noticeCache(message){
 const el=document.getElementById('cacheNote')
 if(el){el.hidden=false;el.textContent=message}
}
async function snapshot(k){
 let entry=snapshotCache.get(k)
 if(!entry||Date.now()-entry.at>900000){
  const task=fetch('forecast/'+k+'.json',{cache:'no-cache',signal:AbortSignal.timeout(25000)}).then(async r=>{
   if(!r.ok)throw Error('Shared forecast unavailable')
   const rows=await r.json()
   if(Object.keys(rows).length!==[108,100,93,100,244][k])throw Error('Incomplete file')
   return rows
  })
  entry={at:Date.now(),task}
  snapshotCache.set(k,entry)
 }
 const rows=await entry.task
 const received=Object.values(rows)[0].received,age=Date.now()-received
 if(!Number.isFinite(age)||age>24*HOUR||age< -300000){
  noticeCache('Shared forecasts expired or clock incorrect. Forecasts withheld.')
  throw Error('Expired forecast')
 }
 if(age>8*HOUR)noticeCache('STALE · Open-Meteo cached '+date(received/1000)+' Alpine time. Check current conditions at source.')
 return rows
}
const sharedBand=p=>p.height==null?0:[1,2,3].find(k=>{
 const r=reference(places[p.id],k)
 return r&&r.lat===p.lat&&r.lon===p.lon&&r.height===p.height
})
async function sharedPoint(p){
 const row=(await snapshot(sharedBand(p)))[p.id]
 return {...parse(row),model:'best_match',point:p}
}
// Limit user-driven calls independently of the scheduled builder. Serialize reservations across tabs.
let memoryBudget=[],blockedUntil=0,failures=0
function reserve(cost){
 let log=memoryBudget
 try{log=JSON.parse(localStorage.getItem('snow-call-budget')||'[]')
 blockedUntil=Math.max(blockedUntil,Number(localStorage.getItem('snow-retry'))||0)}catch{}
 const now=Date.now()
 log=log.filter(([t])=>now-t<24*HOUR)
 if(now<blockedUntil||[[60000,145],[HOUR,340],[24*HOUR,650]].some(([period,max])=>log.reduce((sum,[time,n])=>sum+(now-time<period?n:0),cost)>max)){
  noticeCache('Live requests paused. Shared forecasts remain available with their retrieval times. Retry later.')
  throw Error('429')
 }
 log.push([now,cost]);memoryBudget=log
 try{localStorage.setItem('snow-call-budget',JSON.stringify(log))}catch{}
}
async function limited(url){
 const q=new URL(url).searchParams,count=k=>q.get(k)?.split(',').length||0
 const vars=(count('hourly')+count('daily'))*(count('models')||1)
 const days=Number(q.get('past_days'))+Number(q.get('forecast_days'))
 const cost=Math.ceil(Math.max(1,count('latitude'))*Math.max(1,vars/10*Math.max(1,days/14)))
 if(navigator.locks)await navigator.locks.request('snow-budget',()=>reserve(cost))
 else reserve(cost)
 const r=await fetch(url,{signal:AbortSignal.timeout(20000)})
 if(r.status===429||r.status>=500){
  const retry=r.headers.get('Retry-After')
  const delay=Number(retry)*1000||Date.parse(retry)-Date.now()||0
  blockedUntil=Math.max(blockedUntil,Date.now()+Math.max(delay,Math.min(3600,60*2**failures++)*1000))
  try{localStorage.setItem('snow-retry',blockedUntil)}catch{}
  noticeCache('Live provider unavailable ('+r.status+'). Shared forecasts retained. Retry after '+date(blockedUntil/1000)+' Alpine time.')
 }else if(r.ok&&Date.now()>blockedUntil)failures=0
 return r
}
