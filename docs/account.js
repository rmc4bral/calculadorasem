// Las cuentas y las claves de sesión se limitan a este navegador.
const Account=(()=>{
 const hosted=location.hostname==='semia.acopia.app'
 const home=hosted?'/':'./index.html'
 const dispatch=hosted?'/despacho':'./index.html'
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
  location.replace(home)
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
 const privateRoute=stock||(hosted&&location.pathname==='/despacho')||new URLSearchParams(location.search).has('hoja')
 if(hosted){
  const path=stock?'/registro':user||privateRoute?dispatch:home
  if(location.pathname!==path)history.replaceState(null,'',path+location.search+location.hash)
  if(stock)document.querySelector('.tools a').href=dispatch
  else by('stockLink').href='/registro'
 }
 const dialog=document.createElement('dialog')
 dialog.id='auth'
 dialog.setAttribute('aria-labelledby','authTitle')
 dialog.innerHTML=`<form id="authForm">
 <div class="authTitle"><h2 id="authTitle">Ingresar</h2><button type="button" id="closeAuth" aria-label="Cerrar">×</button></div>
 <p id="authNote">Acceso al stock y los despachos de este navegador.</p>
 <div id="fullName" class="pair" hidden>
  <label>Nombre<input id="firstName" autocomplete="given-name" maxlength="80" disabled></label>
  <label>Apellido<input id="lastName" autocomplete="family-name" maxlength="80" disabled></label>
 </div>
 <label>Usuario<input id="username" autocomplete="username" required maxlength="40" pattern="[A-Za-z0-9._\\-]{3,40}" title="Usá de 3 a 40 letras, números, puntos, guiones o guiones bajos"></label>
 <label id="emailLabel" hidden>Correo electrónico<input type="email" id="email" autocomplete="email" maxlength="254" disabled></label>
 <label>Contraseña<input id="password" type="password" autocomplete="current-password" required></label>
 <label id="repeatLabel" hidden>Repetí la contraseña<input id="repeat" type="password" autocomplete="new-password"></label>
 <label class="authCheck" id="acceptLabel" hidden><input type="checkbox" id="acceptTerms" disabled><span>Acepto los <a href="./terminos.html" target="_blank" rel="noopener">términos y condiciones</a>.</span></label>
 <label class="authCheck"><input type="checkbox" id="remember"><span>Mantener sesión iniciada <small>30 días. Usá esta opción solo en un equipo propio.</small></span></label>
 <div id="humanCheck" hidden>
  <label for="humanAnswer" id="humanLabel">Ingresá los 5 números de la imagen</label>
  <div class="humanRow">
   <canvas id="digits" width="280" height="80" role="img" aria-label="Desafío numérico. Podés elegir una suma en su lugar."></canvas>
   <span id="sumQuestion" aria-live="polite" hidden></span>
   <button id="renew" type="button" title="Cambiar desafío" aria-label="Cambiar desafío"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2 7M20 4v7h-7"/></svg></button>
   <input id="humanAnswer" inputmode="numeric" autocomplete="off" maxlength="5" placeholder="Respuesta" aria-describedby="sumQuestion" disabled>
  </div>
  <button type="button" id="alternate">Prefiero resolver una suma</button>
 </div>
 <p id="authError" class="error" role="alert"></p>
 <button class="primary" id="submitAuth">Ingresar</button><button type="button" id="switchAuth">Crear cuenta</button>
 <small>Tu base se guarda en este navegador. Conservá una copia de respaldo. <a href="./cookies.html" target="_blank" rel="noopener">Cookies y privacidad</a></small></form>`
 document.body.append(dialog)
 let mode='login',answer='',expires=0,math=false
 const pick=n=>Math.floor(random(1)[0]*n/256)
 function renew(){
  const input=by('humanAnswer'),canvas=by('digits'),question=by('sumQuestion')
  input.value=''
  expires=Date.now()+300000
  canvas.hidden=math
  question.hidden=!math
  question.textContent=''
  by('alternate').textContent=math?'Prefiero usar la imagen':'Prefiero resolver una suma'
  by('humanLabel').textContent=math?'Ingresá el resultado de la suma':'Ingresá los 5 números de la imagen'
  if(math){
   const a=10+pick(31),b=2+pick(9)
   question.textContent=a+' + '+b+' = ?'
   answer=String(a+b)
   return
  }
  answer=Array.from({length:5},()=>pick(10)).join('')
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#e4efeb'
  ctx.fillRect(0,0,280,80)
  ctx.strokeStyle='#b0cec3'
  ctx.lineWidth=2
  for(let i=0;i<5;i++){
   ctx.beginPath()
   ctx.moveTo(0,pick(80))
   ctx.quadraticCurveTo(140,pick(90),280,pick(80))
   ctx.stroke()
  }
  ctx.font='bold 50px monospace'
  ctx.textAlign='center'
  ctx.fillStyle='#174c40'
  for(let i=0;i<5;i++){
   ctx.save()
   ctx.translate(36+52*i,55+pick(10)-5)
   ctx.rotate((pick(21)-10)/45)
   ctx.fillText(answer[i],0,0)
   ctx.restore()
  }
 }
 by('renew').onclick=()=>{by('authError').textContent='';renew();by('humanAnswer').focus()}
 by('alternate').onclick=()=>{math=!math;by('renew').click()}
 function validateHuman(){
  const expired=Date.now()>=expires
  if(expired||!answer||by('humanAnswer').value.trim()!==answer){
   by('renew').click()
   throw Error(expired?'El desafío venció. Resolvé el nuevo.':'Respuesta incorrecta. Probá con el nuevo desafío.')
  }
  answer=''
 }
 function switchMode(next){
  mode=next
  answer=''
  math=false
  const register=mode==='register'
  by('humanCheck').hidden=by('humanAnswer').disabled=!register
  by('humanAnswer').required=register
  if(register)renew()
  by('email').value=''
  by('fullName').hidden=!register
  for(const id of ['firstName','lastName']){
   by(id).disabled=!register
   by(id).required=register
   by(id).value=''
  }
  by('emailLabel').hidden=by('email').disabled=!register
  by('email').required=register
  by('acceptLabel').hidden=by('acceptTerms').disabled=mode==='login'
  by('acceptTerms').required=mode!=='login'
  by('acceptTerms').checked=false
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
  if(register)by('authNote').textContent='Tu cuenta se activa en este navegador. Por ahora no enviamos códigos por correo.'
  if(setup)by('password').focus()
 }
 by('switchAuth').onclick=()=>switchMode(mode==='login'?'register':'login')
 by('closeAuth').onclick=()=>dialog.close()
 dialog.onclose=()=>{if(privateRoute)location.replace(home);else switchMode('login')}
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
    if(!by('acceptTerms').checked)throw Error('Aceptá los términos para continuar.')
    const registration={termsVersion:'2026-12-31',acceptedAt:new Date().toISOString()}
    if(action==='register'){
     registration.firstName=by('firstName').value.trim()
     registration.lastName=by('lastName').value.trim()
     if(!registration.firstName||!registration.lastName)throw Error('Completá tu nombre y apellido.')
     const email=by('email').value.trim().toLowerCase()
     if(!by('email').validity.valid||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email))throw Error('Ingresá un correo electrónico válido.')
     validateHuman()
     registration.email=email
     registration.verifiedAt=null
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
  }catch(err){if(mode==='register'&&!answer)renew();by('authError').textContent=err.message}
  finally{submit.disabled=by('switchAuth').disabled=false}
 }
 if(!user){
  if(privateRoute)dialog.showModal()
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
 return {user,access,dispatch}
})()
