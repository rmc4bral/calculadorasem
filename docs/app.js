const el=id=>document.getElementById(id),buttons=document.querySelectorAll('#density button'),fmt=(v,d=2)=>v>0&&isFinite(v)?v.toLocaleString('es-AR',{maximumFractionDigits:d}):'—'
let products=new Map(),groups=new Map(),active=null,ticket=null
let draft=crypto.randomUUID().slice(0,8).toUpperCase()
const num=Inventory.number
const kgText=Inventory.kg
const receiptNumber=n=>String(n).padStart(4,'0')
function target(){
 return active?active.left:Math.round(suggestedKg*1000)
}
function copyAmount(){
 const per=Inventory.grams(el('b').value)
 const bags=el('unit').value==='bags'&&target()%per===0
 const amount=target()/(bags?per:1000)
 return {bags,amount}
}
let method='rate'
let mode=0,exact=null,H,M
function parsed(id,value,mode){
let x=value.trim()
if(x.includes(',')||(id==='b'||id==='d'&&!mode)&&/^\d{1,3}(\.\d{3})+$/.test(x)){
if(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x))x=x.replaceAll('.','')
x=x.replace(',','.')
}
return /^\d*\.?\d+$/.test(x)?Number(x):NaN
}
function read(id){
const input=el(id),v=parsed(id,input.value,mode)
input.setCustomValidity(v>0&&isFinite(v)?'':'Ingresá un número positivo')
return input.validity.valid?v:NaN
}
const maxBagGrams=800000
let suggestedBags, suggestedKg, automatic=true, copied=false
const autoWeight=kg=>kg.toLocaleString('es-AR',{minimumFractionDigits:1,maximumFractionDigits:1})
function bagWeight(total){
 const input=el('b')
 const frozen=!!(active||ticket)
 if(automatic&&!frozen){
  const grams=total*1000
  // Evitar una bolsa extra por errores de coma flotante en múltiplos exactos.
  const required=Math.ceil(grams-Number.EPSILON*grams*4)
  const count=Math.ceil(required/maxBagGrams)
  input.value=Number.isSafeInteger(required)&&required>0?autoWeight(Math.ceil(required/(count*100))/10):''
 }
 el('bagHint').textContent=frozen?'Peso fijado en la orden':automatic?'Reparto automático · hasta 800 kg por bolsa':'Peso manual fijo · pulsá Auto para recalcular'
 el('autoBag').hidden=frozen
 el('autoBag').setAttribute('aria-pressed',automatic)
 const weight=Inventory.grams(input.value)
 input.setCustomValidity(weight?'':'Ingresá kg positivos con hasta tres decimales. Usá coma decimal.')
 return weight?weight/1000:NaN
}
el('autoBag').onclick=()=>{automatic=true;calc()}
function sowingResults(D,S,P,A,mode,method){
 const h=mode?D*1e6/S:D,m=mode?D:D*S/1e6
 const k=method==='rate'?P:h*P/1e6
 return {h,m,k,t:k*A,e:100/m,n:h*A}
}
function formatted({h,m,k,t,e,n}){
 return {h:fmt(h,0),m:fmt(m,4),k:fmt(k)+' kg/ha',t:fmt(t),e:fmt(e)+' cm',n:fmt(n,0)}
}
function calc(){
const results=sowingResults(exact??read('d'),read('s'),read('p'),read('a'),mode,method)
H=results.h
M=results.m
let total=results.t, capacity=bagWeight(total), ratio=total/capacity
let bags=Math.ceil(ratio-Number.EPSILON*ratio*3)
let valid=Number.isSafeInteger(bags)&&bags>0
el('bags').textContent=valid?fmt(bags,0):'—'
suggestedBags=valid?bags:null
suggestedKg=valid?bags*capacity:null
if(copied&&!active&&!ticket){
 const copy=copyAmount()
 el('quantity').value=valid?fmt(copy.amount,3):''
}
updateDelivery()
let surplus=bags*capacity-total
let balance=surplus<=Number.EPSILON*total*4?'Sin sobrante':surplus<0.005?'Sobrante menor a 0,01 kg':'Sobrante de '+fmt(surplus)+' kg'
el('dispatch').textContent=valid?(automatic&&Number.isInteger(capacity*10)?autoWeight(capacity):fmt(capacity,3))+' kg c/u · '+fmt(bags*capacity,3)+' kg a despachar · '+balance:''
for(const [id,value] of Object.entries(formatted(results)))el(id).textContent=value
el('msg').textContent=document.querySelector('#sowing input:invalid')?'Ingresá valores mayores que cero. Usá coma para los decimales.':''
}
function select(i,v){
mode=i;exact=v>0&&isFinite(v)?v:null
buttons.forEach((b,j)=>b.setAttribute('aria-pressed',i===j))
el('u').textContent=i?'sem/m':'sem/ha'
el('d').value=exact?fmt(v,8):''
el('d').setCustomValidity('')
calc()
}
buttons.forEach((b,i)=>b.onclick=()=>{if(i!==mode)select(i,i?M:H)})
document.querySelectorAll('#sowing input').forEach(f=>{f.onfocus=()=>f.select();f.oninput=()=>{if(f.id==='d')exact=null;if(f.id==='b')automatic=false;calc()}})
let values={rate:'42',pms:'170'}
function showWeight(){
weightButtons.forEach(button=>button.setAttribute('aria-pressed',button.dataset.method===method))
const key=method, direct=key==='rate'
el('p').value=values[key]
el('p').setAttribute('aria-label',direct?'Kilos por hectárea':'Peso de mil semillas en gramos')
el('weightUnit').textContent=direct?'kg/ha':'g'
el('hint').textContent=direct?'La dosis en kg/ha queda fija aunque cambies la densidad.':'Ingresá el peso de mil semillas de la variedad que vas a sembrar.'
}
el('p').oninput=()=>{values[method]=el('p').value;calc()}
const weightButtons=document.querySelectorAll('#weightRow button')
weightButtons.forEach(button=>button.onclick=()=>{
 method=button.dataset.method
 showWeight()
 calc()
})
el('reset').onclick=()=>{automatic=true;document.querySelector('form').reset();el('delivery').reset();method='rate';values={rate:'42',pms:'170'};showWeight();select(0,247000)}
function updateDelivery(){
 const byBag=el('unit').value==='bags'
 const input=el('quantity')
 input.inputMode=byBag?'numeric':'decimal'
 const raw=input.value.trim()
 const count=Number(raw.replace(/\./g,'').replace(',','.'))
 const ok=/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,3})?$/.test(raw)&&count>0&&(!byBag||Number.isInteger(count))
 el('copyQty').disabled=el('quantity').disabled||!suggestedBags
 const copy=copyAmount()
 el('copyQty').textContent=suggestedBags?'Usar '+fmt(copy.amount,3)+' '+(copy.bags?(copy.amount===1?'Big Bag':'Big Bags'):'kg')+(active?' pendientes':' del despacho'):'Usar cantidad a despachar'
 input.setCustomValidity(raw&&!ok?(byBag?'Ingresá una cantidad entera positiva.':'Ingresá kg positivos con coma decimal.'):'')
 el('actual').textContent=input.disabled?(ticket&&ticket.order.previous+ticket.g>0?'Para el próximo viaje, usá Continuar retiro.':'Para otra orden, elegí Nuevo despacho.'):input.validationMessage||(!raw?'Cargá el retiro real o usá el despacho calculado.':'El stock cambia solo al registrar el despacho.')
 const stock=products.get(el('variety').value)
 el('available').textContent=stock?Inventory.kg(stock.g)+' disponibles':''
 const grams=byBag?count*Inventory.grams(el('b').value):Inventory.grams(raw)
 const due=ticket?ticket.order.previous+ticket.g:target()-(ok&&Number.isSafeInteger(grams)?grams:0)
 el('ticketNo').textContent=ticket?'N° '+num(ticket.order.root)+' / '+num(ticket.order.no):active?'Orden N° '+num(active.root):''
 if(!input.disabled&&ok&&grams>0)el('actual').textContent=due<0?'Supera lo previsto en '+kgText(-due):'Retiro de '+kgText(grams)+' · Pendiente '+kgText(due)
 if(active&&!ticket&&!raw)el('actual').textContent='Saldo pendiente · '+kgText(active.left)
}
el('delivery').oninput=updateDelivery
el('quantity').oninput=()=>{copied=false}
el('unit').onchange=()=>{copied=false;el('quantity').value='';updateDelivery()}
el('copyQty').onclick=()=>{
 copied=true
 const copy=copyAmount()
 el('unit').value=copy.bags?'bags':'kg'
 el('quantity').value=fmt(copy.amount,3)
 updateDelivery()
}
function readyToPrint(){
 preparePrint()
 for(const form of [el('sowing'),el('delivery')]){
  if(!form.reportValidity())return false
 }
 return true
}
el('printTicket').addEventListener('click',()=>{
 if(readyToPrint())printReceipt()
})
function printReceipt(){
 let started=false
 const onStart=()=>{started=true}
 window.addEventListener('beforeprint',onStart,{once:true})
 try{
  printingPrepared=true
  window.print()
  setTimeout(()=>{
   window.removeEventListener('beforeprint',onStart)
   if(!started)el('actual').textContent='Si no se abrió la impresión, usá Descargar PDF.'
  },1200)
 }catch{
  window.removeEventListener('beforeprint',onStart)
  el('actual').textContent='El navegador bloqueó la impresión. Usá Descargar PDF.'
 }finally{printingPrepared=false}
}
let printingPrepared=false
calc()
// Un único diseño A4 para la impresión, la reimpresión y el PDF.
function preparePrint(saved=null){
 if(!Account.user)return
 if(!saved)calc()
 const receipt=saved||ticket
 const page=el('receipt')
 page.replaceChildren()
 const ink='#192b29',muted='#516160',green='#165d4f'
 const measure=document.createElement('canvas').getContext('2d')
 function add(tag,attrs){
  const node=document.createElementNS(page.namespaceURI,tag)
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v)
  page.append(node)
  return node
 }
 function line(y,x=42,end=553,height=.42,fill='#82928d'){
  add('rect',{x,y,width:end-x,height,fill})
 }
 function text(value,x,y,size=11,width=152,fill=ink,right=false,bold=false){
  const node=add('text',{x,y,fill,'font-size':size,'font-weight':bold?700:400,'text-anchor':right?'end':'start'})
  node.textContent=value
  measure.font=(bold?'bold ':'')+size+'px Arial, sans-serif'
  if(measure.measureText(value).width>width){
   node.setAttribute('textLength',width)
   node.setAttribute('lengthAdjust','spacingAndGlyphs')
  }
  return node
 }
 function label(value,x,y){text(value.toUpperCase(),x,y,9,154,muted)}
 const cols=[42,228,398]
 function fields(y,labels,values){
  labels.forEach((l,i)=>{
   const x=cols[i],value=values[i]||'—'
   label(l,x,y)
   measure.font='11px Arial, sans-serif'
   const width=i===0?172:154
   if(measure.measureText(value).width<=width)text(value,x,y+17,11,width)
   else{
    const middle=Math.ceil(value.length/2)
    const space=value.indexOf(' ',middle-4)
    const cut=space>0&&space<=middle+4?space:middle
    text(value.slice(0,cut),x,y+13,10,width)
    text(value.slice(cut).trim(),x,y+25,10,width)
   }
  })
 }
 const now=receipt?new Date(receipt.at):new Date()
 const root=receipt?.order.root??active?.root
 const info=receipt||products.get(el('variety').value)
 // Una reimpresión lee el plan histórico sin modificar el formulario actual.
 const plan=saved?.order.plan
 const value=id=>saved?String(plan[id]??saved[id]??'').trim():el(id).value.trim()
 const number=id=>parsed(id,value(id),plan.mode)
 const results=saved?formatted(sowingResults(plan.exact??number('d'),number('s'),number('p'),number('a'),plan.mode,plan.method)):null
 const output=id=>results?results[id]:el(id).textContent
 const per=Inventory.grams(value('b'))
 const entered=Inventory.grams(value('quantity'))
 const amount=receipt?-receipt.g:el('unit').value==='bags'?Math.round(entered*per/1000):entered
 const total=receipt?.order.total??active?.total??Math.max(target(),amount||0)
 const previous=receipt?.order.previous??active?.left??total
 const due=previous-(amount||0)
 function bags(g){
  if(!per||!g||g%per)return ''
  return fmt(g/per,0)+(g===per?' Big Bag':' Big Bags')
 }
 const title='ORDEN DE DESPACHO'+(root?' N° '+receiptNumber(root):'')
 text(title,42,62,17,389,ink,false,true)
 text(receipt?'Hoja N° '+receiptNumber(receipt.order.no):'Borrador '+draft+' · Sin registrar',42,82,10,350,muted)
 text(now.toLocaleDateString('es-AR',{day:'2-digit',month:'2-digit',year:'numeric'}),553,53,11,110,ink,true)
 text(now.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),553,70,10,100,muted,true)
 line(97,42,553,.8,green)
 fields(118,['Campo','Lote','Contratista'],['farm','lot','contractor'].map(value))
 fields(165,['Grano','Variedad','Estado'],[info?.grain,info?.name,info?(info.treated?'Inoculada':'Cruda'):''])
 add('rect',{x:42,y:205,width:511,height:72,fill:'#eff5f2'})
 const weights=[total,amount,Math.abs(due)]
 ;['Total de la orden','Retiro actual',due<0?'Excedente':'Pendiente'].forEach((l,i)=>{
  const x=i?cols[i]:54
  label(l,x,226)
  const g=weights[i]
  const node=text(i===1&&!g?'—':kgText(g),x,256,19,143,i===1?green:ink,false,i===1)
  if(i===2)node.id='paperBalance'
  const count=bags(g)
  text(i===0&&per?(count?count+' de ':'Big Bag de ')+kgText(per):count,cols[i],296,10,164)
 })
 line(313)
 text('Datos de siembra',42,337,13)
 text(output('n')+' semillas en el lote',553,337,10,285,muted,true)
 fields(361,['Superficie','Dosis','Distancia entre surcos'],[value('a')+' ha',output('k'),value('s')+' cm'])
 fields(402,['Semillas por hectárea','Semillas por metro','Distancia entre semillas'],[output('h'),output('m'),output('e')])
 text('Semilla necesaria para el lote · '+output('t')+' kg',42,444,10,260,muted)
 if(total>previous)text('Retirado antes · '+kgText(total-previous),553,444,10,240,muted,true)
 line(457)
 text('Observaciones',42,484,13)
 for(let i=0;i<5;i++)line(518+i*31)
 ;['Tolvero','Despachante'].forEach((role,i)=>{
  const x=i?318:42
  text(role,x,685,12)
  text(value(i?'sender':'operator'),x,702,10,235,muted)
  line(765,x,x+235,.45,'#697d77')
  text('Firma y aclaración',x,782,10,235,muted)
 })
}
window.addEventListener('beforeprint',()=>{if(!printingPrepared)preparePrint()})

el('pdfTicket').addEventListener('click',async()=>{
 if(!readyToPrint())return
 const fileId=ticket?'Orden-'+num(ticket.order.root)+'-Hoja-'+num(ticket.order.no):'Borrador-'+draft
 const sheet=document.createElement('canvas')
 sheet.width=2480
 sheet.height=3508
 const ctx=sheet.getContext('2d')
 ctx.fillStyle='white'
 ctx.fillRect(0,0,sheet.width,sheet.height)
 const svg=new XMLSerializer().serializeToString(el('receipt'))
 const src=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
 try{
  const img=new Image()
  img.src=src
  await img.decode()
  ctx.drawImage(img,0,0,sheet.width,sheet.height)
 }catch{
  el('actual').textContent='No se pudo crear el PDF. Usá Imprimir.'
  return
 }finally{URL.revokeObjectURL(src)}
 sheet.toBlob(image=>{
  if(!image){el('actual').textContent='No se pudo crear el PDF. Usá Imprimir.';return}
  const pdf=makePdf(image,sheet.width,sheet.height)
  const url=URL.createObjectURL(pdf)
  const link=document.createElement('a')
  link.href=url
  link.download=fileId+'.pdf'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
 },'image/jpeg',.97)
})

// Embed the full-resolution JPEG in one PDF page. Offsets are byte counts.
function makePdf(jpeg,width,height){
 const parts=['%PDF-1.4\n'],offsets=[]
 let length=parts[0].length
 function add(...chunks){
  offsets.push(length)
  for(const part of [offsets.length+' 0 obj\n',...chunks,'\nendobj\n']){
   parts.push(part)
   length+=typeof part==='string'?part.length:part.size
  }
 }
 add('<< /Type /Catalog /Pages 2 0 R >>')
 add('<< /Type /Pages /Count 1 /Kids [3 0 R] >>')
 add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /XObject << /Image 4 0 R >> >> /Contents 5 0 R >>')
 add('<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.size+' >>\nstream\n',jpeg,'\nendstream')
 const draw='q 595.276 0 0 841.89 0 0 cm /Image Do Q\n'
 add('<< /Length '+draw.length+' >>\nstream\n'+draw+'endstream')
 parts.push('xref\n0 6\n0000000000 65535 f \n')
 for(const offset of offsets)parts.push(String(offset).padStart(10,'0')+' 00000 n \n')
 parts.push('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+length+'\n%%EOF\n')
 return new Blob(parts,{type:'application/pdf'})
}

const variety=el('variety'),register=el('register')
let recording=false,recorded=false
function feedback(message,error=false){
 el('feedback').textContent=message
 el('feedback').classList.toggle('warning',error)
}
let requested=new URLSearchParams(location.search).get('hoja')
function previousBalance(group,r){
 return group.total+group.moves.filter(m=>m.order.no<r.order.no).reduce((s,m)=>s+m.g,0)
}
function reprintSheet(move){
 const group=groups.get(move.order.root)
 const current=group?.moves.find(m=>m.id===move.id)
 if(!current)return feedback('La hoja ya no está disponible.',true)
 const previous=previousBalance(group,current)
 preparePrint({...current,order:{...current.order,previous}})
 printReceipt()
}
function chooseSheet(group){
 if(group.moves.length===1)return reprintSheet(group.moves[0])
 el('sheetTitle').textContent='Reimprimir orden N° '+num(group.root)
 el('choices').replaceChildren(...group.moves.slice().reverse().map(move=>{
  const choice=document.createElement('button')
  choice.type='button'
  const date=new Date(move.at).toLocaleDateString('es-AR')
  choice.textContent='Hoja '+num(move.order.no)+' · '+date+' · '+kgText(-move.g)
  choice.onclick=()=>{el('sheets').close();reprintSheet(move)}
  return choice
 }))
 el('sheets').showModal()
}
const dayOf=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
let orderPage=1,followToday=true
function renderOrders(){
 if(followToday)el('pendingDay').value=dayOf(new Date())
 const day=el('pendingDay').value
 const status=el('orderFilter').value
 const list=[...groups.values()].filter(o=>o.moves.some(r=>dayOf(new Date(r.at))===day))
  .filter(o=>status==='all'||(status==='done'?o.left===0:o.left>0))
  .sort((a,b)=>Number(a.left===0)-Number(b.left===0)||b.root-a.root)
 const size=Number(el('limit').value),pages=Math.max(1,Math.ceil(list.length/size))
 orderPage=Math.min(pages,Math.max(1,orderPage))
 el('pending').hidden=false
 el('pageInfo').textContent=list.length+(list.length===1?' orden':' órdenes')+' · Página '+orderPage+' de '+pages
 el('prev').disabled=orderPage===1
 el('next').disabled=orderPage===pages
 el('pendingSum').textContent=kgText(list.reduce((sum,o)=>sum+o.left,0))+' por retirar'
 const body=el('pendingRows')
 body.replaceChildren()
 if(!list.length){
  const empty=body.insertRow().insertCell()
  empty.colSpan=11
  empty.textContent='No hay órdenes para esta fecha y filtro.'
 }
 for(const group of list.slice((orderPage-1)*size,orderPage*size)){
  const r=group.moves.at(-1)
  const tr=body.insertRow()
  const cells=[num(group.root),r.farm,r.lot,r.contractor,r.grain,r.name,r.treated?'Inoculada':'Cruda',kgText(group.total),kgText(group.total-group.left),kgText(group.left)]
  cells.forEach((value,i)=>{
   const cell=tr.insertCell()
   cell.dataset.label=el('pending').querySelectorAll('th')[i].textContent
   cell.textContent=value
  })
  const state=document.createElement('span')
  state.className='orderState '+(group.left?'waiting':'complete')
  state.title=group.left?'Orden pendiente':'Orden completa'
  state.setAttribute('role','img')
  state.setAttribute('aria-label',state.title)
  state.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="'+(group.left?'M12 7v5l3 2':'M8 12l3 3 5-6')+'"/></svg>'
  const number=document.createElement('span')
  number.className='orderNumber'
  number.append(state,tr.cells[0].textContent)
  tr.cells[0].replaceChildren(number)
  const button=document.createElement('button')
  button.type='button'
  button.textContent='Continuar retiro'
  button.onclick=()=>openOrder(group)
  const print=document.createElement('button')
  print.type='button'
  print.className='reprint'
  print.title='Reimprimir orden N° '+num(group.root)
  print.setAttribute('aria-label',print.title)
  print.append(el('printTicket').querySelector('svg').cloneNode(true))
  print.onclick=()=>chooseSheet(group)
  const tools=document.createElement('div')
  tools.className='orderTools'
  tools.append(print)
  if(group.left)tools.append(button)
  tr.insertCell().append(tools)
 }
}
function snapshot(){
 return {automatic,method,mode,d:el('d').value,exact,s:el('s').value,p:el('p').value,a:el('a').value,b:el('b').value}
}
function openOrder(group,receipt=null){
 if(recording)return
 el('delivery').reset()
 const r=receipt||group.moves.at(-1)
 const plan=r.order.plan
 active=group
 ticket=receipt
 if(ticket){
  const previous=previousBalance(group,r)
  ticket={...r,order:{...r.order,previous}}
 }
 recorded=!!ticket
 automatic=plan.automatic===true
 method=plan.method
 values[method]=plan.p
 showWeight()
 for(const id of ['s','a','b'])el(id).value=plan[id]
 select(plan.mode,null)
 el('d').value=plan.d
 exact=plan.exact
 for(const id of ['farm','lot','contractor','operator','sender'])el(id).value=r[id]||''
 variety.value=Inventory.key(r)
 lockTicket(true)
 if(receipt){
  el('unit').value=r.bags?'bags':'kg'
  el('quantity').value=fmt(r.bags||-r.g/1000,3)
  register.textContent='Nuevo despacho'
  feedback('Retiro registrado · '+kgText(-r.g))
 }else{
  for(const id of ['contractor','operator','sender','unit','quantity','copyQty'])el(id).disabled=false
  el('unit').value=group.left%Inventory.grams(plan.b)===0?'bags':'kg'
  register.textContent='Registrar retiro'
  feedback('Pendiente · '+kgText(group.left))
 }
 calc()
 if(!receipt)el('quantity').focus({preventScroll:true})
 window.scrollTo(0,0)
}
async function loadStock(){
 try{
  const rows=await Inventory.all()
  products=Inventory.balances(rows)
  groups=Inventory.orders(rows)
  renderOrders()
  const current=variety.value
  const prompt=products.size?'Seleccioná una variedad':'Abrí Stock para dar de alta'
  const list=[...products].sort((a,b)=>Inventory.label(a[1]).localeCompare(Inventory.label(b[1]),'es'))
  variety.replaceChildren(new Option(prompt,''),...list.map(([id,r])=>new Option(Inventory.label(r),id)))
  if(products.has(current))variety.value=current
  if(requested){
   const r=rows.find(m=>m.order?.no===Number(requested))
   requested=null
   const autoPrint=new URLSearchParams(location.search).get('imprimir')==='1'
   if(r){
    openOrder(groups.get(r.order.root),r)
    if(autoPrint){
     history.replaceState(null,'',location.pathname+'?hoja='+r.order.no)
     el('printTicket').click()
    }
   }
   else feedback('No se encontró la hoja en esta cuenta.',true)
  }else if(active||ticket){
   const group=groups.get((active||ticket.order).root)
   if(ticket){
    const r=group?.moves.find(m=>m.id===ticket.id)
    if(r){
     const previous=previousBalance(group,r)
     if(JSON.stringify(ticket)!==JSON.stringify(r)||previous!==ticket.order.previous)openOrder(group,{...r,order:{...r.order,previous}})
    }else{el('delivery').reset();calc()}
   }else if(!group?.left||group.left!==active.left||JSON.stringify(active.moves)!==JSON.stringify(group.moves)){
    el('delivery').reset()
    calc()
    feedback('La orden cambió. Revisá las órdenes pendientes.',true)
   }
  }
  updateDelivery()
 }catch(e){feedback('No se pudo consultar el stock. '+e.message,true)}
}
function lockTicket(locked){
 document.querySelectorAll('#sowing input,#sowing button,#delivery input,#delivery select,#copyQty').forEach(control=>control.disabled=locked)
}
function newDispatch(){
 copied=false
 active=null
 ticket=null
 draft=crypto.randomUUID().slice(0,8).toUpperCase()
 if(location.search.includes('hoja='))history.replaceState(null,'',location.pathname)
 lockTicket(false)
 recorded=false
 register.textContent='Registrar despacho'
 feedback('')
}
el('delivery').addEventListener('reset',newDispatch)
el('delivery').addEventListener('input',()=>{if(!recorded)feedback('')})
register.onclick=async()=>{
 if(recording)return
 if(recorded){
  el('delivery').reset()
  calc()
  el('farm').focus()
  return
 }
 calc()
 if(!suggestedBags||!el('sowing').reportValidity()){feedback('Revisá los datos de siembra.',true);return}
 const item=products.get(variety.value)
 const info={}
 for(const id of ['farm','lot','contractor','operator','sender']){
  info[id]=el(id).value.trim()
  if(!info[id]&&['farm','lot','contractor'].includes(id)){
   feedback('Completá campo, lote y contratista para descontar stock.',true)
   el(id).focus()
   return
  }
 }
 if(!item){feedback('Seleccioná una variedad del stock.',true);variety.focus();return}
 updateDelivery()
 const q=el('quantity')
 if(!q.value.trim()||!q.checkValidity()){feedback('Revisá la cantidad retirada.',true);q.focus();return}
 const byBag=el('unit').value==='bags'
 const gramsPerBag=Inventory.grams(el('b').value)
 const g=byBag?Inventory.grams(q.value)/1000*gramsPerBag:Inventory.grams(q.value)
 if(!Number.isSafeInteger(g)||g<=0){feedback('Revisá los kg por Big Bag. Usá coma para los decimales.',true);return}
 if(g>item.g){feedback('Stock insuficiente. Disponible: '+Inventory.kg(item.g),true);return}
 if(active&&g>active.left){feedback('El retiro supera el saldo pendiente de '+kgText(active.left)+'.',true);return}
 const total=active?active.total:Math.max(target(),g)
 const previous=active?active.left:total
 const order={total,previous,root:active?.root||null,plan:snapshot()}
 const move={order,...info,grain:item.grain,name:item.name,treated:item.treated,g:-g}
 if(byBag){move.bags=g/gramsPerBag;move.gramsPerBag=gramsPerBag}
 recording=true
 register.disabled=true
 try{
  ticket=await Inventory.issue(move)
  copied=false
  calc()
  recorded=true
  lockTicket(true)
  register.textContent='Nuevo despacho'
  feedback('Hoja '+num(ticket.order.no)+' · '+kgText(g)+' retirados · '+kgText(previous-g)+' pendientes')
  await loadStock()
 }catch(e){feedback(e.message,true)}
 finally{recording=false;register.disabled=false}
}
window.addEventListener('seed-login',()=>{
 sessionStorage.setItem('calculadorasem.plan',JSON.stringify({...snapshot(),values}))
})
Account.ready.then(()=>{
if(Account.user){
 const rawPlan=sessionStorage.getItem('calculadorasem.plan')
 sessionStorage.removeItem('calculadorasem.plan')
 if(rawPlan&&!requested){
  const plan=JSON.parse(rawPlan)
  method=plan.method
  values=plan.values
  automatic=plan.automatic
  showWeight()
  for(const id of ['s','a','b','d'])el(id).value=plan[id]
  select(plan.mode,plan.exact)
  el('d').value=plan.d
  calc()
 }
 el('prev').onclick=()=>{orderPage--;renderOrders()}
 el('next').onclick=()=>{orderPage++;renderOrders()}
 el('orderFilter').onchange=el('limit').onchange=()=>{orderPage=1;renderOrders()}
 el('pendingDay').onchange=()=>{orderPage=1;followToday=!el('pendingDay').value;renderOrders()}
 el('today').onclick=()=>{orderPage=1;followToday=true;renderOrders()}
 setInterval(()=>{if(followToday&&el('pendingDay').value!==dayOf(new Date()))el('today').click()},30000)
 Inventory.watch(loadStock)
}

if(Account.user){
 el('profileButton').title='Perfil · '+Account.user
 const fields={farm:'Campos o estancias',lot:'Lotes',contractor:'Contratistas',operator:'Tolveros',sender:'Despachantes'}
 const profile=el('profileDialog')
 const editors={},menus={}
 for(const [id,title] of Object.entries(fields)){
  const label=document.createElement('label'),input=document.createElement('textarea')
  label.textContent=title
  input.rows=3
  input.maxLength=10000
  input.id='preset-'+id
  input.placeholder=id==='lot'?'Baguales | 4':'Una opción por línea'
  editors[id]=input
  label.append(input)
  el('presets').append(label)
  menus[id]=suggestionMenu(el(id))
 }
 let saved={}
 function suggest(){
  for(const id of Object.keys(fields)){
   const names=(saved[id]||[]).flatMap(name=>{
    if(id!=='lot'||!name.includes('|'))return [name]
    const [farm,lot]=name.split('|').map(v=>v.trim())
    return farm.toLowerCase()===el('farm').value.trim().toLowerCase()?[lot]:[]
   })
   menus[id](names)
  }
 }
 async function refreshProfile(){
  saved=await Account.access(false,data=>data.profile)
  suggest()
 }
 el('farm').addEventListener('input',suggest)
 el('delivery').addEventListener('reset',()=>queueMicrotask(suggest))
 el('profileTitle').textContent='Perfil · '+Account.user
 el('profileButton').onclick=async()=>{
  el('profileError').textContent=''
  await refreshProfile()
  for(const id of Object.keys(fields))editors[id].value=(saved[id]||[]).join('\n')
  profile.showModal()
 }
 el('closeProfile').onclick=()=>profile.close()
 el('profileForm').onsubmit=async e=>{
  e.preventDefault()
  try{
   const next={}
   for(const id of Object.keys(fields)){
    next[id]=[...new Set(editors[id].value.split('\n').map(s=>s.trim()).filter(Boolean))]
    for(const line of next[id]){
     const parts=id==='lot'?line.split('|').map(s=>s.trim()):[line]
     if(parts.length>2||parts.some(s=>!s)||parts.at(-1).length>el(id).maxLength)throw Error('Revisá la longitud o el formato en '+fields[id]+'.')
     if(parts.length===2&&!next.farm.includes(parts[0]))next.farm.push(parts[0])
    }
   }
   await Account.access(true,data=>{
    if(JSON.stringify(data.profile)!==JSON.stringify(saved))throw Error('El perfil cambió en otro equipo. Cerrá y volvé a abrir el perfil.')
    data.profile=next
   })
   saved=next
   suggest()
   profile.close()
  }catch(err){el('profileError').textContent=err.message}
 }
 refreshProfile().catch(err=>feedback(err.message,true))
}

})
