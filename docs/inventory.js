// Stock en gramos enteros. El historial es la fuente de los saldos.
const Inventory=(()=>{
 const grains=['Maíz','Soja','Sorgo','Trigo','Centeno','Girasol']
 const clean=s=>s.trim().replace(/\s+/g,' ')
 const key=r=>JSON.stringify([r.grain,clean(r.name).normalize().toLowerCase(),r.treated])
 const label=r=>[r.grain,r.name,r.treated?'Inoculada':'Cruda'].join(' · ')
 const kg=g=>(g/1000).toLocaleString('es-AR',{maximumFractionDigits:3})+' kg'
 function grams(value){
  const x=value.trim()
  if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,3})?$/.test(x))return 0
  const n=Math.round(Number(x.replaceAll('.','').replace(',','.'))*1000)
  return Number.isSafeInteger(n)?n:0
 }
 const db=new Promise((resolve,reject)=>{
  const req=indexedDB.open('calculadorasem.stock',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('moves',{keyPath:'id'})
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('calculadorasem.stock'):null
 const watch=fn=>{
  channel?.addEventListener('message',fn)
  window.addEventListener('focus',fn)
  window.addEventListener('pageshow',fn)
  fn()
 }
 function balances(rows){
  const map=new Map()
  for(const r of rows){
   const id=key(r)
   if(!map.has(id))map.set(id,{grain:r.grain,name:r.name,treated:r.treated,g:0})
   const item=map.get(id)
   item.g+=r.g
   if(!Number.isSafeInteger(item.g))throw Error('Cantidad fuera de rango.')
  }
  return map
 }
 function validate(r){
  if(!r||typeof r.id!=='string'||!r.id||typeof r.at!=='string'||new Date(r.at).toISOString()!==r.at||
     !grains.includes(r.grain)||typeof r.name!=='string'||!clean(r.name)||r.name.length>45||
     typeof r.treated!=='boolean'||!Number.isSafeInteger(r.g)||!r.g||
     (r.g<0&&!r.transfer&&['farm','lot','contractor'].some(k=>typeof r[k]!=='string'||!r[k].trim())))
    throw Error('Movimiento inválido. Revisá los datos.')
 }
 // Una orden agrupa retiros. Cada hoja conserva su propio número.
 const number=n=>String(n).padStart(6,'0')
 function orders(rows){
  const groups=new Map(),tickets=new Set()
  for(const r of rows){
   if(!r.order)continue
   const {root,total,no}=r.order
   if(![root,total,no].every(x=>Number.isSafeInteger(x)&&x>0)||no<root||tickets.has(no)||r.g>=0)
    throw Error('Número de orden duplicado o inválido.')
   tickets.add(no)
   if(!groups.has(root))groups.set(root,{root,total,left:total,moves:[]})
   const group=groups.get(root)
   const first=group.moves[0]
   if(first&&(total!==group.total||key(first)!==key(r)||first.farm!==r.farm||first.lot!==r.lot))
    throw Error('Revisá campo, lote y variedad en todos los retiros de la orden '+number(root)+'.')
   group.moves.push(r)
   group.left+=r.g
   if(group.left<0)throw Error('El retiro supera el saldo de la orden '+number(root)+'.')
  }
  for(const group of groups.values())group.moves.sort((a,b)=>a.order.no-b.order.no)
  return groups
 }
 // Una conversión tiene dos asientos inseparables y un solo ID de operación.
 function pair(r){
  if(!r.transfer)return [r]
  return [r,{...r,id:r.transfer+'-raw',treated:false,g:-r.g}]
 }
 function checkTransfers(seen){
  for(const r of seen.values()){
   if(!r.transfer)continue
   const credit=seen.get(r.transfer),debit=seen.get(r.transfer+'-raw')
   if(!credit||!debit||credit.transfer!==r.transfer||debit.transfer!==r.transfer||
      (r!==credit&&r!==debit)||credit.order||debit.order||
      !credit.treated||debit.treated||credit.g<=0||credit.g!==-debit.g||
      credit.name!==debit.name||credit.grain!==debit.grain||credit.at!==debit.at)
    throw Error('La conversión está incompleta o sus cantidades no coinciden.')
  }
 }
 function convert({grain,name},g){
  const id=crypto.randomUUID()
  return transact(pair({id,transfer:id,at:new Date().toISOString(),grain,name,treated:true,g}))
 }
 async function transact(incoming,originals=[],issue=false){
  const connection=await db
  return new Promise((resolve,reject)=>{
   // La lectura de saldo y el alta ocurren dentro de una sola transacción, incluso con varias pestañas.
   const tx=connection.transaction('moves',incoming?'readwrite':'readonly')
   const store=tx.objectStore('moves'),request=store.getAll()
   let result,problem
   request.onsuccess=()=>{
    try{
     const rows=request.result
     if(!incoming){result=rows;return}
     const seen=new Map(rows.map(r=>[r.id,r]))
     // Comparar los originales evita sobrescribir cambios hechos en otra pestaña.
     for(const old of originals){
      if(JSON.stringify(seen.get(old.id))!==JSON.stringify(old))
       throw Error('Otro registro cambió en una pestaña distinta. Cancelá y revisá la selección.')
      seen.delete(old.id)
     }
     // El contador se lee bajo el bloqueo de escritura de IndexedDB.
     const counterKey='calculadorasem.lastTicket'
     let high=Number(localStorage.getItem(counterKey))||0
     for(const r of rows)if(r.order)high=Math.max(high,r.order.no)
     if(issue){
      const order=incoming[0].order
      if(order.root){
       const current=orders(rows).get(order.root)
       if(!current||current.left!==order.previous)throw Error('El saldo cambió. Volvé a abrir la orden pendiente.')
      }
      order.no=high+1
      if(!order.root)order.root=order.no
     }
     const additions=[]
     for(const r of incoming){
      validate(r)
      if(seen.has(r.id)){
       if(JSON.stringify(seen.get(r.id))!==JSON.stringify(r))throw Error('El respaldo tiene movimientos en conflicto.')
       continue
      }
      seen.set(r.id,r)
      additions.push(r)
     }
     checkTransfers(seen)
     orders(seen.values())
     const totals=balances(seen.values())
     for(const item of totals.values())if(item.g<0)throw Error('Stock insuficiente para '+label(item)+'.')
     for(const old of originals)store.delete(old.id)
     for(const r of additions)store.add(r)
     for(const r of additions)if(r.order)high=Math.max(high,r.order.no)
     if(high)localStorage.setItem(counterKey,String(high))
     result=issue?incoming[0]:originals.length||additions.length
    }catch(e){problem=e;tx.abort()}
   }
   tx.onabort=()=>reject(problem||tx.error||Error('No se guardó el movimiento.'))
   tx.oncomplete=()=>{if(incoming&&result)channel?.postMessage('changed');resolve(result)}
  })
 }
 const save=r=>transact([{...r,id:crypto.randomUUID(),at:new Date().toISOString()}])
 const issue=move=>transact([{...move,id:crypto.randomUUID(),at:new Date().toISOString()}],[],true)
 return {convert,issue,orders,number,grains,clean,key,label,kg,grams,watch,balances,save,all:()=>transact(),merge:transact,revise:(before,after)=>transact(after.flatMap(pair),before.flatMap(pair))}
})()
