// Menu entries delegate to existing controls, including their disabled state.
// Menu-only commands get their own buttons so they share the same click API.
type Item = [target:string, label:string, shortcut?:string]
type Menu = [name:string, items:(Item|null)[]]
const menus: Menu[] = [
  ['File', [
    ['newProject','New project\u2026'], ['open','Open project…','Ctrl+O'], ['save','Save project…','Ctrl+S'],
    ['importPsd','Import Photoshop file…'], ['recover','Recover project…'], null, ['png','Export current frame as PNG']
  ]],
  ['Edit', [
    ['undo','Undo','Ctrl+Z'], ['redo','Redo','Ctrl+Shift+Z'], null,
    ['copyArt','Copy selection','Ctrl+C'],['deleteArea','Delete selection','Del'], ['pasteArt','Paste','Ctrl+V'], ['clearBox','Deselect','Esc']
  ]],
  ['View', [
    ['penOptions','Pen and touch…'], null, ['more','Zoom in'], ['less','Zoom out'], ['fit','Reset view'], null,
    ['guides','Drawing guides…'], ['flipView','Flip view horizontally'], ['layerSettings','Layer settings…'], ['rotate','Rotate view 15°']
  ]],
  ['Animation', [
    ['openStage','3D Set…'],['scenes','Scenes and timing…'],['shot','Camera and keys…'],['audio','Sound and recording…'],null,
    ['play','Play / Stop'], ['onion','Toggle onion skin'], null, ['blank','Add frame'],
    ['copy','Duplicate frame'], ['remove','Delete frame'], null,
    ['addLayer','Add layer'], ['removeLayer','Delete selected layer']
  ]],
  ['Studio', [
    ['effects','Effects & line wobble'], ['brushMaker','Brush maker'], ['references','Reference board'], null,
    ['stickers','Sticker book'], ['soundboard','Soundboard'], null, ['storyboard','Storyboard'],
    ['gifMaker','GIF maker'], ['flipbook','Flipbook'], ['replay','Process replay']
  ]],
  ['Colors', [['paletteIcon','Edit colors…']]]
]

export function setupMenus(){
  const bar = document.getElementById('menus')!
  const panes = menus.map(([name,items])=>{
    const trigger = document.createElement('button')
    trigger.textContent = name
    trigger.setAttribute('aria-expanded','false')
    const list = document.createElement('div')
    list.id = 'commands-'+name
    trigger.setAttribute('aria-controls',list.id)
    list.hidden = true
    const commands = items.flatMap(item=>{
      if(!item){list.append(document.createElement('hr'));return []}
      const [id,label,shortcut] = item
      const cmd = document.createElement('button')
      cmd.textContent = label
      if(shortcut){
        const key = document.createElement('kbd')
        key.textContent = shortcut
        cmd.append(key)
      }
      const direct = name==='Studio'||['openStage','shot','audio','scenes','importPsd','guides','flipView','layerSettings'].includes(id)||id==='newProject'||id==='penOptions'||id==='recover'||id==='open'||id==='png'||id==='rotate'
      if(direct)cmd.id = id
      const target = direct?cmd:document.getElementById(id) as HTMLButtonElement
      if(!target)throw Error('Menu target is missing: '+id)
      cmd.addEventListener('click',()=>{
        closeMenus()
        trigger.focus()
        if(!direct)target.click()
      })
      list.append(cmd)
      return [{cmd,target}]
    })
    bar.append(trigger,list)
    return {trigger,list,commands}
  })
  function closeMenus(){
    for(const {trigger,list} of panes){
      list.hidden = true
      trigger.setAttribute('aria-expanded','false')
    }
  }
  function openMenu(index:number,focus=false){
    closeMenus()
    const {trigger,list,commands} = panes[index]
    for(const {cmd,target} of commands)cmd.disabled = target.disabled
    list.hidden = false
    trigger.setAttribute('aria-expanded','true')
    list.style.left = Math.max(3,Math.min(trigger.offsetLeft,bar.clientWidth-list.offsetWidth-3))+'px'
    if(focus)commands.find(c=>!c.cmd.disabled)?.cmd.focus()
  }
  panes.forEach(({trigger,list},index)=>{
    trigger.onclick = ()=>list.hidden?openMenu(index):closeMenus()
    trigger.onpointerenter = e=>{
      if(e.pointerType==='mouse'&&list.hidden&&panes.some(p=>!p.list.hidden))openMenu(index)
    }
  })
  document.addEventListener('pointerdown',e=>{if(!bar.contains(e.target as Node))closeMenus()})
  bar.addEventListener('focusout',e=>{if(e.relatedTarget&&!bar.contains(e.relatedTarget as Node))closeMenus()})
  window.addEventListener('blur',closeMenus)
  window.addEventListener('resize',closeMenus)
  bar.onkeydown = e=>{
    if(e.ctrlKey||e.metaKey){closeMenus();return}
    const index=panes.findIndex(p=>!p.list.hidden)
    if(index<0){
      const focused = panes.findIndex(p=>p.trigger===e.target)
      if(e.key!=='ArrowDown'||focused<0)return
      e.preventDefault()
      openMenu(focused,true)
      e.stopPropagation()
      return
    }
    const {trigger,commands}=panes[index]
    e.stopPropagation()
    if(e.key==='Escape'){closeMenus();trigger.focus();return}
    if(!e.key.startsWith('Arrow'))return
    e.preventDefault()
    const delta=e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      openMenu((index+delta+panes.length)%panes.length,true)
    }else{
      const buttons=commands.map(c=>c.cmd).filter(b=>!b.disabled)
      const i=buttons.findIndex(b=>b===e.target)
      buttons[i<0?0:(i+delta+buttons.length)%buttons.length]?.focus()
    }
  }
}
