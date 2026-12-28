import type {Layer,State} from './project.ts'
import type {Preferences} from './platform.ts'

export function matchCommand(query:string,label:string){
  const words=query.trim().toLowerCase().split(/\s+/)
  return words.every(word=>label.toLowerCase().includes(word))
}

export function updateLayer(s:State,patch:Partial<Layer>):State{
  const layers=s.project.layers.slice()
  layers[s.layer]={...layers[s.layer],...patch}
  return {...s,project:{...s.project,layers}}
}

export function setupStudio(current:()=>State,commit:(s:State)=>void,prefs:Preferences){
  const byId=(id:string)=>document.getElementById(id)!
  const press=(id:string)=>byId(id).click()
  const input=(id:string)=>byId(id) as HTMLInputElement
  const layer=document.createElement('dialog')
  layer.id='layerPanel'
  layer.innerHTML=`<h2>Layer settings</h2>
    <form method="dialog">
      <label>Folder <input id="folderName" maxlength="32" placeholder="Group name"></label>
      <label><input type="checkbox" id="lockLayer"> Lock layer</label>
      <button type="button" id="folderVisibility">Hide folder</button>
      <label>Blend <select id="layerBlend"><option value="normal">Normal</option><option value="multiply">Multiply</option><option value="screen">Screen</option><option value="overlay">Overlay</option></select></label>
      <label><input type="checkbox" id="alphaLock"> Lock transparency</label>
      <label><input type="checkbox" id="clipBelow"> Clip to layer below</label>
      <button>Done</button>
    </form>`
  document.body.append(layer)
  const blend=byId('layerBlend') as HTMLSelectElement
  byId('layerSettings').onclick=()=>{
    const state=current(),l=state.project.layers[state.layer]
    layer.querySelector('h2')!.textContent=l.name+' settings'
    input('folderName').value=l.folder??''
    input('lockLayer').checked=!!l.locked
    input('folderVisibility').disabled=!l.folder
    byId('folderVisibility').textContent=l.visible?'Hide folder':'Show folder'
    blend.value=l.blend??'normal'
    input('alphaLock').checked=!!l.alphaLock
    input('clipBelow').disabled=state.layer===0
    input('clipBelow').checked=!!l.clipBelow&&state.layer!==0
    layer.showModal()
  }
  byId('folderVisibility').onclick=()=>{
    const s=current(),active=s.project.layers[s.layer]
    const layers=s.project.layers.map(l=>l.folder===active.folder?{...l,visible:!active.visible}:l)
    commit({...s,project:{...s.project,layers}})
    layer.close()
  }
  layer.onchange=()=>{
    const folder=input('folderName').value.trim()
    input('folderVisibility').disabled=!folder
    commit(updateLayer(current(),{
    folder,locked:input('lockLayer').checked,
    blend:blend.value as Layer['blend'],alphaLock:input('alphaLock').checked,clipBelow:input('clipBelow').checked
    }))
  }
  const layerTitle=document.querySelector<HTMLElement>('.layer-heading strong')!
  const settings=document.createElement('button')
  settings.id='editLayer'
  settings.title='Layer settings'
  settings.innerHTML=layerTitle.innerHTML
  settings.onclick=()=>press('layerSettings')
  layerTitle.replaceWith(settings)

  const mode=byId('inkMode') as HTMLSelectElement
  const brush=()=>document.querySelector<HTMLButtonElement>('#brushStyles button[aria-pressed=true]')!
  const modeKey=()=> 'animancy-mode-'+brush().value
  mode.onchange=()=>prefs.set(modeKey(),mode.value)
  function show(tool:string){
    byId('brushMode').hidden=tool!=='brush'
    if(tool==='brush')mode.value=prefs.get(modeKey())==='Behind'?'Behind':'Normal'
  }
  // Help, tool search and the home shortcut share one index. Every entry
  // delegates to the actual control, so keyboard and touch stay in sync.
  const home=document.createElement('dialog')
  home.id='studioHome'
  home.innerHTML=`<h2>Tools &amp; help</h2>
    <form method="dialog"><input type="search" id="findTool" placeholder="Find a tool or action" aria-label="Search tools" autofocus>
    <button>Close</button></form>
    <p>Pick a tool, then adjust its settings above the drawing. Press Space and drag to pan. Use Ctrl or Cmd with Z to undo.</p>
    <div id="commands"></div>`
  document.body.append(home)
  const search=input('findTool')
  const homeButton=document.createElement('button')
  homeButton.id='help'
  homeButton.textContent='Tools & help'
  homeButton.title='Home, favorites and shortcuts (F1)'
  byId('menus').insertBefore(homeButton,byId('selectionActions'))
  function list(){
    const results=byId('commands')
    results.replaceChildren()
    function add(label:string,run:()=>void){
      if(!matchCommand(search.value,label))return
      const button=document.createElement('button')
      button.textContent=label
      button.onclick=()=>{home.close();run()}
      results.append(button)
    }
    for(const style of ['round','ink','marker']){
      const saved=prefs.get('animancy-favorite-'+style)
      if(!saved)continue
      const [size,opacity,paint,steady]=saved.split(',')
      add('★ '+style+' · '+size+' px · '+opacity+'%',()=>{
        document.querySelector<HTMLButtonElement>('#brushStyles button[value='+style+']')!.click()
        for(const [id,value] of [['size',size],['opacity',opacity],['inkMode',paint],['brushSteady',steady]]){
          const control=input(id)
          control.value=value
          control.dispatchEvent(new Event('input'))
          control.dispatchEvent(new Event('change'))
        }
      })
    }
    for(const tool of document.querySelectorAll<HTMLButtonElement>('#toolGrid button')){
      add(tool.title+' — '+tool.dataset.hint,()=>tool.click())
    }
    for(const cmd of document.querySelectorAll<HTMLButtonElement>('#menus > div button')){
      add(cmd.innerText.trim()||cmd.textContent!,()=>cmd.click())
    }
    if(!results.childElementCount)results.textContent='No matching tools. Try a shorter name.'
  }
  search.oninput=list
  homeButton.onclick=()=>{search.value='';list();home.showModal()}
  byId('favorite').onclick=()=>{
    prefs.set('animancy-favorite-'+brush().value,[input('size').value,input('opacity').value,mode.value,input('brushSteady').value].join(','))
    byId('hint').textContent='Favorite saved. Open Tools & help to reuse this brush.'
  }
  return {show,behind:()=>mode.value==='Behind'}
}
