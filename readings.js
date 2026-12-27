const swissData='https://data.geo.admin.ch/ch.meteoschweiz.ogd-nime/'
const lombardyData='https://www.dati.lombardia.it/resource/647i-nhxk.json'
const safeReading=x=>x!=null&&String(x).trim()!==''&&Number.isFinite(+x)&&+x>=0?+x:null
async function textFetch(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(15000)})
 if(!r.ok)throw Error('Source unavailable')
 return r.text()
}
function swissReading(csv,id){
 const [head,...lines]=csv.trim().split(/\r?\n/).map(x=>x.split(';'))
 const records=[]
 for(const row of lines){
  if(row[0]!==id)continue
  const [day,month,year]=row[1].split(' ')[0].split('.').map(Number)
  const t=Date.UTC(year,month-1,day,6)/1000
  for(const [key,name,end] of [['hns000d0','Fresh snow · 24 h',t+86400],['hto000d0','Depth',t]]){
   const value=safeReading(row[head.indexOf(key)])
   if(value!=null&&end<=Date.now()/1000)records.push({name,end,value,fresh:key==='hns000d0'})
  }
 }
 return [true,false].map(flag=>records.filter(r=>r.fresh===flag).sort((a,b)=>b.end-a.end)[0]).filter(Boolean)
}
function italianReading(rows,id){
 const out=[]
 for(const row of rows){
  const value=safeReading(row.valore),end=Date.parse(row.data+'+01:00')/1000
  if(row.idsensore===id&&['VA','VV'].includes(row.stato)&&row.idoperatore==='1'&&value!=null&&end<=Date.now()/1000){
   if(!out.length||end%3600===0)out.push({name:out.length?'Depth · last full hour':'Depth',end,value})
   if(end%3600===0)break
  }
 }
 return out
}
async function station(p){
 const el=$('readings'),st=stations[p.id]
 if(!st){
  el.innerHTML='<p>Local measured snowfall and depth unavailable. Resort reports unavailable.</p>'+(p.region==='Veneto'?link('https://meteo.arpa.veneto.it/?page=dati_oggi','ARPAV station readings'):'')
  return
 }
 const [id,name,lat,lon,height]=st,swiss=p.country==='CH'
 const url=swiss?swissData+id.toLowerCase()+'/ogd-nime_'+id.toLowerCase()+'_d_recent.csv':lombardyData+'?idsensore='+id+'&%24order=data%20DESC&%24limit=24'
 const title='<h3>Measured snow · '+esc(name)+'</h3><p>'+height+' m · '+fmt(distance(p,{lat,lon}),1)+' km straight line from '+esc(p.name)+' · '+link(url,swiss?'Source: MeteoSwiss':'ARPA Lombardia')+'</p>'
 el.innerHTML=title+'Checking observations…'
 try{
  const values=swiss?swissReading(await textFetch(url),id):italianReading(await get(url),id)
  if(!values.length)throw Error()
  let h
  try{h=(await get(query([{lat,lon}],{elevation:height,hourly:'snowfall,snow_depth',past_hours:168,forecast_hours:1}))).hourly}catch{}
  const lines=values.map(v=>{
   const i=h?.time.indexOf(v.end)??-1
   const actual=i<0?null:v.fresh?i>=24?sums(h.snowfall.slice(i-23,i+1),24):null:Number.isFinite(h.snow_depth[i])?100*h.snow_depth[i]:null
   const age=Date.now()/1000-v.end
   return [v.name,date(v.end)+(age>(swiss?129600:21600)?' · STALE':''),snow(v.value),snow(actual)]
  })
  el.innerHTML=title+table(['Field','End · Alpine time','Measured','Model'],lines)+
   '<p class="meta">'+(swiss?'Manual readings. Fresh snow covers 06 UTC to 06 UTC the next day. Depth is the reference morning at 06 UTC.':'Sensor mean · source time in fixed CET. No measured fresh snow in this feed.')+
   ' '+source+' Best Match at station coordinates and elevation, matched only at exact hours. — unavailable. Resort reports unavailable. Retrieved '+date(Date.now()/1000)+'.</p>'
 }catch{el.innerHTML=title+'No valid station readings available. Resort reports unavailable.'}
}

// Archive metadata only. The public mirror can lag the authenticated live API.
const frenchArchive='https://files.data.gouv.fr/meteofrance/data/BULLETIN/BRA/'
const massifs=['Aravis','Bauges','Beaufortain','Belledonne','Chablais','Chartreuse','Grandes-Rousses','Haute-Maurienne','Haute-Tarentaise','Maurienne','Mont-Blanc','Oisans','Thabor','Vanoise','Vercors']
function frenchBox(){
 return '<details><summary>France · Météo-France archive</summary><p class="warn">Delayed archive. Verify current warnings with '+official(places[18])+'.</p><select id="massif" onchange="document.getElementById(&quot;archiveResult&quot;).textContent=&quot;&quot; " aria-label="French massif">'+options(massifs,'Mont-Blanc')+'</select> <button onclick="archiveLookup()">Check archive</button><div id="archiveResult" role="status"></div></details>'
}
async function archiveLookup(){
 const target=$('archiveResult'),name=$('massif').value
 target.textContent='Checking archive dates…'
 try{
  for(let n=0;n<5;n++){
   const path=frenchArchive+new Date(Date.now()-n*86400000).toISOString().slice(0,10).replaceAll('-','/')+'/xml/'
   let listing
   try{listing=await textFetch(path)}catch{continue}
   const file=[...listing.matchAll(/href="[^"]*?([A-Za-z-]+_\d{14}\.xml)"/g)].map(m=>m[1]).filter(x=>x.startsWith(name+'_')).sort().pop()
   if(!file)continue
   const root=new DOMParser().parseFromString(await textFetch(path+file),'application/xml').documentElement
   if(root.getAttribute('MASSIF')!==name||root.getAttribute('TYPEBULLETIN')!=='BRA')continue
   if(!target.isConnected||$('massif')?.value!==name)return
   const issued=root.getAttribute('DATEBULLETIN'),end=root.getAttribute('DATEVALIDITE')
   const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',dateStyle:'short',timeStyle:'medium'}).format(new Date()).replace(' ','T')
   target.innerHTML='<p class="warn">'+(end&&end<=now?'Expired':'Current validity unverified')+' · '+esc(name)+'</p><p>Issued '+esc(issued)+' · validity ends '+esc(end)+' (France local time). '+link(path+file,'Météo-France archive XML')+'. Ratings withheld. Use the current service above.</p>'
   return
  }
  throw Error()
 }catch{target.textContent='Archive unavailable for the last five dates. Consult the current bulletin directly.'}
}
