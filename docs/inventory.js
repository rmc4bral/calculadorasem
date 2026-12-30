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
     (r.g<0&&['farm','lot','contractor'].some(k=>typeof r[k]!=='string'||!r[k].trim())))
    throw Error('Movimiento inválido. Revisá los datos.')
 }
 async function transact(incoming,originals=[]){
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
     const totals=balances(seen.values())
     for(const item of totals.values())if(item.g<0)throw Error('Stock insuficiente para '+label(item)+'.')
     for(const old of originals)store.delete(old.id)
     for(const r of additions)store.add(r)
     result=originals.length||additions.length
    }catch(e){problem=e;tx.abort()}
   }
   tx.onabort=()=>reject(problem||tx.error||Error('No se guardó el movimiento.'))
   tx.oncomplete=()=>{if(incoming&&result)channel?.postMessage('changed');resolve(result)}
  })
 }
 const save=r=>transact([{...r,id:crypto.randomUUID(),at:new Date().toISOString()}])
 return {grains,clean,key,label,kg,grams,watch,balances,save,all:()=>transact(),merge:transact,revise:(before,after)=>transact(after,before)}
})()
