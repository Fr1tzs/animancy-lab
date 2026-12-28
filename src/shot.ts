import type {Project,State} from './project.ts'
import {defaultShot,setShotKey,shotAt,shotCurve,shotPose,updateShot,type ShotKey} from './keyframes.ts'
import {stageOutput} from './viewport.ts'
import {raster} from './render.ts'

let shotBuffer:CanvasRenderingContext2D|undefined

// The camera samples a finished frame. Stroke coordinates and the editor's
// pan/zoom never change. As with raster(), copy before yielding to another job.
export function shotRaster(p:Project,i:number,key=shotAt(p,i),preview:boolean|'playback'=false):HTMLCanvasElement{
  const source=stageOutput(p,i,raster(p,i,preview==='playback'),!!preview)
  if(key.x===0&&key.y===0&&key.zoom===100&&key.rotation===0)return source
  const out=shotBuffer??=document.createElement('canvas').getContext('2d')!
  if(out.canvas.width!==p.width||out.canvas.height!==p.height){
    out.canvas.width=p.width
    out.canvas.height=p.height
  }
  const pose=shotPose(p.width,p.height,key)
  out.clearRect(0,0,p.width,p.height)
  out.save()
  out.translate(p.width/2,p.height/2)
  out.scale(pose.scale,pose.scale)
  out.rotate(-pose.angle)
  out.drawImage(source,-pose.cx,-pose.cy)
  out.restore()
  return out.canvas
}

export function setupShot(current:()=>State,commit:(s:State)=>void,paint:()=>void){
  const paper=document.getElementById('paper') as HTMLCanvasElement
  const frame=document.createElement('div')
  frame.id='shotBoundary'
  frame.setAttribute('aria-hidden','true')
  const edge=document.createElement('div')
  frame.append(edge)
  paper.after(frame)
  const back=document.createElement('button')
  back.id='exitShot'
  back.textContent='Return to My View'
  back.hidden=true
  document.querySelector('.workspace')!.append(back)

  const panel=document.createElement('section')
  panel.id='shotControls'
  panel.hidden=true
  panel.setAttribute('aria-labelledby','shotTitle')
  panel.innerHTML=`
    <div><strong id="shotTitle">Camera and keys</strong><button id="closeShot">Done</button></div>
    <div><button id="myView">My View</button><button id="cameraView">Shot Camera</button></div>
    <div><output id="keyLabel"></output><label><input id="autoKey" type="checkbox"> Auto-key</label></div>
    <div><button id="setKey">Add key</button><button id="removeKey">Remove key</button></div>
    <fieldset id="cameraPose"></fieldset>
    <fieldset id="shotEasing">
      <legend>Curve to next key</legend>
      <svg viewBox="0 0 200 50" aria-label="Timing curve" role="img">
        <path stroke="#9ab4c8" stroke-dasharray="3 4" d="M0 50L200 0"/>
        <path id="motionCurve" stroke="#145d8b" stroke-width="3" fill="none"/>
      </svg>
    </fieldset>
    <fieldset id="traceControls">
      <legend>Shift and trace</legend>
      <label>X <input id="traceX" type="number" value="0" step="1"></label>
      <label>Y <input id="traceY" type="number" value="0" step="1"></label>
      <button id="resetTrace">Reset</button>
      <small>Moves onion skins only. Enable Onion skin in My View.</small>
    </fieldset>`
  document.body.append(panel)
  const button=(id:string)=>panel.querySelector<HTMLButtonElement>('#'+id)!
  const input=(id:string)=>panel.querySelector<HTMLInputElement>('#'+id)!
  const pose=panel.querySelector<HTMLFieldSetElement>('#cameraPose')!
  const curve=panel.querySelector<HTMLFieldSetElement>('#shotEasing')!
  const trace=panel.querySelector<HTMLFieldSetElement>('#traceControls')!
  const graph=panel.querySelector('#motionCurve')!
  const auto=input('autoKey')
  let camera=false,playing=false
  const shift={x:0,y:0}
  const ranges:[keyof ShotKey,string,number,number,string][]=[
    ['x','Pan X',-1920,1920,' px'],['y','Pan Y',-1080,1080,' px'],
    ['zoom','Zoom',25,800,'%'],['rotation','Roll',-180,180,'°'],
    ['easeIn','Ease in',0,100,'%'],['easeOut','Ease out',0,100,'%']
  ]
  const controls=ranges.map(([name,title,min,max,unit])=>{
    const label=document.createElement('label')
    label.textContent=title
    const slider=document.createElement('input')
    slider.id='shot-'+name
    slider.type='range'
    slider.min=String(min)
    slider.max=String(max)
    const output=document.createElement('span')
    label.append(slider,output)
    ;(name==='easeIn'||name==='easeOut'?curve:pose).append(label)
    function changedKey(){
      const {project,frame}=current()
      return {...shotAt(project,frame),[name]:slider.valueAsNumber}
    }
    slider.oninput=()=>{
      const key=changedKey()
      output.textContent=slider.value+unit
      outlineShot(key)
      plot(key)
      if(camera){
        const {project,frame}=current()
        const ctx=paper.getContext('2d')!
        ctx.clearRect(0,0,paper.width,paper.height)
        ctx.drawImage(shotRaster(project,frame,key),0,0)
      }
    }
    // A slider drag creates one undo step, never a stream of tiny keys.
    slider.onchange=()=>{
      const state=current(),next=updateShot(state,changedKey(),auto.checked)
      if(next!==state)commit(next)
      else paint()
    }
    return {name,slider,output,unit}
  })
  function plot(key:ShotKey){
    let path='M0 50'
    for(let i=1;i<=40;i++)path+='L'+i*5+' '+50*(1-shotCurve(key,i/40))
    graph.setAttribute('d',path)
  }
  function outlineShot(key:ShotKey){
    frame.hidden=camera||playing||(panel.hidden&&key===defaultShot)
    if(frame.hidden)return
    frame.style.transform=paper.style.transform
    frame.style.width=paper.width+'px'
    frame.style.height=paper.height+'px'
    const crop=shotPose(paper.width,paper.height,key)
    edge.style.width=crop.width+'px'
    edge.style.height=crop.height+'px'
    edge.style.left=crop.cx+'px'
    edge.style.top=crop.cy+'px'
    edge.style.transform='translate(-50%,-50%) rotate('+crop.angle+'rad)'
  }
  function view(isPlaying=playing){
    playing=isPlaying
    back.hidden=!camera||playing
    document.getElementById('desk')!.classList.toggle('shot-preview',camera||playing)
    const {project,frame}=current()
    const key=shotAt(project,frame)
    outlineShot(key)
    if(panel.hidden)return
    const keyed=!!project.frames[frame].key
    panel.querySelector('#keyLabel')!.textContent='Drawing '+(frame+1)+(keyed?' · Key':'')
    button('myView').setAttribute('aria-pressed',String(!camera))
    button('cameraView').setAttribute('aria-pressed',String(camera))
    button('setKey').disabled=playing
    button('setKey').textContent=keyed?'Reset key':'Add key'
    button('removeKey').disabled=playing||!keyed
    pose.disabled=curve.disabled=playing||(!keyed&&!auto.checked)
    trace.disabled=camera||playing
    for(const {slider,name,output,unit} of controls){
      if(name==='x'||name==='y'){
        const limit=(name==='x'?project.width:project.height)/2
        slider.min=String(-limit);slider.max=String(limit)
      }
      slider.value=String(Math.round(key[name]))
      output.textContent=slider.value+unit
    }
    plot(key)
  }
  const command=document.getElementById('shot')!
  function close(){
    panel.hidden=true
    view()
    document.querySelector<HTMLButtonElement>('[aria-controls="commands-Animation"]')?.focus()
  }
  command.onclick=()=>{
    panel.hidden=false
    view()
    button('closeShot').focus()
  }
  button('closeShot').onclick=close
  panel.onkeydown=e=>{
    e.stopPropagation()
    if(e.key==='Escape')close()
  }
  button('myView').onclick=back.onclick=()=>{camera=false;paint()}
  button('cameraView').onclick=()=>{camera=true;paint()}
  auto.onchange=()=>view()
  button('setKey').onclick=()=>{
    const state=current(),{project,frame}=state
    const existing=project.frames[frame].key
    commit(existing?updateShot(state,defaultShot,false):setShotKey(state,shotAt(project,frame)))
  }
  button('removeKey').onclick=()=>commit(setShotKey(current()))
  for(const axis of ['x','y'] as const){
    const field=input(axis==='x'?'traceX':'traceY')
    field.oninput=()=>{
      const max=axis==='x'?paper.width:paper.height
      shift[axis]=Math.max(-max,Math.min(max,Math.round(field.valueAsNumber||0)))
      paint()
    }
    field.onchange=()=>{field.value=String(shift[axis])}
  }
  button('resetTrace').onclick=()=>{
    input('traceX').value=input('traceY').value='0'
    shift.x=shift.y=0
    paint()
  }
  return {view,inCamera:()=>camera,ghostOffset:()=>shift}
}
