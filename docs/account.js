const Account=(()=>{
 const hosted=location.hostname==='semia.acopia.app'
 const home=hosted?'/':'./index.html'
 const dispatch=hosted?'/despacho':'./index.html'
 const by=id=>document.getElementById(id)
 let user=null
 const changes=typeof BroadcastChannel==='function'?new BroadcastChannel('semia.session'):null
 async function api(action,fields={}){
  if(!hosted)throw Error('Para ingresar, abrí https://semia.acopia.app/')
  let response,body
  try{
   response=await fetch('/api.php',{method:'POST',headers:{'Content-Type':'application/json','X-Semia':'1'},
    credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(25000),
    body:JSON.stringify({action,user,...fields})})
   body=await response.json()
  }catch{throw Error('No se pudo confirmar la operación. Revisá tu conexión y actualizá antes de reintentar.')}
  if(response.status===401&&user)location.replace(home)
  if(!response.ok)throw Error(body.error||'Error de conexión con Semia.')
  return body
 }
 async function access(write,fn){
  if(!user)throw Error('Ingresá a tu cuenta.')
  const {data,rev}=await api('read')
  const result=fn(data)
  if(write)await api('save',{data,rev})
  return result
 }
 // Lectura de la versión anterior únicamente por solicitud explícita.
 const enc=new TextEncoder()
 const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
 const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b)))
 const random=n=>crypto.getRandomValues(new Uint8Array(n))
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

 async function previous(name,pass){
  const record=await read(name)
  if(!record)throw Error('No se encontró esa cuenta en este navegador. Usá el equipo y el dominio donde guardaste los movimientos.')
  return unlock(record,name,await derive(pass,record.salt))
 }
 const stock=!!by('entry')
 const privateRoute=stock||(hosted&&location.pathname==='/despacho')||new URLSearchParams(location.search).has('hoja')
 const dialog=document.createElement('dialog')
 dialog.id='auth'
 dialog.setAttribute('aria-labelledby','authTitle')
 dialog.innerHTML=`<form id="authForm">
 <div class="authTitle"><h2 id="authTitle">Ingresar</h2><button type="button" id="closeAuth" aria-label="Cerrar">×</button></div>
 <p id="authNote">Ingresá para consultar tu stock y tus despachos desde cualquier equipo.</p>
 <div id="fullName" class="pair" hidden>
  <label>Nombre<input id="firstName" autocomplete="given-name" maxlength="80" disabled></label>
  <label>Apellido<input id="lastName" autocomplete="family-name" maxlength="80" disabled></label>
 </div>
 <label>Usuario<input id="username" autocomplete="username" required maxlength="40" pattern="[A-Za-z0-9._\\-]{3,40}" title="Usá de 3 a 40 letras, números, puntos, guiones o guiones bajos"></label>
 <label id="emailLabel" hidden>Correo electrónico<input type="email" id="email" autocomplete="email" maxlength="254" disabled></label>
 <label>Contraseña<input id="password" type="password" autocomplete="current-password" required></label>
 <label id="codeLabel" hidden>Código privado de migración<input id="migrationCode" type="password" autocomplete="off" disabled></label>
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
 <button type="button" id="migrateAccount">Migrar mi cuenta</button>
 <a id="oldExport" href="#">Descargar movimientos anteriores</a>
 <small>Tus datos se guardan en Semia. <a href="./cookies.html" target="_blank" rel="noopener">Cookies y privacidad</a></small></form>`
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

 const nameValue=()=>by('username').value.trim().toLowerCase()
 function showCode(){
  const enabled=mode!=='login'&&nameValue()==='rmaldonado'
  by('codeLabel').hidden=by('migrationCode').disabled=!enabled
  by('migrationCode').required=enabled
 }
 by('username').oninput=showCode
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

  const login=mode==='login',migration=mode==='migrate'
  by('authTitle').textContent=login?'Ingresar':migration?'Migrar mi cuenta':'Crear cuenta'
  by('submitAuth').textContent=login?'Ingresar':migration?'Copiar mi cuenta a Semia':'Crear cuenta'
  by('authNote').textContent=login?'Accedé al stock y los despachos desde cualquier equipo.':migration?
   'Hacelo una sola vez en el navegador donde tenés tus registros. Ingresá tu usuario y contraseña anteriores. Se copiarán el perfil, las órdenes y los movimientos al servidor sin borrar el original.':
   'Tu cuenta estará disponible en todos tus equipos. El correo aún no se verifica.'
  by('repeatLabel').hidden=by('repeat').disabled=!register
  by('repeat').required=register
  by('password').autocomplete=register?'new-password':'current-password'
  by('password').minLength=register?10:1
  by('password').placeholder=register?'Mínimo 10 caracteres':''
  by('password').value=by('repeat').value=by('migrationCode').value=by('authError').textContent=''
  by('switchAuth').textContent=login?'Crear cuenta':'Volver al ingreso'
  by('migrateAccount').hidden=!login
  by('oldExport').hidden=!migration
  showCode()
 }
 by('migrateAccount').onclick=()=>switchMode('migrate')
 by('switchAuth').onclick=()=>switchMode(mode==='login'?'register':'login')
 by('closeAuth').onclick=()=>dialog.close()
 dialog.onclose=()=>{if(privateRoute)location.replace(home);else switchMode('login')}
 by('oldExport').onclick=async e=>{
  e.preventDefault()
  try{
   const data=await previous(nameValue(),by('password').value)
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,moves:data.moves})],{type:'application/json'}))
   a.download='Semia-anterior.json'
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),60000)
   by('authError').textContent='Respaldo sin cifrar. Ingresá a tu cuenta en Semia y usá Restaurar en Registro.'
  }catch(err){by('authError').textContent=err.message}
 }
 by('authForm').onsubmit=async e=>{
  e.preventDefault()
  const name=nameValue(),pass=by('password').value,action=mode
  const submit=by('submitAuth')
  submit.disabled=by('switchAuth').disabled=by('migrateAccount').disabled=true
  by('authError').textContent=''
  try{
   const fields={name,pass,remember:by('remember').checked}
   if(action!=='login'){
    fields.terms=by('acceptTerms').checked
    fields.code=by('migrationCode').value
    if(action==='migrate'){
     fields.data=await previous(name,pass)
     fields.data.registration??={}
    }else{
     if(pass!==by('repeat').value||pass.toLowerCase()===name)throw Error('Repetí la contraseña y usá una distinta del usuario.')
     validateHuman()
     const registration={firstName:by('firstName').value.trim(),lastName:by('lastName').value.trim(),email:by('email').value.trim().toLowerCase()}
     fields.data={profile:{},high:0,moves:[],registration}
    }
   }
   await api(action,fields)
   if((await api('session')).user!==name)throw Error('Habilitá las cookies de sesión para ingresar.')
   window.dispatchEvent(new Event('seed-login'))
   changes?.postMessage('session')
   location.replace((stock?'/registro':dispatch)+location.search+location.hash)
  }catch(err){if(mode==='register'&&!answer)renew();by('authError').textContent=err.message}
  finally{submit.disabled=by('switchAuth').disabled=by('migrateAccount').disabled=false}
 }
 async function init(){
  let error=''
  if(hosted){
   try{user=(await api('session')).user}catch(e){error=e.message}
   const path=stock?'/registro':user||privateRoute?dispatch:home
   if(location.pathname!==path)history.replaceState(null,'',path+location.search+location.hash)
   if(stock)document.querySelector('.tools a').href=dispatch
   else by('stockLink').href='/registro'
  }
  if(!user){
   if(error)by('authError').textContent=error
   if(!hosted&&stock){location.replace('./index.html');return}
   if(privateRoute&&!dialog.open)dialog.showModal()
   return
  }
  document.body.classList.add('signed')
  if(stock)document.querySelector('main').hidden=false
  by('logout').onclick=async()=>{
   try{
    await api('logout')
    changes?.postMessage('session')
    location.replace(home)
   }catch(err){by('logout').textContent='Reintentar cierre de sesión'}
  }
 }
 if(!stock&&!hosted)by('signIn').textContent='Acceso y respaldo'
 if(!stock)by('signIn').onclick=()=>{
  if(!hosted){
   switchMode('migrate')
   by('authTitle').textContent='Recuperar movimientos'
   by('authNote').textContent='Descargá tu respaldo con el usuario y la contraseña anteriores. Para entrar a la cuenta en línea, abrí semia.acopia.app.'
   by('authForm').querySelectorAll('.authCheck,#submitAuth,#switchAuth,#codeLabel,small').forEach(el=>el.style.setProperty('display','none','important'))
   by('authForm').onsubmit=e=>{e.preventDefault();by('oldExport').click()}
   by('username').oninput=null
   if(!by('goSemia')){
    const a=document.createElement('a')
    a.id='goSemia'
    a.href='https://semia.acopia.app/'
    a.textContent='Ir a Semia'
    by('authForm').append(a)
   }
  }
  dialog.showModal()
 }
 changes?.addEventListener('message',()=>location.reload())
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 return {get user(){return user},access,dispatch,ready:init()}
})()
