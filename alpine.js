// A signed hour count selects the same time interval across every surface.
const windowsH=[12,24,48,72,168,-24,-48,-72]
const sorts=['Forecast snow','Depth','Lowest gust']
const sortNames=['Highest snowfall','Deepest snowpack','Lowest wind gusts']
function cleanSelections(ids){
 return [...new Set((Array.isArray(ids)?ids:[]).filter(i=>Number.isInteger(i)&&places[i]))].slice(0,4)
}
s.compare=cleanSelections(s.compare)
if(!windowsH.includes(+s.period))s.period=24
if(!sorts.includes(s.sort))s.sort='Forecast snow'
save()
const labelH=n=>Math.abs(n)===168?'7 days':Math.abs(n)+' h'
const periodName=(n=+s.period)=>(n<0?'Past ':'Next ')+labelH(n)
const amount=(d,n=+s.period)=>d?.snow(Math.abs(n),n>0)??null
const otherWindow=()=>+s.period===168?-72:-s.period
function periodOptions(){
 return windowsH.map(n=>'<option value="'+n+'" '+(+s.period===n?'selected':'')+'>'+periodName(n)+'</option>').join('')
}
function changeWindow(n){
 if(!windowsH.includes(+n))return
 s.period=+n;save();limitRows=12;update(false)
}
function periodControls(){
 return '<div class="times">'+[false,true].map(past=>'<div><b>'+(past?'Past':'Forecast')+'</b>'+windowsH.filter(n=>(n<0)===past).map(n=>'<button data-hour="'+n+'" onclick="changeWindow('+n+')">'+labelH(n)+'</button>').join('')+'</div>').join('')+'</div>'
}
function ranking(p){
 const d=data[p.id]
 return s.sort==='Depth'?d?.depth:s.sort==='Lowest gust'?d?.gust:amount(d)
}
function order(a,b){
 const x=ranking(a),y=ranking(b),has=Number.isFinite
 const asc=s.sort==='Lowest gust'
 return (has(x)&&has(y)?(asc?x-y:y-x):Number(has(y))-Number(has(x)))||a.name.localeCompare(b.name,'en')
}
function radarControls(){
 return '<div class="controls">'+
 '<label>Sort by<select id="order" onchange="pref(\'sort\',this.value)">'+sorts.map((v,i)=>'<option value="'+v+'" '+(v===s.sort?'selected':'')+'>'+sortNames[i]+'</option>').join('')+'</select></label>'+
 select('country','Country',['All countries',...['IT','CH','FR','AT'].map(c=>services[c][0])])+select('region','Region',['All regions',...[...new Set(regions)].sort()])+'</div>'
}
const steps=[0,Number.MIN_VALUE,1,5,10,20,40,80]
const colors=['#dedfd9','#afe4fb','#65c1ed','#2684ca','#294fa9','#6743ac','#ac338b','#bd2850']
function bin(v){return Number.isFinite(v)&&v>=0?Math.max(0,steps.findLastIndex(t=>v>=t)):-1}
function cm(v){return !Number.isFinite(v)?'—':v>0&&v<.1?'＜0.1':String(fmt(v,1))}
function legend(){
 return '<div class="scale" aria-label="Snowfall in centimeters">'+['0','<1','1','5','10','20','40','80+'].map((l,i)=>'<span style="border-color:'+colors[i]+'">'+l+'</span>').join('')+'<b>cm</b></div>'
}
// Native ECMWF IFS 0.25 degree model points. No resort values enter this layer.
const nodes=[]
for(let y=177;y<=189;y++){
 const [west,east]=y<=179?[24,31]:y<=181?[24,36]:y<=183?[24,45]:y<=187?[24,49]:[27,49]
 for(let x=west;x<=east;x++)nodes.push({lat:y/4,lon:x/4})
}
let regional=[],gridBusy=false,gridTime=0,gridFetched=0,gridAttempt=0
function cellValues(row,point,at){
 if(row.latitude!==point.lat||row.longitude!==point.lon||!Number.isFinite(row.elevation))return null
 const h=row.hourly,i=h.time.indexOf(at)
 if(i<72||h.time.length-i<169||h.time.some((v,j)=>v!==at+(j-i)*3600))return null
 const values={}
 for(const n of windowsH){
  values[n]=sums(h.snowfall.slice(i+1+Math.min(n,0),i+1+Math.max(n,0)),Math.abs(n))
 }
 return {...point,z:row.elevation,values}
}
async function loadGrid(){
 const at=Math.floor(Date.now()/3600000)*3600
 if(!at||gridBusy||gridTime===at&&regional.length===nodes.length)return
 gridBusy=true;gridTime=at;regional=[]
 try{
  const rows=await snapshot(4)
  gridFetched=Math.min(...Object.values(rows).map(r=>r.received))/1000
  regional=nodes.map((point,j)=>rows[j]&&cellValues(rows[j],point,at)).filter(Boolean)
 }catch{regional=[]}
 finally{gridBusy=false}
}
let cellsLayer,cellKey
function snowSurface(){
 const isSnow=layer==='Snowfall',end=gridTime+Math.max(0,+s.period)*3600
 $('snowTools').hidden=!isSnow
 $('gridInfo').hidden=$('scaleBox').hidden=!isSnow
 if(!isSnow){cellsLayer?.remove();cellKey=null;return}
 const key=[gridBusy,gridTime,gridFetched,s.period,regional.length].join('/')
 if(cellKey===key&&cellsLayer&&map.hasLayer(cellsLayer))return
 cellKey=key;cellsLayer?.remove();cellsLayer=L.layerGroup().addTo(map)
 const shown=regional.filter(c=>Number.isFinite(c.values[s.period]))
 const from=gridTime+Math.min(0,+s.period)*3600
 $('gridInfo').innerHTML=shown.length?
  '<b>ECMWF IFS · 0.25°</b> via '+source+' · '+shown.length+'/'+nodes.length+' cells · '+date(from)+' – '+date(end)+' Alpine time · retrieved '+date(gridFetched)+'. Native grid · blank cells have no value. Filters affect markers only.':
  (gridBusy?'Loading ECMWF cells…':'Regional grid unavailable. Only destination estimates are shown.')
 for(const c of shown){
  const v=c.values[s.period]
  L.rectangle([[c.lat-.125,c.lon-.125],[c.lat+.125,c.lon+.125]],{interactive:false,stroke:false,fillColor:colors[bin(v)],fillOpacity:v===0?.34:.76}).addTo(cellsLayer)
 }
}
function snowMarker(items){
 const sorted=[...items].sort((a,b)=>(amount(data[b.id])??-1)-(amount(data[a.id])??-1))
 const p=sorted[0],value=amount(data[p.id]),i=bin(value)
 const bg=colors[i]||'#fafafa',fg=i>=3?'white':'#152532'
 const title=p.name+' · '+cm(value)+' cm'+(items.length>1?' · maximum of '+items.length+' destinations':'')
 const marker=L.marker([p.lat,p.lon],{title,alt:title,placeId:p.id,icon:L.divIcon({className:'snowPin'+(s.compare.includes(p.id)?' active':''),iconSize:[46,28],html:'<span style="background:'+bg+';color:'+fg+'">'+cm(value)+(items.length>1?'<sup>+</sup>':'')+'</span>'})})
 marker.bindPopup(()=>'<b>'+go(p)+'</b><br>'+periodName()+' · '+cm(value)+' cm · '+z(data[p.id]?.z)+'<br>'+locationRow(p)+'<br>'+guidance[pointModel][0]+' · '+(data[p.id]?.t?date(data[p.id].t):'—')+'<br>'+action(p)+(items.length>1?'<br><button class="zoomGroup">Zoom to '+items.length+' locations</button><details><summary>Choose destination</summary>'+sorted.slice(1).map(x=>'<div class="nearPin">'+go(x)+' · '+cm(amount(data[x.id]))+' cm · '+z(data[x.id]?.z)+'<br>'+action(x)+'</div>').join('')+'</details>':''))
 marker.on('popupopen',e=>{const b=e.popup.getElement().querySelector('.zoomGroup');if(b)b.onclick=()=>{map.closePopup();map.fitBounds(items.map(p=>[p.lat,p.lon]),{padding:[50,40],maxZoom:14})}})
 marker.addTo(markers)
}

// Named terrain references. Distinct coordinates and elevations may share a model cell.
const chamonixLevels=[
 ['Valley · Chamonix',45.924,6.869,1035,'https://en.chamonix.com/chamonix-mont-blanc-valley/geography-and-climate'],
 ['Mid · Plan de l’Aiguille',45.90128,6.88541,2310,'https://mapcarta.com/N3626512712'],
 ['Summit · Aiguille du Midi',45.87867,6.88737,3842,'https://www.peakbagger.com/peak.aspx?pid=9933']
]
