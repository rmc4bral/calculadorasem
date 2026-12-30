const el=id=>document.getElementById(id),buttons=document.querySelectorAll('#density button'),fmt=(v,d=2)=>v>0&&isFinite(v)?v.toLocaleString('es-AR',{maximumFractionDigits:d}):'—'
let products=new Map()
let method='rate'
let mode=0,exact=null,H,M
function read(id){
let input=el(id),x=input.value.trim()
if(x.includes(',')||(id==='b'||id==='d'&&!mode)&&/^\d{1,3}(\.\d{3})+$/.test(x)){
if(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x))x=x.replaceAll('.','')
x=x.replace(',','.')
}
let v=/^\d*\.?\d+$/.test(x)?Number(x):NaN
input.setCustomValidity(v>0&&isFinite(v)?'':'Ingresá un número positivo')
return input.validity.valid?v:NaN
}
let suggestedBags, suggestedKg
function calc(){
let D=exact??read('d'),S=read('s'),P=read('p'),A=read('a')
H=mode?D*1e6/S:D;M=mode?D:D*S/1e6
let K=method==='rate'?P:H*P/1e6
let capacity=read('b'), total=K*A, ratio=total/capacity
let bags=Math.ceil(ratio-Number.EPSILON*ratio*3)
let valid=Number.isSafeInteger(bags)&&bags>0
el('bags').textContent=valid?fmt(bags,0):'—'
suggestedBags=valid?bags:null
suggestedKg=valid?bags*capacity:null
updateDelivery()
let surplus=bags*capacity-total
let balance=surplus<=Number.EPSILON*total*4?'Sin sobrante':surplus<0.005?'Sobrante menor a 0,01 kg':'Sobrante de '+fmt(surplus)+' kg'
el('dispatch').textContent=valid?fmt(bags*capacity)+' kg a despachar · '+balance:''
for(let [id,v,dec,unit] of [['t',K*A,2,''],['h',H,0,''],['m',M,4,''],['k',K,2,' kg/ha'],['e',100/M,2,' cm'],['n',H*A,0,'']])el(id).textContent=fmt(v,dec)+unit
el('msg').textContent=document.querySelector('form:first-of-type input:invalid')?'Ingresá valores mayores que cero. Usá coma para los decimales.':''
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
document.querySelectorAll('form:first-of-type input').forEach(f=>{f.onfocus=()=>f.select();f.oninput=()=>{if(f.id==='d')exact=null;calc()}})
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
el('reset').onclick=()=>{document.querySelector('form').reset();el('delivery').reset();method='rate';values={rate:'42',pms:'170'};showWeight();select(0,247000)}
function updateDelivery(){
 const byBag=el('unit').value==='bags'
 const input=el('quantity')
 input.inputMode=byBag?'numeric':'decimal'
 const raw=input.value.trim()
 const count=Number(raw.replace(/\./g,'').replace(',','.'))
 const ok=/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,3})?$/.test(raw)&&count>0&&(!byBag||Number.isInteger(count))
 const label=byBag?(count===1?'Big Bag':'Big Bags'):'kg'
 const actual=ok?fmt(count,3)+' '+label:'Sin registrar'
 el('copyQty').disabled=el('quantity').disabled||!suggestedBags
 el('copyQty').textContent=suggestedBags?'Usar '+fmt(byBag?suggestedBags:suggestedKg,3)+' '+(byBag?(suggestedBags===1?'Big Bag':'Big Bags'):'kg')+' del despacho':'Usar cantidad a despachar'
 input.setCustomValidity(raw&&!ok?(byBag?'Ingresá una cantidad entera positiva.':'Ingresá kg positivos con coma decimal.'):'')
 el('actual').textContent=input.disabled?'Para cargar otro retiro, elegí Nuevo despacho.':input.validationMessage||(!raw?'Cargá el retiro real o usá el despacho calculado.':'El stock cambia solo al registrar el despacho.')
 el('printFarm').textContent=el('farm').value.trim()||'Sin registrar'
 for(const id of ['operator','sender']){
  el(id+'Name').textContent=el(id).value.trim()||'Firma y aclaración'
 }
 el('printLot').textContent=el('lot').value.trim()||'Sin registrar'
 el('printContractor').textContent=el('contractor').value.trim()||'Sin registrar'
 const stock=products.get(el('variety').value)
 el('printVariety').textContent=stock?Inventory.label(stock):'Sin seleccionar'
 el('available').textContent=stock?Inventory.kg(stock.g)+' disponibles':''
 const grams=byBag?count*Inventory.grams(el('b').value):Inventory.grams(raw)
 el('printQuantity').textContent=actual+(byBag&&ok&&grams?' · '+Inventory.kg(grams):'')
}
el('delivery').oninput=updateDelivery
el('unit').onchange=()=>{el('quantity').value='';updateDelivery()}
el('copyQty').onclick=()=>{
 el('quantity').value=fmt(el('unit').value==='bags'?suggestedBags:suggestedKg,3)
 updateDelivery()
}
function readyToPrint(){
 preparePrint()
 for(const form of document.forms){
  if(!form.reportValidity())return false
 }
 return true
}
el('printTicket').addEventListener('click',()=>{
 if(!readyToPrint())return
 let started=false
 const onStart=()=>{started=true}
 window.addEventListener('beforeprint',onStart,{once:true})
 try{
  window.print()
  setTimeout(()=>{
   window.removeEventListener('beforeprint',onStart)
   if(!started)el('actual').textContent='Si no se abrió la impresión, usá Descargar PDF.'
  },1200)
 }catch{
  window.removeEventListener('beforeprint',onStart)
  el('actual').textContent='El navegador bloqueó la impresión. Usá Descargar PDF.'
 }
})
calc()
function preparePrint(){
 calc()
 const now=new Date()
 el('stamp').innerHTML='Fecha&nbsp; '+now.toLocaleDateString('es-AR',{day:'2-digit',month:'2-digit',year:'numeric'})+'<br>Hora&nbsp; '+now.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
}
window.addEventListener('beforeprint',preparePrint)

// Independent A4 export for browsers without a working print dialog.
el('pdfTicket').addEventListener('click',()=>{
 if(!readyToPrint())return
 const sheet=document.createElement('canvas')
 sheet.width=2480
 sheet.height=3508
 const ctx=sheet.getContext('2d')
 ctx.scale(sheet.width/595,sheet.height/842)
 ctx.fillStyle='white'
 ctx.fillRect(0,0,595,842)
 ctx.fillStyle='#172921'
 function line(y,left=40,right=555,width=.55){
  ctx.fillRect(left,y,right-left,width)
 }
 function text(value,x,y,size=11,bold=false,align='left',width=510){
  ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif'
  ctx.textAlign=align
  ctx.fillText(value,x,y,width)
 }
 function row(title,value,y,size=12){
  text(title,40,y,11)
  text(value,555,y,size,true,'right',342)
  line(y+10,40,555,.3)
 }
 text('Despacho de semillas',40,60,19,true)
 Array.from(el('stamp').childNodes).filter(node=>node.nodeType===3).forEach((node,i)=>{
  text(node.textContent,555,49+14*i,10,false,'right')
 })
 line(75,40,555,1.5)
 row('Total de semillas para el lote',el('t').textContent+' kg',116,21)
 row('Big Bags a despachar',el('bags').textContent,155,16)
 text(el('dispatch').textContent,555,184,10,false,'right')
 document.querySelectorAll('aside > article').forEach((item,i)=>{
  row(item.firstChild.textContent,item.querySelector('strong').textContent,219+i*39)
 })
 line(421,40,555,1.5)
 text('Registro de retiro',40,454,15,true)
 document.querySelectorAll('.record').forEach((item,i)=>{
  row(item.firstChild.textContent,item.querySelector('strong').textContent,476+i*25,11)
 })
 text('Observaciones',40,603,11,true)
 line(605,128)
 for(const y of [641,677,713])line(y)
 ;['Tolvero','Despachante'].forEach((name,i)=>{
  const x=155+285*i
  line(775,x-115,x+115)
  text(name,x,791,11,true,'center')
  text(el(i===0?'operatorName':'senderName').textContent,x,806,10,false,'center',225)
 })
 sheet.toBlob(image=>{
  if(!image){el('actual').textContent='No se pudo crear el PDF. Usá Imprimir.';return}
  const pdf=makePdf(image,sheet.width,sheet.height)
  const url=URL.createObjectURL(pdf)
  const link=document.createElement('a')
  link.href=url
  link.download='Despacho-semillas.pdf'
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
async function loadStock(){
 try{
  products=Inventory.balances(await Inventory.all())
  const current=variety.value
  const prompt=products.size?'Seleccioná una variedad':'Abrí Stock para dar de alta'
  const list=[...products].sort((a,b)=>Inventory.label(a[1]).localeCompare(Inventory.label(b[1]),'es'))
  variety.replaceChildren(new Option(prompt,''),...list.map(([id,r])=>new Option(Inventory.label(r),id)))
  if(products.has(current))variety.value=current
  updateDelivery()
 }catch(e){feedback('No se pudo abrir el stock local. '+e.message,true)}
}
function lockTicket(locked){
 document.querySelectorAll('#sowing input,#sowing button,#delivery input,#delivery select,#copyQty').forEach(control=>control.disabled=locked)
}
function newDispatch(){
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
  updateDelivery()
  el('farm').focus()
  return
 }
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
 const move={...info,grain:item.grain,name:item.name,treated:item.treated,g:-g}
 if(byBag){move.bags=g/gramsPerBag;move.gramsPerBag=gramsPerBag}
 if(!confirm('¿Descontar '+Inventory.kg(g)+' de '+Inventory.label(item)+'?\n'+info.farm+' · Lote '+info.lot+' · '+info.contractor))return
 recording=true
 register.disabled=true
 try{
  await Inventory.save(move)
  recorded=true
  lockTicket(true)
  register.textContent='Nuevo despacho'
  feedback('Despacho registrado · '+Inventory.kg(g)+' descontados.')
  await loadStock()
 }catch(e){feedback(e.message,true)}
 finally{recording=false;register.disabled=false}
}
Inventory.watch(loadStock)
