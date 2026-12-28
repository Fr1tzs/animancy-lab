import type {Preferences} from './platform.ts'
import type {Cel,Sample,State,Stroke} from './project.ts'
import type {OnionRange} from './onion.ts'
import {changeCel} from './project.ts'
import {bucketPatch} from './bucket.ts'
import {brushTip,type BrushStyle} from './strokes.ts'
import {fillSource,prepare,previewObjects} from './render.ts'
import {makeStump,featherEraser,fxClip,magicStroke,pulseFill,animateMarks,type MagicKind} from './fxMath.ts'

type FxTool='soft'|'blend'|'magic'
type FxGesture={move:(p:Sample)=>void,finish:()=>State|undefined,preview:()=>Cel}

export function setupFxTools(host:HTMLElement,preferences:Preferences,
  onion:OnionRange={enabled:false,before:0,after:0}){
  const ctx=(document.getElementById('paper') as HTMLCanvasElement).getContext('2d')!
  const warn=(message:string)=>document.getElementById('status')!.textContent=message
  let active:FxTool='blend'
  let gesture:FxGesture|undefined,request=0
  const key=(setting:string)=>'animancy-fx-v1-'+active+'-'+setting
  const preset=document.createElement('select')
  preset.id='fxPreset'
  preset.setAttribute('aria-label','Blend preset')
  for(const name of ['Round','Ink','Marker'])preset.add(new Option(name,name.toLowerCase()))
  const effect=document.createElement('select')
  effect.id='fxEffect'
  effect.setAttribute('aria-label','Magic Brush effect')
  effect.add(new Option('Trail','trail'))
  effect.add(new Option('Living line','living'))
  effect.add(new Option('Pulse fill','pulse'))
  function slider(id:string,min:number,max:number,suffix:string){
    const label=document.createElement('label')
    const caption=document.createElement('span')
    const output=document.createElement('output')
    const input=document.createElement('input')
    input.id=id
    input.type='range'
    input.min=String(min)
    input.max=String(max)
    input.oninput=()=>{output.textContent=input.value+suffix}
    input.onchange=()=>preferences.set(key(id),input.value)
    label.append(caption,output,input)
    function restore(name:string,value:number){
      caption.textContent=name
      input.setAttribute('aria-label',name)
      const stored=Number(preferences.get(key(id)))
      input.valueAsNumber=Number.isInteger(stored)&&stored>=min&&stored<=max?stored:value
      output.textContent=input.value+suffix
    }
    return {label,restore,value:()=>input.valueAsNumber}
  }
  const size=slider('fxSize',2,120,' px')
  const amount=slider('fxStrength',1,100,'%')
  const count=slider('fxCount',2,12,'')
  host.append(preset,effect,size.label,amount.label,count.label)
  function layout(){
    preset.hidden=active!=='blend'
    effect.hidden=count.label.hidden=active!=='magic'
    size.label.hidden=active==='magic'&&effect.value==='pulse'
    amount.label.hidden=active==='magic'
  }
  preset.onchange=()=>{
    preferences.set(key('preset'),preset.value)
    restoreSize()
  }
  effect.onchange=()=>{
    preferences.set(key('effect'),effect.value)
    layout()
  }
  function restoreSize(){
    size.restore('Size',active==='blend'?48:active==='soft'?60:12)
    amount.restore(active==='blend'?'Strength':'Opacity',active==='blend'?80:100)
  }
  function show(tool:string){
    host.hidden=true
    if(tool!=='blend'&&tool!=='soft'&&tool!=='magic')return
    host.hidden=false
    active=tool
    for(const [control,name] of [[preset,'preset'],[effect,'effect']] as const){
      control.value=preferences.get(key(name))??''
      if(!control.value)control.selectedIndex=0
    }
    restoreSize()
    count.restore('Frames',8)
    layout()
  }
  function currentTip(){
    return brushTip(active==='blend'?preset.value as BrushStyle:'round',size.value())
  }

  function begin(tool:string,point:Sample,state:State,color:string,mask?:Uint8Array){
    if(tool!=='blend'&&tool!=='soft'&&tool!=='magic')return false
    const {project,layer,frame}=state
    const {width,height}=project
    const original=project.frames[frame].cels[layer]
    const clip=mask?fxClip(mask,width):undefined
    if(clip&&!clip.length)return false
    const style=effect.value as MagicKind
    const tip=currentTip(),strength=amount.value()/100,frames=count.value()
    if(tool==='magic'&&frame+frames>1000){
      warn('This effect would exceed 1,000 drawings. Reduce Frames.')
      return false
    }
    // Read the active layer before prepare() takes over its working buffers.
    if(tool==='blend'){
      const stump=makeStump(fillSource(project,frame,layer,false),width,height,tip,strength,mask)
      gesture={
        move:stump.move,
        preview(){
          const patch=stump.patch(false)
          return patch?[...original,patch]:original
        },
        finish(){
          const patch=stump.patch(true)
          if(patch)return changeCel(state,cel=>[...cel,patch])
          warn('Drag from painted ink to blend.')
        }
      }
    }else if(tool==='magic'&&style==='pulse'){
      const source=fillSource(project,frame,layer,false)
      const patch=bucketPatch(source,width,height,point.x,point.y,color,
        {visible:true,under:false,gaps:false,tolerance:0},mask)
      if(!patch)return false
      gesture={move(){},preview:()=>[...original,patch],
        finish:()=>animateMarks(state,frames,i=>pulseFill(patch,color,i/frames))}
    }else{
      const points:Sample[]=[]
      const line:Stroke={points,color,opacity:1,erase:false,...tip,...clip?{clip}:{}}
      const marks=()=>featherEraser(points,tip.size,strength,clip)
      gesture={
        move(p){points.push(p)},
        preview:()=>tool==='soft'?[...original,...marks()]:[...original,line],
        finish(){
          if(tool==='soft')return changeCel(state,cel=>[...cel,...marks()])
          if(style==='pulse')return
          return animateMarks(state,frames,i=>magicStroke(line,style,i/(style==='trail'?frames-1:frames)))
        }
      }
    }
    prepare(project,frame,layer,onion)
    move(point)
    return true
  }
  let last:Sample|undefined
  function move(p:Sample){
    if(!gesture)return
    last=p
    gesture.move(p)
    if(!request)request=requestAnimationFrame(()=>{
      request=0
      if(gesture)previewObjects(ctx,gesture.preview())
    })
  }
  function cancel(){
    cancelAnimationFrame(request)
    gesture=last=undefined
    request=0
  }
  function end(p:Sample){
    if(!gesture)return
    if(last&&(last.x!==p.x||last.y!==p.y))gesture.move({...p,pressure:last.pressure})
    const result=gesture.finish()
    cancel()
    return result
  }
  return {show,begin,move,end,cancel,diameter:()=>currentTip().size}
}
