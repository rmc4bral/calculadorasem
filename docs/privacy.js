;(()=>{
 const consent='calculadorasem.privacy.v1',rows='calculadorasem.rows'
 const limit=document.getElementById('limit')
 const panel=document.createElement('div')
 panel.id='cookieNotice'
 panel.setAttribute('role','region')
 panel.setAttribute('aria-labelledby','cookieHeading')
 panel.innerHTML=`<div><strong id="cookieHeading">Cookies y privacidad en Semia</strong>
 <p>Semia usa una cookie necesaria para iniciar sesión. Tu cuenta, stock y despachos se guardan en el servidor. Si aceptás, Semia también recordará cuántas órdenes mostrar por página. No usamos cookies publicitarias. <a href="./cookies.html">Más información</a></p></div>
 <div class="cookieActions"><button type="button" id="essentialOnly">Solo necesarias</button><button type="button" id="acceptCookies" class="primary">Aceptar</button></div>`
 document.body.append(panel)
 const settings=document.createElement('button')
 settings.type='button'
 settings.textContent='Configurar cookies'
 settings.id='privacySettings'
 document.querySelector('.siteFoot').append(settings)
 function read(key){
  try{return localStorage.getItem(key)}catch{return null}
 }
 function update(){
  const choice=read(consent)
  panel.hidden=choice==='essential'||choice==='accepted'
  if(choice==='accepted'&&limit&&['10','25','50'].includes(read(rows))){
   limit.value=read(rows)
   limit.dispatchEvent(new Event('change'))
  }
 }
 function choose(choice){
  try{
   localStorage.setItem(consent,choice)
   if(choice==='essential')localStorage.removeItem(rows)
   else if(limit)localStorage.setItem(rows,limit.value)
  }catch{}
  panel.hidden=true
 }
 settings.onclick=()=>{panel.hidden=false;document.getElementById('essentialOnly').focus({preventScroll:true})}
 document.getElementById('essentialOnly').onclick=()=>choose('essential')
 document.getElementById('acceptCookies').onclick=()=>choose('accepted')
 limit?.addEventListener('change',()=>{
  if(read(consent)==='accepted')try{localStorage.setItem(rows,limit.value)}catch{}
 })
 window.addEventListener('storage',e=>{if(e.key===consent)update()})
 window.addEventListener('pageshow',e=>{if(e.persisted)update()})
 update()
})()
