const el=id=>document.getElementById(id),buttons=document.querySelectorAll('nav button'),fmt=(v,d=2)=>v>0&&isFinite(v)?v.toLocaleString('es-AR',{maximumFractionDigits:d}):'—'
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
let K=el('method').value==='rate'?P:H*P/1e6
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
const key=el('method').value, direct=key==='rate'
el('p').value=values[key]
el('p').setAttribute('aria-label',direct?'Kilos por hectárea':'Peso de mil semillas en gramos')
el('weightUnit').textContent=direct?'kg/ha':'g'
el('hint').textContent=direct?'La dosis en kg/ha queda fija aunque cambies la densidad.':'Ingresá el peso de mil semillas de la variedad que vas a sembrar.'
}
el('p').oninput=()=>{values[el('method').value]=el('p').value;calc()}
el('method').onchange=()=>{showWeight();calc()}
el('reset').onclick=()=>{document.querySelector('form').reset();el('delivery').reset();values={rate:'42',pms:'170'};showWeight();select(0,247000)}
function updateDelivery(){
 const byBag=el('unit').value==='bags'
 const input=el('quantity')
 input.inputMode=byBag?'numeric':'decimal'
 const raw=input.value.trim()
 const count=Number(raw.replace(/\./g,'').replace(',','.'))
 const ok=/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,3})?$/.test(raw)&&count>0&&(!byBag||Number.isInteger(count))
 const label=byBag?(count===1?'Big Bag':'Big Bags'):'kg'
 const actual=ok?fmt(count,3)+' '+label:'Sin registrar'
 el('copyQty').disabled=!suggestedBags
 el('copyQty').textContent=suggestedBags?'Usar '+fmt(byBag?suggestedBags:suggestedKg,3)+' '+(byBag?(suggestedBags===1?'Big Bag':'Big Bags'):'kg')+' del despacho':'Usar cantidad a despachar'
 input.setCustomValidity(raw&&!ok?(byBag?'Ingresá una cantidad entera positiva.':'Ingresá kg positivos con coma decimal.'):'')
 el('actual').textContent=input.validationMessage||(!raw?'Cargá el retiro real o usá el despacho calculado.':'Retiro registrado para imprimir en la hoja A4.')
 el('printLot').textContent=el('lot').value.trim()||'Sin registrar'
 el('printContractor').textContent=el('contractor').value.trim()||'Sin registrar'
 el('printQuantity').textContent=actual
}
el('delivery').oninput=updateDelivery
el('unit').onchange=()=>{el('quantity').value='';updateDelivery()}
el('copyQty').onclick=()=>{
 el('quantity').value=fmt(el('unit').value==='bags'?suggestedBags:suggestedKg,3)
 updateDelivery()
}
el('printTicket').onclick=()=>{
 preparePrint()
 if(document.querySelector('form').reportValidity()&&el('delivery').reportValidity())window.print()
}
calc()
function preparePrint(){
 calc()
 const now=new Date()
 el('stamp').innerHTML='Fecha&nbsp; '+now.toLocaleDateString('es-AR',{day:'2-digit',month:'2-digit',year:'numeric'})+'<br>Hora&nbsp; '+now.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
}
window.addEventListener('beforeprint',preparePrint)
