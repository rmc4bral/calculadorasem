const get=id=>document.getElementById(id)
const {grains,key,label,kg,grams,clean,balances}=Inventory
let rows=[],filtered=[],items=new Map()
const show=(message,error=false)=>{
 get('notice').textContent=message
 get('notice').classList.toggle('error',error)
}
const make=(tag,txt='')=>{const node=document.createElement(tag);node.textContent=txt;return node}
for(const grain of grains)get('grain').add(new Option(grain,grain))
function suggestions(){
 const names=new Set([...items.values()].filter(r=>r.grain===get('grain').value).map(r=>r.name))
 get('names').replaceChildren(...Array.from(names,n=>new Option(n,n)))
}
get('grain').onchange=suggestions
get('treated').onchange=()=>get('yes').textContent=get('treated').checked?'Sí':'No'
get('entry').onsubmit=async e=>{
 e.preventDefault()
 if(get('add').disabled)return
 const name=clean(get('name').value),g=grams(get('weight').value)
 if(!name||!g)return show('Ingresá una variedad y kg positivos. Usá coma para decimales.',true)
 const r={name,g,grain:get('grain').value,treated:get('treated').checked}
 get('add').disabled=true
 try{
  await Inventory.save(r)
  get('weight').value=''
  show('Ingreso registrado · '+label(r)+' · '+kg(g))
  await refresh()
 }catch(e){show(e.message,true)}
 finally{get('add').disabled=false}
}
function table(id,records,empty){
 const body=get(id)
 body.replaceChildren()
 if(!records.length){
  const td=make('td',empty)
  td.colSpan=body.closest('table').rows[0].cells.length
  body.insertRow().append(td)
 }
 for(const row of records){
  const tr=body.insertRow()
  row.forEach(value=>tr.insertCell().textContent=value)
  if(row[1]==='Despacho')tr.lastChild.className='out'
 }
}
const localDay=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
function filter(){
 const from=get('from').value,to=get('to').value,type=get('type').value,variety=get('filter').value
 const invalid=from&&to&&from>to
 filtered=rows.filter(r=>{
  const day=localDay(new Date(r.at))
  return (!from||day>=from)&&(!to||day<=to)&&(!type||(type==='Ingresos')===(r.g>0))&&(!variety||key(r)===variety)
 })
 const incoming=filtered.reduce((s,r)=>s+Math.max(0,r.g),0)
 const outgoing=filtered.reduce((s,r)=>s-Math.min(0,r.g),0)
 get('summary').replaceChildren(...[filtered.length+' movimientos','Ingresos '+kg(incoming),'Despachos '+kg(outgoing),'Variación '+kg(incoming-outgoing)].map(s=>make('b',s)))
 get('csv').disabled=!filtered.length
 table('moves',filtered.map(r=>[new Date(r.at).toLocaleString('es-AR',{hourCycle:'h23'}),r.g>0?'Ingreso':'Despacho',label(r),r.farm||'—',r.lot||'—',r.contractor||'—',r.operator||'—',r.sender||'—',kg(r.g)]),invalid?'La fecha inicial debe ser anterior o igual a la final.':'Sin movimientos para mostrar.')
}
const filters=['from','to','type','filter']
filters.forEach(id=>get(id).onchange=filter)
get('clear').onclick=()=>{filters.forEach(id=>get(id).value='');filter()}
async function refresh(){
 try{
  rows=(await Inventory.all()).sort((a,b)=>b.at.localeCompare(a.at))
  items=balances(rows)
  const list=[...items.values()].sort((a,b)=>label(a).localeCompare(label(b),'es'))
  get('total').textContent=kg(list.reduce((s,r)=>s+r.g,0))
  const chosen=get('filter').value
  get('filter').replaceChildren(new Option('Todas',''),...list.map(r=>new Option(label(r),key(r))))
  if(items.has(chosen))get('filter').value=chosen
  suggestions()
  table('list',list.map(r=>[r.grain,r.name,r.treated?'Sí':'No',kg(r.g)]),'Registrá el primer ingreso para empezar.')
  const sums=grains.map(grain=>list.reduce((s,r)=>s+(r.grain===grain?r.g:0),0))
  get('chart').replaceChildren(...grains.map((grain,i)=>{
   const bar=make('div'),track=make('i'),fill=make('b')
   bar.className='bar'
   fill.style.width=(100*sums[i]/Math.max(1,...sums))+'%'
   track.append(fill)
   bar.append(make('span',grain),track,make('strong',kg(sums[i])))
   return bar
  }))
  filter()
 }catch(e){show('No se pudo leer la base local. '+e.message,true)}
}
function download(name,type,content){
 const a=make('a')
 a.href=URL.createObjectURL(new Blob([content],{type}))
 a.download=name
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
get('backup').onclick=async()=>{
 try{download('Semillas-'+localDay(new Date())+'.json','application/json',JSON.stringify({version:1,moves:await Inventory.all()}))}
 catch(e){show(e.message,true)}
}
get('restore').onclick=()=>get('file').click()
get('file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 try{
  const data=JSON.parse(await file.text())
  if(data.version!==1||!Array.isArray(data.moves))throw Error('Formato desconocido.')
  if(!confirm('¿Incorporar los movimientos del respaldo? Se conservarán los registros actuales y se omitirán duplicados por ID.'))return
  const count=await Inventory.merge(data.moves)
  show('Movimientos incorporados · '+count)
  await refresh()
 }catch(err){show('No se importó el respaldo. '+err.message,true)}
 finally{e.target.value=''}
}
get('csv').onclick=()=>{
 const escape=x=>'"'+String(x??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"'
 const data=filtered.map(r=>[new Date(r.at).toLocaleString('es-AR',{hourCycle:'h23'}),r.g>0?'Ingreso':'Despacho',r.grain,r.name,r.treated?'Sí':'No',r.farm,r.lot,r.contractor,r.operator,r.sender,String(Math.abs(r.g)/1000).replace('.',',')])
 download('Movimientos.csv','text/csv;charset=utf-8','\uFEFFFecha;Movimiento;Grano;Variedad;Inoculada;Campo;Lote;Contratista;Tolvero;Despachante;Kg\r\n'+data.map(row=>row.map(escape).join(';')).join('\r\n'))
}
Inventory.watch(refresh)
