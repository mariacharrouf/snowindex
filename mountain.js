const guidance={best_match:['Best Match','Open-Meteo',168]}
const bandNames=['Location','Valley',null,'Upper Mountain']
let throttled=false
let pointModel='best_match',level=1,baseData=[],pending=false,loadGeneration=0,profileGeneration=0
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
 return '<div class="forecastChoices"><label>Elevation<select data-level onchange="switchPoints(+this.value,pointModel)">'+[1,3].map(i=>'<option value="'+i+'" '+(level===i?'selected':'')+'>'+bandNames[i]+'</option>').join('')+'</select></label></div>'
}
function method(){
 const [name,info,max]=guidance[pointModel]
 return bandNames[level]+' · '+name+' · '+info+' · up to '+max+' h. '+(s.period>max?'Selected forecast exceeds model horizon. ':'')+'Incomplete periods show —. Regional colors always use ECMWF IFS.'
}
function mapControls(){
 return forecastChoices()+'<div class="regionBar"><label>Zoom to region<select id="regionZoom" onchange="zoomArea(this.value)">'+options(['All Alps',...new Set(regions)],'All Alps')+'</select></label></div>'
}
function zoomArea(name){
 const points=filtered().filter(p=>name==='All Alps'||p.region===name)
 if(!points.length){$('pointMethod').textContent='No matches here. Adjust ranking filters or clear your search.';return}
 $('pointMethod').textContent=method()
 map.fitBounds(points.map(p=>reference(p)||p),{padding:[36,28],maxZoom:11,animate:false})
}
function selectedPoint(p,k=level){
 return reference(p,k)||(k===1?reference(p,0):null)
}
function switchPoints(k){
 if(![1,3].includes(k))return
 level=k
 document.querySelectorAll('[data-level]').forEach(x=>x.value=k)
 if(page==='conditions')weatherAt(reference(places[s.id],k)?k:1)
 load()
}
async function load(){
 const generation=++loadGeneration,k=level
 pending=true
 const grid=loadGrid()
 const rows=[],points=places.slice(0,108).map(p=>selectedPoint(p,k)).filter(Boolean)
 const result=await Promise.allSettled(points.map(sharedPoint))
 if(generation!==loadGeneration)return
 failed=false
 result.forEach((v,j)=>{if(v.status==='fulfilled')rows[points[j].id]=v.value;else failed=true})
 for(const p of places.slice(108))if(k===1&&data[p.id])rows[p.id]=data[p.id]
 data=rows;pending=false
 loaded=data.some(Boolean)?date(Math.min(...data.filter(Boolean).map(d=>d.received))/1000):'—'
 update(false);comparison()
 await grid
 if(page==='explore'&&generation===loadGeneration)draw(filtered(),false)
}
function pointNote(){
 return data.filter(Boolean).length+' points · '+method()+' Locations without a mapped valley terminal use their catalogue coordinates. Missing upper references are unavailable.'
}
function locationRow(p){
 const point=selectedPoint(p)
 return point?'<a class="meta" href="#conditions/'+p.id+'">'+esc(point.label)+'</a>':'No reference'
}
const credit='Lift references · '+link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')+' · '+link('https://openskimap.org','OpenSkiMap.org')+' · Skimap.org · Who’s On First · © Mapterhorn · '+link('terrain.js','ODbL extract')
