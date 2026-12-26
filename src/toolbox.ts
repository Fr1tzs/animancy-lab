// Add a working tool here to claim a slot, hotkey and status hint together.
const tools = [
  {id:'brush', label:'Brush', key:'b', hint:'Drag to draw with the current color.'},
  {id:'erase', label:'Eraser', key:'e', hint:'Drag to erase on the selected layer.'},
  {id:'select', label:'Select', key:'m', hint:'Drag around artwork on this layer.'},
  {id:'pan', label:'Pan', key:'h', hint:'Drag to move your view. Choose Fit to reset it.'}
] as const

export type ToolId = typeof tools[number]['id']

export function setupToolbox(choose:(id:ToolId)=>void) {
  const grid = document.getElementById('toolGrid')!
  const hint = document.getElementById('hint')!
  const selection = document.getElementById('selectionTools')!
  const entries = tools.map(tool=>{
    const button = document.createElement('button')
    button.id = tool.id
    button.title = tool.label+' ('+tool.key.toUpperCase()+')'
    button.onclick = ()=>choose(tool.id)
    const icon = document.createElement('span')
    icon.className = 'art art-'+tool.id
    icon.setAttribute('aria-hidden','true')
    button.append(icon,tool.label)
    grid.append(button)
    return {tool,button}
  })
  // Slots aren't buttons. They never receive focus, events or artwork.
  for(let slot=entries.length;slot<10;slot++){
    const space = document.createElement('div')
    space.className = 'tool-slot'
    space.setAttribute('aria-hidden','true')
    grid.append(space)
  }
  const trigger=document.getElementById('erase')!
  const menu=document.getElementById('erasers')!
  const pixels=document.getElementById('pixels')!
  const objects=document.getElementById('objects')!
  let whole=false
  trigger.setAttribute('aria-controls',menu.id)
  function closeModes(){
    menu.hidden=true
    trigger.setAttribute('aria-expanded','false')
  }
  closeModes()
  function openModes(){
    choose('erase')
    const r=trigger.getBoundingClientRect()
    menu.hidden=false
    menu.style.left=Math.min(r.right+4,innerWidth-menu.offsetWidth-4)+'px'
    menu.style.top=Math.min(r.top,innerHeight-menu.offsetHeight-4)+'px'
    trigger.setAttribute('aria-expanded','true')
    ;(whole?objects:pixels).focus({preventScroll:true})
  }
  trigger.onclick=()=>menu.hidden?openModes():closeModes()
  trigger.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();openModes()}}
  trigger.oncontextmenu=e=>{e.preventDefault();openModes()}
  for(const option of [pixels,objects])option.onclick=()=>{
    whole=option===objects
    pixels.setAttribute('aria-pressed',String(!whole))
    objects.setAttribute('aria-pressed',String(whole))
    choose('erase')
    trigger.focus({preventScroll:true})
  }
  // Outside taps dismiss the panel without swallowing the first drawing event.
  document.addEventListener('pointerdown',e=>{
    const target=e.target as Node
    if(!menu.contains(target)&&!trigger.contains(target))closeModes()
  },true)
  document.addEventListener('keydown',e=>{
    if(menu.hidden||e.key!=='Escape')return
    closeModes()
    trigger.focus({preventScroll:true})
  })
  window.addEventListener('resize',closeModes)
  function show(id:ToolId) {
    closeModes()
    document.getElementById('objectHint')!.hidden=id!=='erase'||!whole
    selection.hidden = id!=='select'
    for(const entry of entries){
      const active = entry.tool.id===id
      entry.button.setAttribute('aria-pressed',String(active))
      if(active)hint.textContent = id==='erase'&&whole?'Object eraser - Drag over strokes to remove them.': entry.tool.label+'  —  '+entry.tool.hint
    }
  }
  function shortcut(key:string){
    const tool = tools.find(item=>item.key===key.toLowerCase())
    if(tool)choose(tool.id)
  }
  return {show,shortcut,whole:()=>whole}
}
