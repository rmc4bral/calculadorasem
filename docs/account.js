// Las cuentas y las claves de sesión se limitan a este navegador.
const Account=(()=>{
 const sessionId='calculadorasem.session',admin='rmaldonado'
 const by=id=>document.getElementById(id)
 const enc=new TextEncoder()
 const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
 const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b)))
 const random=n=>crypto.getRandomValues(new Uint8Array(n))
 const epoch=user=>'calculadorasem.logout.'+user
 let session
 try{session=JSON.parse(sessionStorage.getItem(sessionId))}catch{}
 function valid(){return session&&session.epoch===localStorage.getItem(epoch(session.user))}
 if(!valid())session=null
 const user=session?.user
 let dbPromise
 function open(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
   const req=indexedDB.open('calculadorasem.stock',2)
   req.onupgradeneeded=()=>{
    const db=req.result
    if(!db.objectStoreNames.contains('moves'))db.createObjectStore('moves',{keyPath:'id'})
    db.createObjectStore('accounts')
   }
   req.onblocked=()=>by('authError').textContent='Cerrá las pestañas anteriores de Stock y la calculadora para actualizar la base.'
   req.onerror=()=>reject(req.error)
   req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result)}
  })
  return dbPromise
 }
 async function read(name,legacy=false){
  const db=await open()
  return new Promise((resolve,reject)=>{
   const store=db.transaction(legacy?'moves':'accounts').objectStore(legacy?'moves':'accounts')
   const request=legacy?store.getAll():store.get(name)
   request.onsuccess=()=>resolve(request.result)
   request.onerror=()=>reject(request.error)
  })
 }
 async function derive(password,salt){
  const secret=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits'])
  return encode(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},secret,256))
 }
 const importKey=k=>crypto.subtle.importKey('raw',decode(k),'AES-GCM',false,['encrypt','decrypt'])
 async function unlock(record,name,k){
  const key=await importKey(k)
  try{
   const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv,additionalData:enc.encode(name)},key,record.data)
   return JSON.parse(new TextDecoder().decode(plain))
  }catch{throw Error('Usuario o contraseña incorrectos.')}
 }
 async function commit(name,k,salt,value,revision=0,migrate=false){
  const key=await importKey(k),iv=random(12)
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(name)},key,enc.encode(JSON.stringify(value)))
  const db=await open()
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(migrate?['accounts','moves']:['accounts'],'readwrite')
   const store=tx.objectStore('accounts')
   const request=store.get(name)
   request.onsuccess=()=>{
    if((request.result?.revision||0)!==revision||revision&&!valid()){tx.abort();return}
    store.put({salt,iv,data,revision:revision+1},name)
    // El alta cifrada y el traslado del historial anterior se confirman juntos.
    if(migrate)tx.objectStore('moves').clear()
   }
   tx.onabort=()=>reject(tx.error||Error('La cuenta cambió en otra pestaña. Actualizá y volvé a intentar.'))
   tx.oncomplete=()=>resolve()
  })
 }
 async function access(write,fn){
  if(!valid())throw Error('Ingresá a tu cuenta.')
  const record=await read(user)
  const value=await unlock(record,user,session.key)
  const result=fn(value)
  if(write)await commit(user,session.key,record.salt,value,record.revision)
  return result
 }
 function leave(){
  sessionStorage.removeItem(sessionId)
  session=null
  document.body.hidden=true
  location.replace('./index.html')
 }
 if(user){
  const check=()=>{if(!valid())leave()}
  window.addEventListener('storage',check)
  window.addEventListener('pageshow',check)
 }
 const stock=!!by('entry')
 const dialog=document.createElement('dialog')
 dialog.id='auth'
 dialog.setAttribute('aria-labelledby','authTitle')
 dialog.innerHTML=`<form id="authForm">
 <div class="authTitle"><h2 id="authTitle">Ingresar</h2><button type="button" id="closeAuth" aria-label="Cerrar">×</button></div>
 <p id="authNote">Acceso al stock y los despachos de este navegador.</p>
 <label>Usuario<input id="username" autocomplete="username" required maxlength="40" pattern="[A-Za-z0-9._\\-]{3,40}" title="Usá de 3 a 40 letras, números, puntos, guiones o guiones bajos"></label>
 <label>Contraseña<input id="password" type="password" autocomplete="current-password" required></label>
 <label id="repeatLabel" hidden>Repetí la contraseña<input id="repeat" type="password" autocomplete="new-password"></label>
 <p id="authError" class="error" role="alert"></p>
 <button class="primary" id="submitAuth">Ingresar</button><button type="button" id="switchAuth">Crear cuenta</button>
 <small>Los datos se guardan solo en este navegador. Guardá tu contraseña y una copia de respaldo.</small></form>`
 document.body.append(dialog)
 let mode='login'
 function switchMode(next){
  mode=next
  const login=mode==='login',setup=mode==='setup'
  by('authTitle').textContent=login?'Ingresar':setup?'Elegí tu nueva contraseña':'Crear cuenta'
  by('submitAuth').textContent=login?'Ingresar':setup?'Activar cuenta':'Crear cuenta'
  by('authNote').textContent=setup?'Al activar la cuenta, se incorporarán y cifrarán tus registros anteriores de este navegador.':'Acceso al stock y los despachos de este navegador.'
  by('username').readOnly=setup
  by('repeatLabel').hidden=login
  by('repeat').required=!login
  by('password').autocomplete=login?'current-password':'new-password'
  by('password').minLength=login?1:10
  by('password').placeholder=login?'':'Mínimo 10 caracteres'
  by('password').value=by('repeat').value=by('authError').textContent=''
  by('switchAuth').textContent=login?'Crear cuenta':'Volver al ingreso'
  if(setup)by('password').focus()
 }
 by('switchAuth').onclick=()=>switchMode(mode==='login'?'register':'login')
 by('closeAuth').onclick=()=>dialog.close()
 dialog.onclose=()=>{if(stock)location.replace('./index.html');else switchMode('login')}
 by('authForm').onsubmit=async e=>{
  e.preventDefault()
  const name=by('username').value.toLowerCase(),pass=by('password').value,action=mode
  const submit=by('submitAuth')
  submit.disabled=by('switchAuth').disabled=true
  by('authError').textContent=''
  try{
   if(!crypto.subtle)throw Error('Para acceder a tu cuenta, abrí el sitio con HTTPS.')
   const record=await read(name)
   let key
   if(action==='login'){
    if(!record&&name===admin&&await derive(pass,decode('S047s5K/PviUjNNrfsN4NA=='))==='F3iIlm7Ji5NNpK7cZNI97yvmHJUEt5iY10dPCGr4pF4='){
     switchMode('setup')
     return
    }
    if(!record)throw Error('Usuario o contraseña incorrectos.')
    key=await derive(pass,record.salt)
    await unlock(record,name,key)
   }else{
    if(record||name===admin&&action!=='setup')throw Error('Ese usuario ya existe. Ingresá con tu contraseña.')
    if(pass!==by('repeat').value||pass.length<10||pass.toLowerCase()===name)throw Error('Usá una contraseña distinta del usuario, de al menos 10 caracteres, y repetila igual.')
    const salt=random(16)
    key=await derive(pass,salt)
    const legacy=action==='setup'
    const moves=legacy?await read(name,true):[]
    await commit(name,key,salt,{moves,profile:{},high:legacy?Number(localStorage.getItem('calculadorasem.lastTicket'))||0:0},0,legacy)
   }
   sessionStorage.setItem(sessionId,JSON.stringify({user:name,key,epoch:localStorage.getItem(epoch(name))}))
   window.dispatchEvent(new Event('seed-login'))
   location.reload()
  }catch(err){by('authError').textContent=err.message}
  finally{submit.disabled=by('switchAuth').disabled=false}
 }
 if(!user){
  if(stock||location.search.includes('hoja='))dialog.showModal()
  if(!stock)by('signIn').onclick=()=>dialog.showModal()
 }else{
  document.body.classList.add('signed')
  if(stock)document.querySelector('main').hidden=false
  by('logout').onclick=()=>{localStorage.setItem(epoch(user),crypto.randomUUID());leave()}
 }
 return {user,access}
})()
