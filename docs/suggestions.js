// Lista editable compartida por los datos de despacho y el ingreso de stock.
function suggestionMenu(input){
 const box=input.closest('.field')||input.parentElement
 box.classList.add('suggestions')
 input.autocomplete='off'
 input.setAttribute('role','combobox')
 input.setAttribute('aria-autocomplete','list')
 const menu=document.createElement('div')
 menu.id='options-'+input.id
 menu.className='suggestionMenu'
 menu.setAttribute('role','listbox')
 menu.setAttribute('aria-label',input.labels[0]?.textContent.trim()||'Opciones')
 input.setAttribute('aria-controls',menu.id)
 document.body.append(menu)
 let items=[],active=-1
 const normalize=v=>v.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 function close(){
  menu.hidden=true
  input.setAttribute('aria-expanded','false')
  input.removeAttribute('aria-activedescendant')
  active=-1
 }
 close()
 function position(){
  if(menu.hidden)return
  const r=(box.matches('.field')?box:input).getBoundingClientRect()
  const below=innerHeight-r.bottom-12,above=r.top-12
  const up=below<Math.min(menu.scrollHeight,210)&&above>below
  Object.assign(menu.style,{width:r.width+'px',left:r.left+'px',maxHeight:Math.max(0,Math.min(220,up?above:below))+'px',
   top:up?'auto':r.bottom+4+'px',bottom:up?innerHeight-r.top+4+'px':'auto'})
 }
 function choose(option){
  input.value=option.textContent
  input.focus({preventScroll:true})
  input.dispatchEvent(new Event('input',{bubbles:true}))
  input.dispatchEvent(new Event('change',{bubbles:true}))
  close()
 }
 function render(filter=false){
  close()
  if(input.disabled)return
  const query=filter?normalize(input.value.trim()):''
  const results=items.filter(v=>normalize(v).includes(query))
  if(!results.length||query&&items.includes(input.value))return
  menu.replaceChildren(...results.map((value,i)=>{
   const option=document.createElement('div')
   option.setAttribute('role','option')
   option.id=menu.id+'-'+i
   option.textContent=value
   option.setAttribute('aria-selected','false')
   option.onclick=()=>choose(option)
   return option
  }))
  menu.hidden=false
  input.setAttribute('aria-expanded','true')
  menu.scrollTop=0
  position()
 }
 menu.onmousedown=e=>e.preventDefault()
 input.addEventListener('click',e=>{
  if(!menu.hidden&&e.clientX>=input.getBoundingClientRect().right-32)close()
  else render()
 })
 input.addEventListener('input',()=>render(true))
 input.addEventListener('blur',close)
 input.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!menu.hidden){e.preventDefault();close();return}
  if(e.key==='Enter'&&!menu.hidden&&active>=0){e.preventDefault();choose(menu.children[active]);return}
  if(!['ArrowDown','ArrowUp'].includes(e.key))return
  if(menu.hidden)render()
  if(menu.hidden)return
  e.preventDefault()
  if(active>=0)menu.children[active].setAttribute('aria-selected','false')
  const n=menu.children.length
  active=e.key==='ArrowDown'?(active+1)%n:active<=0?n-1:active-1
  const option=menu.children[active]
  option.setAttribute('aria-selected','true')
  input.setAttribute('aria-activedescendant',option.id)
  option.scrollIntoView({block:'nearest'})
 })
 window.addEventListener('resize',position)
 window.addEventListener('scroll',position)
 return names=>{
  items=[...new Set(names)]
  box.classList.toggle('withChoices',!!items.length)
  if(!menu.hidden)render(true)
 }
}
