// Add a working tool here to claim a slot, hotkey and status hint together.
const tools = [
  {id:'brush', label:'Brush', key:'b', hint:'Drag to draw with the current color.'},
  {id:'erase', label:'Eraser', key:'e', hint:'Drag to erase on the selected layer.'},
  {id:'select', label:'Select', key:'m', hint:'Drag around artwork on this layer.'},
  {id:'pan', label:'Pan', key:'h', hint:'Drag to move your view. Choose Fit to reset it.'}
] as const

export type ToolId = typeof tools[number]['id']

// Shared sliders display one tool at a time. Keep preferences outside artwork and undo.
function bindToolSlider(input:HTMLInputElement){
  const key=(tool:string)=>'animancy-'+tool+'-'+input.id+'-v1'
  function read(tool:string){
    try{
      const value=Number(localStorage.getItem(key(tool)))
      if(Number.isInteger(value)&&value>=+input.min&&value<=+input.max)return String(value)
    }catch{/* Storage may be unavailable. */}
    return input.defaultValue
  }
  const values={brush:read('brush'),erase:read('erase')}
  let active:'brush'|'erase'='brush'
  input.addEventListener('input',()=>{values[active]=input.value})
  // Write once at the end of a drag to keep slider movement responsive.
  input.addEventListener('change',()=>{
    try{localStorage.setItem(key(active),values[active])}catch{/* Keep the in-memory values. */}
  })
  return (id:ToolId,whole:boolean)=>{
    input.disabled=id!=='brush'&&(id!=='erase'||whole)
    if(id==='brush'||id==='erase'){
      active=id
      input.value=values[id]
    }
  }
}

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
  // The mode is a browser preference, independent of project history and tool switches.
  const modes=document.getElementById('erasers')!
  const pixels=document.getElementById('pixels')!
  const objects=document.getElementById('objects')!
  const size=document.getElementById('size') as HTMLInputElement
  const opacity=document.getElementById('opacity') as HTMLInputElement
  const sliders=[size,opacity].map(bindToolSlider)
  const key='animancy-eraser-v1'
  let whole=false
  try{whole=localStorage.getItem(key)==='object'}catch{/* Storage may be unavailable. */}
  for(const option of [pixels,objects])option.onclick=()=>{
    whole=option===objects
    try{localStorage.setItem(key,whole?'object':'pixel')}catch{/* Retain this session's choice. */}
    choose('erase')
  }
  function show(id:ToolId) {
    modes.hidden=id!=='erase'
    pixels.setAttribute('aria-pressed',String(!whole))
    objects.setAttribute('aria-pressed',String(whole))
    for(const showSlider of sliders)showSlider(id,whole)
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
