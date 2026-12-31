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
function treatmentChoice(initial){
 const group=get('treatmentChoice').content.firstElementChild.cloneNode(true)
 const buttons=group.querySelectorAll('button')
 function select(value){
  buttons.forEach((button,i)=>button.setAttribute('aria-pressed',value===(i===1)))
 }
 buttons.forEach((button,i)=>button.onclick=()=>select(i===1))
 select(initial)
 return group
}
function isTreated(container){
 return container.querySelector('.treatment button:last-child').getAttribute('aria-pressed')==='true'
}
get('treated').append(treatmentChoice(false))
get('entry').onsubmit=async e=>{
 e.preventDefault()
 if(get('add').disabled)return
 const name=clean(get('name').value),g=grams(get('weight').value)
 if(!name||!g)return show('Ingresá una variedad y kg positivos. Usá coma para decimales.',true)
 const r={name,g,grain:get('grain').value,treated:isTreated(get('entry'))}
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
  if(id!=='moves')continue
  tr.cells[2].className=row[2]==='Conversión'?'conversion':row[2]==='Ingreso'?'income':'out'
  if(row[2]==='Despacho'){
   tr.lastChild.className='out'
   const ticket=filtered[tr.sectionRowIndex].order
   if(ticket){
    const link=make('a',row[3])
    link.href='./index.html?hoja='+ticket.no
    link.target='_blank'
    link.rel='opener'
    link.title='Abrir comprobante'
    tr.cells[3].replaceChildren(link)
   }
  }
 }
}
const localDay=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
function matchesTreatment(r,value){
 return !value||r.treated===(value==='yes')
}
const movement=r=>r.transfer?'Conversión':r.g>0?'Ingreso':'Despacho'
const stateLabel=r=>r.transfer?'Cruda → Inoculada':r.treated?'Inoculada':'Cruda'
const description=r=>r.transfer?r.grain+' · '+r.name+' · Cruda → Inoculada':label(r)
function filter(){
 const from=get('from').value,to=get('to').value,type=get('type').value,variety=get('filter').value,treatment=get('moveTreatment').value
 const invalid=from&&to&&from>to
 filtered=rows.filter(r=>{
  const day=localDay(new Date(r.at))
  const match=row=>matchesTreatment(row,treatment)&&(!variety||key(row)===variety)
  const included=match(r)||(r.transfer&&match({...r,treated:false}))
  const category=r.transfer?'Conversiones':r.g>0?'Ingresos':'Despachos'
  return included&&(!from||day>=from)&&(!to||day<=to)&&(!type||type===category)
 })
 const incoming=filtered.reduce((s,r)=>s+(r.transfer?0:Math.max(0,r.g)),0)
 const converted=filtered.reduce((s,r)=>s+(r.transfer?r.g:0),0)
 const side=treatment||(variety&&items.has(variety)?(items.get(variety).treated?'yes':'no'):'')
 const delta=side==='yes'?converted:side==='no'?-converted:0
 const outgoing=filtered.reduce((s,r)=>s-Math.min(0,r.g),0)
 get('summary').replaceChildren(...[filtered.length+' movimientos','Ingresos '+kg(incoming),'Despachos '+kg(outgoing),...(converted?['Convertidos '+kg(converted)]:[]),'Variación '+kg(incoming-outgoing+delta)].map(s=>make('b',s)))
 get('excel').disabled=!!invalid||!rows.length
 table('moves',filtered.map(r=>[new Date(r.at).toLocaleDateString('es-AR'),new Date(r.at).toLocaleTimeString('es-AR',{hourCycle:'h23'}),movement(r),r.order?Inventory.number(r.order.root)+' / '+Inventory.number(r.order.no):'—',r.grain,r.name,stateLabel(r),r.farm||'—',r.lot||'—',r.contractor||'—',r.operator||'—',r.sender||'—',kg(r.g)]),invalid?'La fecha inicial debe ser anterior o igual a la final.':'Sin movimientos para mostrar.')
 drawSelection()
}
const filters=['from','to','type','filter','moveTreatment']
filters.forEach(id=>get(id).onchange=()=>{selected.clear();filter()})
get('clear').onclick=()=>{selected.clear();filters.forEach(id=>get(id).value='');filter()}
function sortedStock(){
 return [...items.values()].sort((a,b)=>label(a).localeCompare(label(b),'es'))
}
function renderStock(){
  const list=sortedStock().filter(r=>matchesTreatment(r,get('stockTreatment').value))
  get('total').textContent=kg(list.reduce((s,r)=>s+r.g,0))
  table('list',list.map(r=>[r.grain,r.name,stateLabel(r),kg(r.g)]),items.size?'No hay variedades con esa condición.':'Registrá el primer ingreso para empezar.')
  const states=[
   {treated:false,title:'Cruda',style:'raw'},
   {treated:true,title:'Inoculada',style:'treated'}
  ].filter(state=>matchesTreatment(state,get('stockTreatment').value))
  get('legend').replaceChildren(...states.map(state=>{
   const marker=make('span',state.title)
   marker.className=state.style
   return marker
  }))
  const sums=grains.map(grain=>states.map(({treated})=>
   list.reduce((sum,r)=>sum+(r.grain===grain&&r.treated===treated?r.g:0),0)))
  const maximum=Math.max(1,...sums.flat())
  const digits=Math.max(...sums.flat().map(g=>kg(g).length))
  get('chart').style.setProperty('--amount-width',digits+'ch')
  get('chart').replaceChildren(...grains.map((grain,i)=>{
   const group=make('div')
   group.className='grain'
   group.append(make('span',grain))
   states.forEach(({style,title},j)=>{
    const amount=sums[i][j]
    const track=make('i'),fill=make('b'),value=make('strong',kg(amount))
    track.className=style
    track.title=value.title=grain+' · '+title+' · '+kg(amount)
    value.prepend(Object.assign(make('span',title+' '),{className:'stateName'}))
    fill.style.width=(100*amount/maximum)+'%'
    track.append(fill)
    group.append(track,value)
   })
   return group
  }))
}
get('stockTreatment').onchange=renderStock
async function refresh(){
 try{
  const all=await Inventory.all()
  items=balances(all)
  rows=all.filter(r=>!r.transfer||r.treated).sort((a,b)=>b.at.localeCompare(a.at))
  refreshConversion()
  const list=sortedStock()
  const chosen=get('filter').value
  get('filter').replaceChildren(new Option('Todas',''),...list.map(r=>new Option(label(r),key(r))))
  if(items.has(chosen))get('filter').value=chosen
  suggestions()
  renderStock()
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
get('excel').onclick=()=>{
 try{
  const now=new Date()
  const to=get('to').value||localDay(now)
  const selection=['type','moveTreatment','filter'].filter(id=>get(id).value)
   .map(id=>get(id).selectedOptions[0].textContent).join(' / ')
  const data=stockWorkbook(rows,filtered,get('from').value,to,now,selection)
  download('Balance-semillas-'+to+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',data)
 }catch(err){show('No se pudo generar el Excel. '+err.message,true)}
}

const selected=new Set()
let before=[],deleting=false,lastChange=null
function updateSelection(){
 const n=selected.size
 get('all').disabled=!filtered.length
 get('all').checked=n>0&&n===filtered.length
 get('all').indeterminate=n>0&&n<filtered.length
 get('edit').disabled=get('remove').disabled=!n
 get('deselect').hidden=get('count').hidden=!n
 get('count').textContent=n===1?'1 fila':n+' filas'
}
function drawSelection(){
 const visible=new Set(filtered.map(r=>r.id))
 for(const id of selected)if(!visible.has(id))selected.delete(id)
 filtered.forEach((r,i)=>{
  const td=get('moves').rows[i].insertCell(0)
  td.className='pick'
  const input=make('input')
  input.type='checkbox'
  input.checked=selected.has(r.id)
  input.setAttribute('aria-label','Seleccionar '+label(r)+' · '+kg(r.g)+' · '+new Date(r.at).toLocaleString('es-AR'))
  input.onchange=()=>{
   if(input.checked)selected.add(r.id)
   else selected.delete(r.id)
   updateSelection()
  }
  td.append(input)
 })
 updateSelection()
}
function selectAll(enabled){
 selected.clear()
 if(enabled)filtered.forEach(r=>selected.add(r.id))
 get('moves').querySelectorAll('input').forEach(input=>input.checked=enabled)
 updateSelection()
}
get('all').onchange=e=>selectAll(e.target.checked)
get('deselect').onclick=()=>selectAll(false)

function editor(r,index){
 const box=make('div')
 box.className='change'
 const title=movement(r)+' · '+description(r)+' · '+kg(Math.abs(r.g))
 box.append(make('h3',(index+1)+'. '+title))
 if(deleting){
  box.append(make('span',[new Date(r.at).toLocaleString('es-AR',{hourCycle:'h23'}),r.farm,r.lot,r.contractor].filter(Boolean).join(' · ')))
  return box
 }
 const fields=make('div'),destination=make('div')
 fields.className=destination.className='fields'
 destination.style.marginTop='12px'
 box.append(fields,destination)
 function field(key,title,value,options,max,group=fields){
  const caption=make('label',title)
  const control=make(options?'select':'input')
  if(options)for(const opt of options)control.add(new Option(opt,opt))
  control.name=key
  if(max)control.maxLength=max
  if(key==='at'){
   control.type='datetime-local'
   control.step='1'
   caption.className='wide'
  }
  if(key==='weight')control.inputMode='decimal'
  control.value=value??''
  control.required=!['operator','sender'].includes(key)
  caption.append(control)
  group.append(caption)
  return control
 }
 const kind=field('kind','Movimiento',movement(r),r.transfer?['Conversión']:['Ingreso','Despacho'])
 const date=new Date(r.at)
 field('at','Fecha y hora',localDay(date)+'T'+date.toTimeString().slice(0,8))
 field('weight','Kg',String(Math.abs(r.g)/1000).replace('.',','))
 field('grain','Grano',r.grain,grains)
 field('name','Variedad o marca',r.name,null,45).parentElement.className='wide'
 if(r.transfer){
  fields.append(make('span','Cruda → Inoculada'))
  destination.hidden=true
  return box
 }
 fields.append(treatmentChoice(r.treated))
 for(const [key,title,max] of [['farm','Campo',55],['lot','N° de lote',35],['contractor','Contratista',55],['operator','Tolvero',42],['sender','Despachante',42]]){
  const input=field(key,title,r[key],null,max,destination)
  if(['farm','contractor','sender'].includes(key))input.parentElement.className='wide'
 }
 kind.onchange=()=>{
  destination.hidden=kind.value==='Ingreso'
  destination.querySelectorAll('input').forEach(input=>input.disabled=destination.hidden)
 }
 kind.onchange()
 return box
}
function review(remove){
 before=filtered.filter(r=>selected.has(r.id))
 if(!before.length)return
 deleting=remove
 const count=before.length===1?'1 movimiento':before.length+' movimientos'
 get('heading').textContent=(remove?'Borrar ':'Editar ')+count
 get('explanation').textContent=remove?'Revisá la lista antes de confirmar. Al borrar ingresos se restan los kg y al borrar despachos se devuelven al stock. Borrar una conversión devuelve los kg al stock crudo.':'Corregí los datos de cada fila. Ingresá los kg totales con coma decimal. El stock se recalculará al guardar todos los cambios.'
 get('changes').replaceChildren(...before.map(editor))
 get('problem').textContent=''
 get('apply').textContent=remove?'Confirmar borrado':'Guardar cambios'
 get('apply').classList.toggle('danger',remove)
 get('review').showModal()
 get('changes').scrollTop=0
 if(remove)get('cancel').focus()
}
get('edit').onclick=()=>review(false)
get('remove').onclick=()=>review(true)
get('cancel').onclick=()=>get('review').close()
function corrected(old,i){
 const box=get('changes').children[i]
 const val=k=>box.querySelector('[name="'+k+'"]').value.trim()
 const g=grams(val('weight'))
 if(!g)throw Error('Fila '+(i+1)+': ingresá kg positivos con hasta tres decimales.')
 const at=val('at')
 const time=new Date(at)
 const original=new Date(old.at)
 const unchanged=localDay(original)+'T'+original.toTimeString().slice(0,8)
 const r={...old,at:(at.length===16?at+':00':at)===unchanged?old.at:time.toISOString(),
  name:clean(val('name')),grain:val('grain'),treated:old.transfer?true:isTreated(box),g:val('kind')==='Despacho'?-g:g}
 if(r.g>0)delete r.order
 if(old.g!==r.g){delete r.bags;delete r.gramsPerBag}
 for(const k of ['farm','lot','contractor','operator','sender']){
  if(r.g<0)r[k]=val(k)
  else delete r[k]
 }
 return r
}
function status(message,error=false){
 get('result').textContent=message
 get('result').classList.toggle('error',error)
 get('undo').hidden=!lastChange
}
get('correction').onsubmit=async e=>{
 e.preventDefault()
 if(get('apply').disabled)return
 get('apply').disabled=get('cancel').disabled=true
 try{
  const after=deleting?[]:before.map(corrected)
  await Inventory.revise(before,after)
  lastChange={before,after}
  get('review').close()
  selected.clear()
  status((deleting?'Movimientos borrados':'Movimientos guardados')+' · '+before.length)
  await refresh()
 }catch(err){get('problem').textContent=err.message}
 finally{get('apply').disabled=get('cancel').disabled=false}
}
get('review').oncancel=e=>{if(get('apply').disabled)e.preventDefault()}
get('undo').onclick=async()=>{
 if(!lastChange)return
 get('undo').disabled=true
 try{
  await Inventory.revise(lastChange.after,lastChange.before)
  lastChange=null
  selected.clear()
  status('Se deshizo la última corrección.')
  await refresh()
 }catch(err){status(err.message,true)}
 finally{get('undo').disabled=false}
}

const source=get('raw'),amount=get('convertKg'),convert=get('convert')
let busy=false
function conversionStatus(text,error=false){
 get('conversionStatus').textContent=text
 get('conversionStatus').classList.toggle('error',error)
}
function refreshConversion(){
 const current=source.value
 const available=sortedStock().filter(r=>!r.treated&&r.g>0)
 source.replaceChildren(new Option(available.length?'Seleccioná la variedad':'Sin stock crudo',''),
  ...available.map(r=>new Option(r.grain+' · '+r.name,key(r))))
 if(available.some(r=>key(r)===current))source.value=current
 else if(!current&&available.length===1)source.selectedIndex=1
 if(current!==source.value)amount.value=''
 source.disabled=!available.length||busy
 preview()
}
function preview(){
 const raw=items.get(source.value)
 const g=grams(amount.value)
 const invalid=amount.value.trim()&&(!g||g>raw?.g)
 const extra=invalid?0:g
 const treated=raw?items.get(key({...raw,treated:true}))?.g||0:0
 amount.disabled=get('useAll').disabled=!raw||busy
 get('availableRaw').textContent=raw?kg(raw.g):source.disabled?'0 kg':'—'
 get('leftRaw').textContent=raw?kg(raw.g-extra):'—'
 get('newTreated').textContent=raw?kg(treated+extra):'—'
 convert.disabled=busy||!raw||!g||g>raw.g
 amount.setCustomValidity(invalid?(g?'La cantidad supera el stock crudo.':'Ingresá kg positivos con coma decimal.'):'')
 if(invalid)conversionStatus(amount.validationMessage,true)
 else if(get('conversionStatus').classList.contains('error'))conversionStatus('')
}
source.onchange=()=>{amount.value='';conversionStatus('');preview()}
amount.oninput=()=>{conversionStatus('');preview()}
get('useAll').onclick=()=>{
 amount.value=String(items.get(source.value).g/1000).replace('.',',')
 amount.oninput()
}
get('conversion').onsubmit=async e=>{
 e.preventDefault()
 if(convert.disabled||busy)return
 const r=items.get(source.value),g=grams(amount.value)
 if(!r||!g||g>r.g)return
 if(!confirm('¿Convertir '+kg(g)+' de '+r.grain+' · '+r.name+' de cruda a inoculada?'))return
 busy=true
 source.disabled=true
 preview()
 try{
  await Inventory.convert(r,g)
  amount.value=''
  conversionStatus('Conversión registrada · '+r.name+' · '+kg(g))
 }catch(error){conversionStatus(error.message,true)}
 finally{busy=false;await refresh()}
}
if(Account.user){get('stockUser').textContent=Account.user;Inventory.watch(refresh)}
