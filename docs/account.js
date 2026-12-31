// Las cuentas y las claves de sesión se limitan a este navegador.
const Account=(()=>{
 const rememberId='calculadorasem.remember',savedKey=':remembered-key'
 const sessionId='calculadorasem.session',admin='rmaldonado'
 const by=id=>document.getElementById(id)
 const enc=new TextEncoder()
 const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
 const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b)))
 const random=n=>crypto.getRandomValues(new Uint8Array(n))
 const epoch=user=>'calculadorasem.logout.'+user
 let session
 try{session=JSON.parse(sessionStorage.getItem(sessionId)||localStorage.getItem(rememberId))}catch{}
 function valid(){return session&&session.epoch===localStorage.getItem(epoch(session.user))&&(!session.token||session.until>Date.now())}
 if(!valid()){
  if(session?.token&&localStorage.getItem(rememberId)===JSON.stringify(session)){
   localStorage.removeItem(rememberId)
   const sessionToken=session.token
   queueMicrotask(()=>storeKey(null,sessionToken).catch(()=>{}))
  }
  sessionStorage.removeItem(sessionId)
  session=null
 }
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
 const importKey=k=>typeof k==='string'?crypto.subtle.importKey('raw',decode(k),'AES-GCM',false,['encrypt','decrypt']):k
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
 // El modo persistente conserva una CryptoKey no exportable, nunca la contraseña.
 async function storeKey(entry,expectedToken){
  const db=await open()
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('accounts','readwrite')
   const store=tx.objectStore('accounts')
   if(entry)store.put(entry,savedKey)
   else if(expectedToken){
    const current=store.get(savedKey)
    current.onsuccess=()=>{if(current.result?.token===expectedToken)store.delete(savedKey)}
   }else store.delete(savedKey)
   tx.oncomplete=resolve
   tx.onabort=()=>reject(tx.error)
  })
 }
 async function start(name,key){
  const meta={user:name,epoch:localStorage.getItem(epoch(name))}
  if(by('remember').checked){
   const token=crypto.randomUUID()
   await storeKey({user:name,token,key:await importKey(key)})
   meta.until=Date.now()+30*86400000
   meta.token=token
   localStorage.setItem(rememberId,JSON.stringify(meta))
  }else{
   meta.key=key
   localStorage.removeItem(rememberId)
   await storeKey(null)
  }
  sessionStorage.setItem(sessionId,JSON.stringify(meta))
 }
 async function access(write,fn){
  if(!valid())throw Error('Ingresá a tu cuenta.')
  let key=session.key
  if(session.token){
   const saved=await read(savedKey)
   if(!saved||saved.user!==user||saved.token!==session.token){leave();throw Error('Sesión vencida.')}
   key=saved.key
  }
  const record=await read(user)
  const value=await unlock(record,user,key)
  const result=fn(value)
  if(write)await commit(user,key,record.salt,value,record.revision)
  return result
 }
 function leave(){
  sessionStorage.removeItem(sessionId)
  session=null
  document.body.hidden=true
  location.replace('./index.html')
 }
 if(user){
  const check=()=>{
   if(session&&!valid()&&session.token&&localStorage.getItem(rememberId)===JSON.stringify(session)){
    localStorage.removeItem(rememberId)
    storeKey(null,session.token).catch(()=>{})
   }
   if(session&&(!valid()||session.token&&localStorage.getItem(rememberId)!==JSON.stringify(session)))leave()
  }
  if(session.token)setInterval(check,30000)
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
 <label id="emailLabel" hidden>Correo electrónico<input type="email" id="email" autocomplete="email" maxlength="254" disabled></label>
 <label>Contraseña<input id="password" type="password" autocomplete="current-password" required></label>
 <label id="repeatLabel" hidden>Repetí la contraseña<input id="repeat" type="password" autocomplete="new-password"></label>
 <label class="authCheck" id="acceptLabel" hidden><input type="checkbox" id="acceptTerms" disabled><span>Acepto los <a href="./terminos.html" target="_blank" rel="noopener">términos y condiciones</a>.</span></label>
 <label class="authCheck"><input type="checkbox" id="remember"><span>Mantener sesión iniciada <small>30 días. Usá esta opción solo en un equipo propio.</small></span></label>
 <label id="codeLabel" hidden>Código de verificación<input id="emailCode" autocomplete="one-time-code" pattern="[A-Za-z0-9]{6}" maxlength="6" placeholder="6 letras o números" disabled></label>
 <button type="button" id="resend" hidden>Reenviar código</button>
 <p id="authError" class="error" role="alert"></p>
 <button class="primary" id="submitAuth">Ingresar</button><button type="button" id="switchAuth">Crear cuenta</button>
 <small>Tu base se guarda en este navegador. Conservá una copia de respaldo. <a href="./cookies.html" target="_blank" rel="noopener">Cookies y privacidad</a></small></form>`
 document.body.append(dialog)
 let mode='login',challenge=null
 const provider=document.querySelector('meta[name="verification-endpoint"]')?.content
 async function verifyMail(action,code=''){
  if(!provider)throw Error('El envío de códigos todavía no está habilitado. Las cuentas existentes pueden ingresar.')
  const response=await fetch(provider,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
   body:JSON.stringify({action,email:by('email').value.trim().toLowerCase(),code,id:challenge})})
  if(!response.ok)throw Error('No se pudo conectar al servicio de verificación.')
  const reply=await response.json()
  if(reply.ok!==true)throw Error(reply.error||'Código incorrecto o vencido.')
  return reply
 }
 async function requestCode(){
  const reply=await verifyMail('send')
  if(!reply.id)throw Error('No se pudo enviar el código.')
  challenge=reply.id
  by('codeLabel').hidden=by('emailCode').disabled=by('resend').hidden=false
  by('emailCode').required=true
  by('emailCode').value=''
  by('email').readOnly=by('username').readOnly=true
  by('submitAuth').textContent='Verificar y crear cuenta'
  by('authNote').textContent='Enviamos un código a '+by('email').value+'. Vence en 10 minutos.'
  by('emailCode').focus()
 }
 by('resend').onclick=async()=>{
  by('resend').disabled=by('submitAuth').disabled=by('switchAuth').disabled=true
  by('authError').textContent=''
  try{await requestCode()}catch(err){by('authError').textContent=err.message}
  finally{by('resend').disabled=by('submitAuth').disabled=by('switchAuth').disabled=false}
 }
 function switchMode(next){
  mode=next
  challenge=null
  const register=mode==='register'
  by('codeLabel').hidden=by('emailCode').disabled=by('resend').hidden=true
  by('emailCode').required=false
  by('email').readOnly=false
  by('email').value=by('emailCode').value=''
  by('emailLabel').hidden=by('email').disabled=!register
  by('email').required=register
  by('acceptLabel').hidden=by('acceptTerms').disabled=mode==='login'
  by('acceptTerms').required=mode!=='login'
  by('acceptTerms').checked=false
  const login=mode==='login',setup=mode==='setup'
  by('authTitle').textContent=login?'Ingresar':setup?'Elegí tu nueva contraseña':'Crear cuenta'
  by('submitAuth').textContent=login?'Ingresar':setup?'Activar cuenta':'Enviar código'
  by('authNote').textContent=setup?'Al activar la cuenta, se incorporarán y cifrarán tus registros anteriores de este navegador.':'Acceso al stock y los despachos de este navegador.'
  by('username').readOnly=setup
  by('repeatLabel').hidden=login
  by('repeat').required=!login
  by('password').autocomplete=login?'current-password':'new-password'
  by('password').minLength=login?1:10
  by('password').placeholder=login?'':'Mínimo 10 caracteres'
  by('password').value=by('repeat').value=by('authError').textContent=''
  by('switchAuth').textContent=login?'Crear cuenta':'Volver al ingreso'
  by('submitAuth').disabled=register&&!provider
  if(register&&!provider)by('authNote').textContent='Registro temporalmente inactivo. Falta habilitar el envío del código por correo.'
  if(setup)by('password').focus()
 }
 by('switchAuth').onclick=()=>switchMode(mode==='login'?'register':'login')
 by('closeAuth').onclick=()=>dialog.close()
 dialog.onclose=()=>{if(stock)location.replace('./index.html');else switchMode('login')}
 by('authForm').onsubmit=async e=>{
  e.preventDefault()
  const name=by('username').value.toLowerCase(),pass=by('password').value,action=mode
  const submit=by('submitAuth')
  submit.disabled=by('switchAuth').disabled=by('resend').disabled=true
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
    if(!by('acceptTerms').checked)throw Error('Aceptá los términos para continuar.')
    const registration={termsVersion:'2026-12-31',acceptedAt:new Date().toISOString()}
    if(action==='register'){
     if(!challenge){await requestCode();return}
     const code=by('emailCode').value.trim().toUpperCase()
     if(!/^[A-Z0-9]{6}$/.test(code))throw Error('Ingresá los 6 caracteres del código.')
     await verifyMail('check',code)
     registration.email=by('email').value.trim().toLowerCase()
     registration.verifiedAt=new Date().toISOString()
    }
    const salt=random(16)
    key=await derive(pass,salt)
    const legacy=action==='setup'
    const moves=legacy?await read(name,true):[]
    await commit(name,key,salt,{moves,registration,profile:{},high:legacy?Number(localStorage.getItem('calculadorasem.lastTicket'))||0:0},0,legacy)
   }
   await start(name,key)
   window.dispatchEvent(new Event('seed-login'))
   location.reload()
  }catch(err){by('authError').textContent=err.message}
  finally{submit.disabled=by('switchAuth').disabled=by('resend').disabled=false}
 }
 if(!user){
  if(stock||location.search.includes('hoja='))dialog.showModal()
  if(!stock)by('signIn').onclick=()=>dialog.showModal()
 }else{
  document.body.classList.add('signed')
  if(stock)document.querySelector('main').hidden=false
  by('logout').onclick=async()=>{
   localStorage.setItem(epoch(user),crypto.randomUUID())
   try{
    if(JSON.parse(localStorage.getItem(rememberId))?.user===user){
     localStorage.removeItem(rememberId)
     await storeKey(null)
    }
   }finally{leave()}
  }
 }
 return {user,access}
})()
