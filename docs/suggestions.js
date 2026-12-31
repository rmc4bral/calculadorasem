// Los campos editables y los select comparten el mismo menú y navegación.
let dismissMenu=null
function suggestionMenu(input){
 const fixed=input instanceof HTMLSelectElement
 const box=input.closest('.field')||input.parentElement
 const anchor=!fixed&&box.matches('.field')?box:input
 if(!fixed){
  box.classList.add('suggestions')
  input.autocomplete='off'
  input.setAttribute('role','combobox')
  input.setAttribute('aria-autocomplete','list')
 }
 const menu=document.createElement('div')
 menu.id='options-'+(input.id||crypto.randomUUID())
 menu.className='suggestionMenu'
 menu.setAttribute('role','listbox')
 menu.setAttribute('aria-label',input.getAttribute('aria-label')||input.labels[0]?.firstChild?.textContent.trim()||'Opciones')
 input.setAttribute('aria-controls',menu.id)
 const dialog=input.closest('dialog')
 if(menu.showPopover)menu.popover='manual'
 ;(dialog||document.body).append(menu)
 let items=[],active=-1,search='',lastKey=0
 const normalize=v=>v.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 function close(){
  if(dismissMenu===close)dismissMenu=null
  if(menu.hidePopover&&menu.matches(':popover-open'))menu.hidePopover()
  menu.hidden=true
  input.setAttribute('aria-expanded','false')
  input.removeAttribute('aria-activedescendant')
  active=-1
  search=''
 }
 close()
 function position(){
  if(menu.hidden)return
  const r=anchor.getBoundingClientRect()
  if(r.bottom<=0||r.top>=innerHeight||!r.width)return close()
  const below=innerHeight-r.bottom-12,above=r.top-12
  const width=Math.min(innerWidth-16,Math.max(r.width,fixed?104:0))
  menu.style.width=width+'px'
  const up=below<Math.min(menu.scrollHeight,220)&&above>below
  Object.assign(menu.style,{left:Math.max(8,Math.min(r.left,innerWidth-width-8))+'px',
   maxHeight:Math.max(0,Math.min(220,up?above:below))+'px',
   top:up?'auto':r.bottom+4+'px',bottom:up?innerHeight-r.top+4+'px':'auto'})
 }
 function choose(option){
  if(input.disabled)return close()
  if(fixed){
   const item=items[option.dataset.index]
   if(!item||item.disabled||!input.contains(item)||item.selected)return close()
   input.selectedIndex=item.index
  }else input.value=option.textContent
  input.focus({preventScroll:true})
  input.dispatchEvent(new Event('input',{bubbles:true}))
  input.dispatchEvent(new Event('change',{bubbles:true}))
  close()
 }
 function highlight(i){
  if(active>=0)menu.children[active].setAttribute('aria-selected','false')
  active=i
  const option=menu.children[i]
  option.setAttribute('aria-selected','true')
  input.setAttribute('aria-activedescendant',option.id)
  if(option.offsetTop<menu.scrollTop)menu.scrollTop=option.offsetTop
  if(option.offsetTop+option.offsetHeight>menu.scrollTop+menu.clientHeight)
   menu.scrollTop=option.offsetTop+option.offsetHeight-menu.clientHeight
 }
 function render(filter=false){
  close()
  if(input.disabled)return
  if(dismissMenu)dismissMenu()
  if(fixed)items=Array.from(input.options).filter(o=>!o.hidden&&!o.disabled)
  const query=filter?normalize(input.value.trim()):''
  const results=query?items.filter(v=>normalize(v).includes(query)):items
  if(!results.length||query&&items.includes(input.value))return
  menu.replaceChildren(...results.map((item,i)=>{
   const option=document.createElement('div')
   option.setAttribute('role','option')
   option.id=menu.id+'-'+i
   option.dataset.index=i
   option.textContent=fixed?item.label:item
   option.setAttribute('aria-selected','false')
   option.onclick=()=>choose(option)
   return option
  }))
  dismissMenu=close
  menu.hidden=false
  menu.showPopover?.()
  input.setAttribute('aria-expanded','true')
  menu.scrollTop=0
  position()
  const selected=fixed?items.findIndex(o=>o.selected):-1
  if(selected>=0&&!menu.hidden)highlight(selected)
 }
 menu.onmousedown=e=>e.preventDefault()
 if(fixed){
  // Conservar el select como fuente de valores, validación y restablecimiento.
  input.addEventListener('mousedown',e=>{if(e.button===0){e.preventDefault();input.focus({preventScroll:true})}})
  input.addEventListener('click',e=>{
   e.preventDefault()
   input.focus({preventScroll:true})
   if(menu.hidden)render()
   else close()
  })
  new MutationObserver(()=>{if(!menu.hidden)render()}).observe(input,{childList:true,attributes:true,attributeFilter:['disabled']})
 }else{
  input.addEventListener('click',e=>{
   if(!menu.hidden&&e.clientX>=input.getBoundingClientRect().right-32)close()
   else render()
  })
  input.addEventListener('input',()=>render(true))
 }
 input.addEventListener('blur',close)
 input.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!menu.hidden){e.preventDefault();close();return}
  if(fixed&&['Enter',' ','F4'].includes(e.key)){
   e.preventDefault()
   if(menu.hidden)render()
   else if(active>=0)choose(menu.children[active])
   return
  }
  if(e.key==='Enter'&&!menu.hidden&&active>=0){e.preventDefault();choose(menu.children[active]);return}
  if(fixed&&e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
   e.preventDefault()
   if(menu.hidden)render()
   search=(Date.now()-lastKey<850?search:'')+normalize(e.key)
   lastKey=Date.now()
   const i=items.findIndex(o=>normalize(o.label).startsWith(search))
   if(i>=0)highlight(i)
   return
  }
  if(!['ArrowDown','ArrowUp'].includes(e.key)&&!(fixed&&['Home','End'].includes(e.key)))return
  if(menu.hidden)render()
  if(menu.hidden)return
  e.preventDefault()
  const n=menu.children.length
  if(e.key==='Home')highlight(0)
  else if(e.key==='End')highlight(n-1)
  else highlight(e.key==='ArrowDown'?(active+1)%n:active<=0?n-1:active-1)
 })
 const scroll=e=>{if(!menu.hidden&&e.target!==menu)position()}
 window.addEventListener('resize',position)
 window.addEventListener('scroll',scroll,true)
 if(dialog)dialog.addEventListener('close',()=>{
  close()
  menu.remove()
  window.removeEventListener('resize',position)
  window.removeEventListener('scroll',scroll,true)
 },{once:true})
 return names=>{
  items=[...new Set(names)]
  box.classList.toggle('withChoices',!!items.length)
  if(!menu.hidden)render(true)
 }
}
document.querySelectorAll('select').forEach(suggestionMenu)
