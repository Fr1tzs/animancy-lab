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
  function show(id:ToolId) {
    selection.hidden = id!=='select'
    for(const entry of entries){
      const active = entry.tool.id===id
      entry.button.setAttribute('aria-pressed',String(active))
      if(active)hint.textContent = entry.tool.label+'  —  '+entry.tool.hint
    }
  }
  function shortcut(key:string){
    const tool = tools.find(item=>item.key===key.toLowerCase())
    if(tool)choose(tool.id)
  }
  return {show,shortcut}
}
