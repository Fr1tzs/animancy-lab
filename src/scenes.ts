import {editFrame,type State,type Project} from './project.ts'
import type {Preferences} from './platform.ts'

export function sceneRanges(p:Project){
  const ranges:{name:string,start:number,end:number}[]=[]
  p.frames.forEach((f,i)=>{
    const name=f.scene||'Scene 1'
    if(ranges.at(-1)?.name!==name)ranges.push({name,start:i,end:i})
    else ranges.at(-1)!.end=i
  })
  return ranges
}

export function newScene(s:State){
  if(s.project.frames.length>=1000)return s
  const ranges=sceneRanges(s.project)
  let id=2
  while(ranges.some(r=>r.name==='Scene '+id))id++
  const next=editFrame({...s,frame:s.project.frames.length-1},'blank')
  next.project.frames[next.frame].scene='Scene '+id
  return next
}

export function splitDrawing(s:State){
  const f=s.project.frames[s.frame]
  if(f.hold<2||s.project.frames.length>=1000)return s
  const half=Math.floor(f.hold/2)
  const frames=s.project.frames.slice()
  const {key,stageKey,tag,note,...tail}=f
  frames.splice(s.frame,1,{...f,hold:half},{...tail,hold:f.hold-half})
  return {...s,frame:s.frame+1,project:{...s.project,frames}}
}

export function setupScenes(current:()=>State,commit:(s:State)=>void,select:(i:number)=>void,prefs:Preferences){
  const dialog=document.createElement('dialog')
  dialog.innerHTML=`<h2>Scenes and timing</h2>
    <div class="sceneSettings">
      <button id="addScene">New scene at end</button>
      <label>Frame tag <input id="frameTag" maxlength="24" placeholder="e.g. Contact"></label>
      <button id="splitDrawing" title="Split a held drawing into two shorter holds">Split hold in two</button>
      <label><input type="checkbox" id="loopPlay"> Loop playback</label>
      <label>Timeline zoom <input id="stripZoom" type="range" min="85" max="220"></label>
      <button id="finishTiming">Done</button>
    </div>`
  document.body.append(dialog)
  const get=(id:string)=>document.getElementById(id) as HTMLInputElement
  const head=document.querySelector<HTMLElement>('.timeline-heading')!
  head.innerHTML='<button id="timingMenu">Timing</button><button id="stageTrack" hidden>3D Set</button><div id="sceneTabs"></div>'
  const tabs=get('sceneTabs'),loop=get('loopPlay'),size=get('stripZoom'),tag=get('frameTag')
  loop.checked=prefs.get('animancy-loop')!=='off'
  loop.onchange=()=>prefs.set('animancy-loop',loop.checked?'on':'off')
  function resize(){
    get('frames').style.setProperty('--film-width',size.value+'px')
    get('frames').classList.add('resized')
    prefs.set('animancy-strip',size.value)
    document.querySelector('#frames [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})
    // The playhead may already be in view, so no native scroll event fires.
    get('frames').dispatchEvent(new Event('scroll'))
  }
  size.value=prefs.get('animancy-strip')??'110'
  if(prefs.get('animancy-strip'))resize()
  size.oninput=resize
  get('timingMenu').onclick=()=>get('scenes').click()
  get('scenes').onclick=()=>{
    const {project,frame}=current()
    tag.value=project.frames[frame].tag??''
    get('addScene').disabled=project.frames.length>=1000
    get('splitDrawing').disabled=project.frames[frame].hold<2||get('addScene').disabled
    dialog.showModal()
  }
  get('finishTiming').onclick=()=>dialog.close()
  tag.onchange=()=>{
    const s=current(),frames=s.project.frames.slice()
    frames[s.frame]={...frames[s.frame],tag:tag.value.trim()}
    commit({...s,project:{...s.project,frames}})
  }
  get('splitDrawing').onclick=()=>{dialog.close();commit(splitDrawing(current()))}
  get('addScene').onclick=()=>{dialog.close();commit(newScene(current()))}
  // Keep tabs out of the pen hot path. Only rebuild when scene boundaries change.
  let signature='',source:Project['frames']|undefined,ranges:ReturnType<typeof sceneRanges>=[]
  function position({project,frame}:State){
    if(source!==project.frames){
      source=project.frames
      ranges=sceneRanges(project)
      const next=JSON.stringify(ranges.map(r=>[r.name,r.start]))
      if(next!==signature){
        signature=next
        tabs.replaceChildren(...ranges.map(r=>{
          const button=document.createElement('button')
          button.textContent=r.name
          button.onclick=()=>select(r.start)
          return button
        }))
      }
    }
    ranges.forEach((r,i)=>tabs.children[i].setAttribute('aria-pressed',String(frame>=r.start&&frame<=r.end)))
  }
  return {position,loop:()=>loop.checked}
}
