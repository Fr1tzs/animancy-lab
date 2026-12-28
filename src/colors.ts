import type {Preferences} from './platform.ts'
// Toolbar swatches and an HSV editor share a single committed ink value.
// Dialog edits are previews until the artist confirms them.
const inkSwatches = [
  ['Ink', '121212'],
  ['White', 'ffffff'],
  ['Gray', '808080'],
  ['Red', 'ed4338'],
  ['Orange', 'ff912c'],
  ['Yellow', 'ffd324'],
  ['Green', '39b95b'],
  ['Teal', '14b5ae'],
  ['Sky', '49b9f6'],
  ['Blue', '2453dd'],
  ['Violet', '9557d5'],
  ['Pink', 'f378a4']
]

type InkHSV = { hue:number, saturation:number, brightness:number }

export function inkToHSV(hex:string, fallbackHue:number):InkHSV {
  const [r,g,b] = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
  const v = Math.max(r,g,b), delta = v-Math.min(r,g,b)
  let hue = fallbackHue
  if (delta) {
    const sector = v===r ? (g-b)/delta : v===g ? (b-r)/delta+2 : (r-g)/delta+4
    hue = (sector*60+360)%360
  }
  return {hue,saturation:v ? delta/v : 0,brightness:v}
}

export function inkToHex({hue,saturation,brightness}:InkHSV) {
  const component = (offset:number) => {
    const k = (offset+hue/60)%6
    const value = brightness*(1-saturation*Math.max(0,Math.min(k,4-k,1)))
    return Math.round(value*255).toString(16).padStart(2,'0')
  }
  return '#'+component(5)+component(3)+component(1)
}

function inkButton(name:string, hex:string, select:()=>void) {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'ink-swatch'
  b.title = name+' '+hex.toUpperCase()
  b.setAttribute('aria-label',b.title)
  b.style.backgroundColor = hex
  b.onclick = select
  return b
}

// Keep the original favorites key so an upgrade never discards existing
// swatches. Each named palette uses its own key to isolate edits across tabs.
export function colorPalettes(preferences:Preferences){
  const root='animancy-palettes-v1'
  const favorite='Favorites'
  const names=new Set<string>([favorite])
  const local=new Map<string,string>()
  const read=(key:string)=>local.get(key)??preferences.get(key)??''
  function write(key:string,value:string){
    preferences.set(key,value)
    if(preferences.get(key)===value)local.delete(key)
    else local.set(key,value)
  }
  function refresh(){
    const stored=read(root)
    names.clear()
    names.add(favorite)
    try{
      const records=JSON.parse(stored)
      if(Array.isArray(records))for(const name of records){
        if(typeof name==='string'&&name.trim()&&name.length<=32)names.add(name)
      }
    }catch{/* A missing or damaged index must not hide Favorites. */}
  }
  refresh()
  let current=read(root+'-current')
  function reload(){
    refresh()
    if(!names.has(current))current=favorite
  }
  reload()
  function select(name:string){
    current=names.has(name)?name:favorite
    write(root+'-current',current)
  }
  const key=()=>current===favorite?'animancy-saved-colors-v1':root+'-colors-'+current
  function colors(){
    return new Set(read(key()).split(',').filter(value=>/^#[0-9a-f]{6}$/.test(value)))
  }
  return {
    names,colors,select,reload,
    get current(){return current},
    get custom(){return current!==favorite},
    get temporary(){return local.size>0},
    add(input:string){
      refresh()
      const name=input.trim()
      if(!name||name.length>32||[...names].some(item=>item.toLowerCase()===name.toLowerCase()))return false
      names.add(name)
      write(root,JSON.stringify([...names]))
      select(name)
      return true
    },
    remove(){
      if(current===favorite)return
      refresh()
      names.delete(current)
      write(root,JSON.stringify([...names]))
      write(key(),'')
      select(favorite)
    },
    update(value:string,removing:boolean){
      // A palette deleted in another tab must not redirect an edit to Favorites.
      const before=current
      reload()
      if(before!==current||!/^#[0-9a-f]{6}$/.test(value))return false
      const set=colors()
      if(removing)set.delete(value)
      else set.add(value)
      write(key(),[...set].join(','))
      return true
    }
  }
}

export function setupColors(preferences:Preferences,onPick:()=>void) {
  let ink = '#'+inkSwatches[0][1]
  const palette = document.querySelector<HTMLElement>('#palette')!
  palette.innerHTML = `
    <button type="button" class="ink-current"></button>
    <div class="ink-grid" role="group" aria-label="Ink colors"></div>`
  const current = palette.querySelector<HTMLButtonElement>('.ink-current')!
  const grid = palette.querySelector<HTMLElement>('.ink-grid')!
  let history:string[] = []

  const swatches:HTMLButtonElement[] = []
  function showInk() {
    current.style.backgroundColor = ink
    current.title = 'Edit current color '+ink.toUpperCase()
    current.setAttribute('aria-label',current.title)
    const active = inkSwatches.findIndex(([,value])=>'#'+value===ink)
    swatches.forEach((button,i)=>{
      button.setAttribute('aria-pressed',String(i===active))
      button.tabIndex = i===Math.max(0,active) ? 0 : -1
    })
  }
  function applyInk(hex:string) {
    history = [...new Set([hex,ink,...history])].slice(0,10)
    ink = hex
    showInk()
    onPick()
  }
  for (const [name,value] of inkSwatches) {
    swatches.push(inkButton(name,'#'+value,()=>applyInk('#'+value)))
  }
  grid.append(...swatches)
  // One tab stop for the grid. Arrows explore colors, Space or Enter applies one.
  grid.onkeydown = event=>{
    const index = swatches.indexOf(event.target as HTMLButtonElement)
    if (index<0) return
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length
    const steps:Record<string,number> = {ArrowLeft:-1,ArrowRight:1,ArrowDown:columns,ArrowUp:-columns}
    if (!(event.key in steps)) return
    event.preventDefault()
    event.stopPropagation()
    const next = swatches[index+steps[event.key]]
    if (!next) return
    swatches[index].tabIndex = -1
    next.tabIndex = 0
    next.focus()
  }
  showInk()

  const dialog = document.createElement('dialog')
  dialog.id = 'colorDialog'
  dialog.setAttribute('aria-labelledby','inkTitle')
  dialog.innerHTML = `
    <h2 id="inkTitle">Edit colors</h2>
    <form>
      <div class="ink-plane" title="Saturation and brightness"><i></i></div>
      <div class="ink-hue"><input type="range" min="0" max="360" aria-label="Hue"></div>
      <div class="ink-values">
        <label>Hue° <input type="number" min="0" max="360" required></label>
        <label>Saturation % <input type="number" min="0" max="100" required></label>
        <label>Brightness % <input type="number" min="0" max="100" required></label>
      </div>
      <div class="ink-compare">
        <label>Hex <input class="ink-hex" type="text" required maxlength="7"
          autocomplete="off" spellcheck="false" pattern="#?[A-Fa-f0-9]{6}" title="Six hex digits, e.g. #2877F0"></label>
        <span>Current<i class="ink-old"></i></span>
        <span>New<i class="ink-new"></i></span>
      </div>
      <div class="ink-palettes">
        <select id="paletteList" aria-label="Saved palette"></select>
        <button type="button" id="newPalette">New</button>
        <button type="button" id="deletePalette">Delete</button>
      </div>
      <div class="ink-palettes" hidden>
        <input type="text" id="paletteName" aria-label="Palette name" maxlength="32" placeholder="Palette name">
        <button type="button" id="createPalette">Create</button>
        <button type="button" id="cancelPalette">Back</button>
      </div>
      <div class="ink-saved">
        <div>Saved colors <button type="button" id="saveColor">Save color</button>
          <button type="button" id="removeColor">Remove</button></div>
        <div role="group" aria-label="Saved colors"></div>
        <small role="status"></small>
      </div>
      <div class="ink-recent" hidden>Recent colors<div role="group" aria-label="Recent colors"></div></div>
      <div class="ink-actions">
        <button type="submit">OK</button>
        <button type="button">Cancel</button>
      </div>
    </form>`
  document.body.append(dialog)
  const plane = dialog.querySelector<HTMLElement>('.ink-plane')!
  const marker = plane.querySelector('i')!
  const hueSlider = dialog.querySelector<HTMLInputElement>('input[type=range]')!
  const hex = dialog.querySelector<HTMLInputElement>('.ink-hex')!
  const [h,s,v] = dialog.querySelectorAll<HTMLInputElement>('input[type=number]')
  const oldColor = dialog.querySelector<HTMLElement>('.ink-old')!
  const newColor = dialog.querySelector<HTMLElement>('.ink-new')!
  const recent = dialog.querySelector<HTMLElement>('.ink-recent')!
  const savedGrid=dialog.querySelector<HTMLElement>('.ink-saved [role=group]')!
  const saveColor=dialog.querySelector<HTMLButtonElement>('#saveColor')!
  const removeColor=dialog.querySelector<HTMLButtonElement>('#removeColor')!
  const notice=dialog.querySelector<HTMLElement>('.ink-saved small')!
  const palettes=colorPalettes(preferences)
  const paletteList=dialog.querySelector<HTMLSelectElement>('#paletteList')!
  const paletteName=dialog.querySelector<HTMLInputElement>('#paletteName')!
  const deletePalette=dialog.querySelector<HTMLButtonElement>('#deletePalette')!
  const createPalette=dialog.querySelector<HTMLButtonElement>('#createPalette')!
  const savedButtons=new Map<string,HTMLButtonElement>()
  let marked:HTMLButtonElement|undefined
  function drawSaved(){
    paletteList.replaceChildren(...Array.from(palettes.names,name=>new Option(name,name)))
    paletteList.value=palettes.current
    deletePalette.hidden=!palettes.custom
    notice.textContent=palettes.temporary?'Storage unavailable. Changes apply to this tab only.':''
    savedButtons.clear()
    for(const value of palettes.colors()){
      const button=inkButton('Saved',value,()=>{hsv=inkToHSV(value,hsv.hue);previewInk()})
      savedButtons.set(value,button)
    }
    savedGrid.replaceChildren(...savedButtons.values())
  }
  function naming(open:boolean){
    paletteList.parentElement!.hidden=open
    paletteName.parentElement!.hidden=!open
    paletteName.value=''
    if(open)paletteName.focus()
    else{drawSaved();previewInk()}
  }
  dialog.querySelector<HTMLButtonElement>('#newPalette')!.onclick=()=>naming(true)
  dialog.querySelector<HTMLButtonElement>('#cancelPalette')!.onclick=()=>naming(false)
  paletteName.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();createPalette.click()}
    if(e.key==='Escape'){e.preventDefault();naming(false)}
  }
  createPalette.onclick=()=>{
    if(!palettes.add(paletteName.value)){
      notice.textContent='Choose a unique palette name.'
      paletteName.focus()
      return
    }
    naming(false)
  }
  deletePalette.onclick=()=>{
    if(!confirm('Delete the palette “'+palettes.current+'” and its saved colors?'))return
    palettes.remove()
    naming(false)
  }
  paletteList.onchange=()=>{
    palettes.select(paletteList.value)
    drawSaved()
    previewInk()
  }
  // Saving a favorite is explicit. Cancel only discards the pending ink change.
  saveColor.onclick=()=>changeSaved(false)
  removeColor.onclick=()=>changeSaved(true)
  function changeSaved(removing:boolean){
    if(!dialog.querySelector('form')!.reportValidity())return
    const value=inkToHex(hsv)
    const updated=palettes.update(value,removing)
    drawSaved()
    if(!updated)notice.textContent='The palette changed in another tab. Select a palette and try again.'
    if(!removing)savedGrid.scrollTop=savedGrid.scrollHeight
    previewInk()
  }
  let hsv = inkToHSV(ink,0)
  function previewInk(source?:HTMLInputElement) {
    const value = inkToHex(hsv)
    const button=savedButtons.get(value)
    if(button!==marked){
      marked?.removeAttribute('aria-pressed')
      marked=button
      marked?.setAttribute('aria-pressed','true')
    }
    saveColor.disabled=!!button
    removeColor.disabled=!button
    plane.style.backgroundColor = 'hsl('+hsv.hue+' 100% 50%)'
    marker.style.left = hsv.saturation*100+'%'
    marker.style.top = (1-hsv.brightness)*100+'%'
    newColor.style.backgroundColor = value
    if (source!==hex) hex.value = value.toUpperCase()
    if (source!==h) h.value = String(Math.round(hsv.hue))
    if (source!==s) s.value = String(Math.round(hsv.saturation*100))
    if (source!==v) v.value = String(Math.round(hsv.brightness*100))
    hueSlider.value = h.value
  }
  function openColors() {
    hsv = inkToHSV(ink,hsv.hue)
    oldColor.style.backgroundColor = ink
    palettes.reload()
    naming(false)
    recent.hidden = !history.length
    recent.firstElementChild!.replaceChildren(...history.map(value=>
      inkButton('Recent',value,()=>{hsv=inkToHSV(value,hsv.hue);previewInk()})
    ))
    previewInk()
    dialog.showModal()
  }
  current.onclick = openColors
  document.getElementById('paletteIcon')!.onclick = openColors
  function pickPoint(event:PointerEvent) {
    const r = plane.getBoundingClientRect()
    hsv.saturation = Math.max(0,Math.min(1,(event.clientX-r.left)/r.width))
    hsv.brightness = Math.max(0,Math.min(1,(r.bottom-event.clientY)/r.height))
    previewInk()
  }
  plane.onpointerdown = e=>{
    if (!e.isPrimary||e.button!==0) return
    plane.setPointerCapture(e.pointerId)
    pickPoint(e)
  }
  plane.onpointermove = e=>{ if (plane.hasPointerCapture(e.pointerId)) pickPoint(e) }
  hueSlider.oninput = ()=>{hsv.hue=+hueSlider.value;previewInk()}
  for (const input of [h,s,v]) {
    input.oninput = ()=>{
      if (!input.validity.valid) return
      if (input===h) hsv.hue=+input.value
      if (input===s) hsv.saturation=+input.value/100
      if (input===v) hsv.brightness=+input.value/100
      previewInk(input)
    }
  }
  hex.oninput = ()=>{
    if (!hex.validity.valid) return
    hsv=inkToHSV('#'+hex.value.replace('#',''),hsv.hue)
    previewInk(hex)
  }
  dialog.onkeydown = e=>e.stopPropagation()
  dialog.querySelector('form')!.onsubmit = e=>{
    e.preventDefault()
    dialog.close()
    applyInk(inkToHex(hsv))
  }
  dialog.querySelector<HTMLButtonElement>('.ink-actions button[type=button]')!.onclick = ()=>dialog.close()
  return {applyInk,get value(){ return ink }}
}
