import type {Preferences} from './platform.ts'
import type {BucketOptions} from './bucket.ts'
// Add a working tool here to claim a slot, hotkey and status hint together.
const tools = [
  {id:'brush', label:'Brush', key:'b', hint:'Drag to draw with the current color.'},
  {id:'erase', label:'Eraser', key:'e', hint:'Drag to erase on the selected layer.'},
  {id:'bucket', label:'Bucket', key:'g', hint:'Tap a connected area to fill it on this layer.'},
  {id:'select', label:'Select', key:'m', hint:'Drag around artwork on this layer.'},
  {id:'pan', label:'Pan', key:'h', hint:'Drag to move your view. Choose Fit to reset it.'}
] as const

export type ToolId = typeof tools[number]['id']

// Shared sliders display one tool at a time. Keep preferences outside artwork and undo.
function bindToolSlider(preferences:Preferences,input:HTMLInputElement){
  const key=(tool:string)=>'animancy-'+tool+'-'+input.id+'-v1'
  function read(tool:string){
    const value=Number(preferences.get(key(tool)))
    if(Number.isInteger(value)&&value>=+input.min&&value<=+input.max)return String(value)
    return input.defaultValue
  }
  const values={brush:read('brush'),erase:read('erase')}
  let active:'brush'|'erase'='brush'
  input.addEventListener('input',()=>{values[active]=input.value})
  // Write once at the end of a drag to keep slider movement responsive.
  input.addEventListener('change',()=>{
    preferences.set(key(active),values[active])
  })
  return (id:ToolId,whole:boolean)=>{
    input.disabled=id!=='brush'&&(id!=='erase'||whole)
    if(id==='brush'||id==='erase'){
      active=id
      input.value=values[id]
    }
  }
}

function setupBucket(preferences:Preferences){
  const tolerance=document.getElementById('tolerance') as HTMLInputElement
  const output=document.getElementById('toleranceValue')!
  const key='animancy-bucket-v1-'
  const saved=preferences.get(key+'tolerance')
  if(saved!==null&&/^([0-9]{1,2}|100)$/.test(saved))tolerance.value=saved
  const options:BucketOptions={tolerance:+tolerance.value,gaps:false,visible:false,under:false}
  function update(){
    options.tolerance=+tolerance.value
    output.textContent=tolerance.value+'%'
  }
  update()
  tolerance.oninput=update
  tolerance.onchange=()=>preferences.set(key+'tolerance',tolerance.value)
  for(const id of ['gaps','visible','under'] as const){
    const button=document.getElementById(id)!
    options[id]=preferences.get(key+id)==='true'
    button.setAttribute('aria-pressed',String(options[id]))
    button.onclick=()=>{
      options[id]=!options[id]
      button.setAttribute('aria-pressed',String(options[id]))
      preferences.set(key+id,String(options[id]))
    }
  }
  return options
}

export function setupToolbox(preferences:Preferences,choose:(id:ToolId)=>void,selectionModeChanged:()=>void) {
  const bucket=setupBucket(preferences)
  const bucketOptions=document.getElementById('bucketOptions')!
  const grid = document.getElementById('toolGrid')!
  const hint = document.getElementById('hint')!
  const selection = document.getElementById('selectionTools')!
  const shapeKey='animancy-selection-v1'
  let freehand=preferences.get(shapeKey)==='lasso'
  const rectangle=document.getElementById('rectangle')!
  const lasso=document.getElementById('lasso')!
  for(const option of [rectangle,lasso])option.onclick=()=>{
    if(freehand===(option===lasso))return
    freehand=option===lasso
    preferences.set(shapeKey,option.id)
    selectionModeChanged()
  }
  const entries = tools.map(tool=>{
    const button = document.createElement('button')
    button.id = tool.id
    button.title = (tool.id==='bucket'?'Paint Bucket':tool.label)+' ('+tool.key.toUpperCase()+')'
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
  const sliders=[size,opacity].map(input=>bindToolSlider(preferences,input))
  const key='animancy-eraser-v1'
  let whole=preferences.get(key)==='object'
  for(const option of [pixels,objects])option.onclick=()=>{
    whole=option===objects
    preferences.set(key,whole?'object':'pixel')
    choose('erase')
  }
  function show(id:ToolId) {
    bucketOptions.hidden=id!=='bucket'
    modes.hidden=id!=='erase'
    pixels.setAttribute('aria-pressed',String(!whole))
    objects.setAttribute('aria-pressed',String(whole))
    for(const showSlider of sliders)showSlider(id,whole)
    rectangle.setAttribute('aria-pressed',String(!freehand))
    lasso.setAttribute('aria-pressed',String(freehand))
    selection.hidden = id!=='select'
    for(const entry of entries){
      const active = entry.tool.id===id
      entry.button.setAttribute('aria-pressed',String(active))
      if(active)hint.textContent = id==='erase'&&whole?'Object eraser - Drag over strokes to remove them.': entry.tool.label+'  —  '+entry.tool.hint
    }
    if(id==='select'&&freehand)hint.textContent='Lasso - Trace around artwork and release to close.'
  }
  function shortcut(key:string){
    const tool = tools.find(item=>item.key===key.toLowerCase())
    if(tool)choose(tool.id)
  }
  return {bucket,show,shortcut,freehand:()=>freehand,whole:()=>whole}
}
