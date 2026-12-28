import type {BrushStyle} from './strokes.ts'
import type {Preferences} from './platform.ts'
import type {BucketOptions} from './bucket.ts'
// Add a working tool here to claim a slot, hotkey and status hint together.
const tools = [
  {id:'brush', label:'Brush', key:'b', hint:'Drag to draw with the current color.'},
  {id:'pencil', label:'Blue pencil', key:'p', hint:'Draw roughs below your ink. Use the sketch layer to erase.'},
  {id:'erase', label:'Eraser', key:'e', hint:'Drag to erase on the selected layer.'},
  {id:'bucket', label:'Bucket', key:'g', hint:'Tap a connected area to fill it on this layer.'},
  {id:'blend', label:'Blend', key:'u', hint:'Pull color along the drawing.'},
  {id:'dropper', label:'Eyedropper', key:'i', hint:'Pick a color from visible artwork.'},
  {id:'text', label:'Text', key:'t', hint:'Type a caption, then tap the page.'},
  {id:'shapes', label:'Shapes', key:'s', hint:'Drag to draw a shape.'},
  {id:'stamp', label:'Stamp', key:'d', hint:'Place a preset or your own drawing.'},
  {id:'select', label:'Select', key:'m', hint:'Drag around artwork on this layer.'},
  {id:'magic', label:'Magic Brush', key:'w', hint:'Drag to animate marks across drawings.'},
  {id:'magicStamp', label:'Magic Stamp', key:'a', hint:'Place a sequence of drawings.'},
  {id:'zoom', label:'Zoom', key:'z', hint:'Tap to zoom in. Hold Shift to zoom out.'},
  {id:'pan', label:'Pan', key:'h', hint:'Drag to move your view. Choose Fit to reset it.'}
] as const

export type ToolId = typeof tools[number]['id']

// Shared sliders display one tool at a time. Keep preferences outside artwork and undo.
function bindToolSlider(preferences:Preferences,input:HTMLInputElement){
  const key=(tool:string)=>'animancy-'+tool+'-'+input.id+'-v1'
  function read(tool:string,fallback=input.defaultValue){
    const value=Number(preferences.get(key(tool)))
    if(Number.isInteger(value)&&value>=+input.min&&value<=+input.max)return String(value)
    return fallback
  }
  // The former shared preference seeds each style until it gets its own value.
  // Never write back to it or an untouched brush could change after reload.
  const shared=read('brush')
  const values={
    pencil:read('pencil',input.id==='size'?'6':'45'),round:read('brush-round',shared),ink:read('brush-ink',shared),
    marker:read('brush-marker',shared),erase:read('erase')
  }
  let active:BrushStyle|'erase'|'pencil'='round'
  input.addEventListener('input',()=>{values[active]=input.value})
  // Write once at the end of a drag to keep slider movement responsive.
  input.addEventListener('change',()=>{
    preferences.set(key(active==='erase'||active==='pencil'?active:'brush-'+active),values[active])
  })
  return (id:ToolId,whole:boolean,style:BrushStyle)=>{
    input.disabled=id!=='pencil'&&id!=='brush'&&(id!=='erase'||whole)
    if(id==='brush'||id==='erase'||id==='pencil'){
      active=id==='brush'?style:id
      input.value=values[active]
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

function setupBrush(preferences:Preferences,onChange:()=>void){
  const key='animancy-brush-style-v1'
  const group=document.getElementById('brushStyles')!
  // Inline paths use the button's foreground in both raised and pressed states.
  const icons:Record<BrushStyle,string>={
    round:'<path d="M4 15 Q10 2 18 10 T32 5" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>',
    ink:'<path d="M1 19 C9 18 7 2 17 2 C25 2 23 19 35 4 C24 26 19 8 14 10 C9 11 8 20 1 19Z"/>',
    marker:'<path opacity=".65" d="M2 11 L27 1 L34 9 L9 19Z"/><path d="M8 14 L27 6 L30 10 L11 18Z"/>'
  }
  const choices=[
    ['round','Round','Round tip with pressure-sensitive width'],
    ['ink','Ink','Fine angled nib for thin upstrokes and bold downstrokes'],
    ['marker','Marker','Broad angled tip with translucent, overlapping strokes']
  ] as const
  const saved=preferences.get(key)
  let active:BrushStyle=choices.find(([id])=>id===saved)?.[0]??'round'
  function select(style:BrushStyle){
    active=style
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.value===style))
    preferences.set(key,style)
    onChange()
  }
  const buttons=choices.map(([id,name,description])=>{
    const button=document.createElement('button')
    button.innerHTML=`<svg viewBox="0 0 36 20" fill="currentColor" aria-hidden="true">${icons[id]}</svg><span>${name}</span>`
    button.setAttribute('aria-label',name)
    button.value=id
    button.title=name+' - '+description
    button.setAttribute('aria-pressed',String(id===active))
    button.onclick=()=>select(id)
    return button
  })
  group.append(...buttons)
  return {group,style:()=>active}
}

export function setupToolbox(preferences:Preferences,choose:(id:ToolId)=>void,selectionModeChanged:()=>void) {
  const brush=setupBrush(preferences,()=>choose('brush'))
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
    button.dataset.hint=tool.hint
    button.title = (tool.id==='bucket'?'Paint Bucket':tool.label)+' ('+tool.key.toUpperCase()+')'
    button.onclick = ()=>choose(tool.id)
    const icon = document.createElement('span')
    icon.className = 'art art-'+tool.id
    icon.setAttribute('aria-hidden','true')
    button.setAttribute('aria-label',tool.label)
    if(tool.id==='blend'||tool.id==='dropper'){
      const path=tool.id==='blend'
        ? '<path fill="#d3b698" d="M3 37L7 26 29 4 36 11 14 33Z"/><path fill="#65849c" d="M3 37L7 26 14 33Z"/><path stroke="white" d="M11 26L30 7"/>'
        : '<path fill="#c2edff" d="M3 37L6 29 24 11 29 16 11 34Z"/><path fill="#407bae" d="M18 12L22 8 25 10 31 3 Q39 0 38 9L31 16 33 18 29 22Z"/><path fill="#1685ed" d="M5 35L7 29 14 25 15 28Z"/>'
      icon.innerHTML='<svg viewBox="0 0 40 40" stroke="#34546b" stroke-width="1.5" stroke-linejoin="round">'+path+'</svg>'
    }
    const caption=document.createElement('span')
    caption.className='tool-name'
    caption.textContent=tool.label
    button.append(icon,caption)
    grid.append(button)
    return {tool,button}
  })
  // The mode is a browser preference, independent of project history and tool switches.
  const modes=document.getElementById('erasers')!
  const pixels=document.getElementById('pixels')!
  const objects=document.getElementById('objects')!
  const size=document.getElementById('size') as HTMLInputElement
  const opacity=document.getElementById('opacity') as HTMLInputElement
  const sliders=[size,opacity].map(input=>bindToolSlider(preferences,input))
  const key='animancy-eraser-v1'
  const soft=document.getElementById('soft')!
  let feather=preferences.get(key)==='soft'
  let whole=preferences.get(key)==='object'
  for(const option of [pixels,objects,soft])option.onclick=()=>{
    feather=option===soft
    whole=option===objects
    preferences.set(key,feather?'soft':whole?'object':'pixel')
    choose('erase')
  }
  function show(id:ToolId) {
    brush.group.hidden=id!=='brush'
    bucketOptions.hidden=id!=='bucket'
    modes.hidden=id!=='erase'
    pixels.setAttribute('aria-pressed',String(!whole&&!feather))
    soft.setAttribute('aria-pressed',String(feather))
    document.getElementById('sketchOptions')!.hidden=id!=='pencil'
    objects.setAttribute('aria-pressed',String(whole))
    for(const showSlider of sliders)showSlider(id,whole,brush.style())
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
  return {soft:()=>feather,brush:brush.style,bucket,show,shortcut,freehand:()=>freehand,whole:()=>whole}
}
