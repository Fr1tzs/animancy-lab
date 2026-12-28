import type {Preferences} from './platform.ts'
import type {Cel,Sample,State} from './project.ts'
import type {OnionRange} from './onion.ts'
import {changeCel} from './project.ts'
import {brushTip,type BrushStyle} from './strokes.ts'
import {preparedPixels,prepare,previewAdditions,finishAdditions} from './render.ts'
import {makeStump,featherEraser,fxClip} from './fxMath.ts'

type FxTool='soft'|'blend'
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
  host.append(preset,size.label,amount.label)
  preset.onchange=()=>{
    preferences.set(key('preset'),preset.value)
    restoreSize()
  }
  function restoreSize(){
    size.restore('Size',active==='blend'?48:60)
    amount.restore(active==='blend'?'Strength':'Opacity',active==='blend'?80:100)
  }
  function show(tool:string){
    host.hidden=true
    if(tool!=='blend'&&tool!=='soft')return
    host.hidden=false
    active=tool
    preset.hidden=active!=='blend'
    preset.value=preferences.get(key('preset'))??''
    if(!preset.value)preset.selectedIndex=0
    restoreSize()
  }
  function currentTip(){
    return brushTip(active==='blend'?preset.value as BrushStyle:'round',size.value())
  }

  function begin(tool:string,point:Sample,state:State,mask?:Uint8Array){
    if(tool!=='blend'&&tool!=='soft')return false
    const {project,layer,frame}=state
    const {width,height}=project
    function append(marks:Cel){
      const next=changeCel(state,cel=>cel.concat(marks))
      finishAdditions(project.frames[frame].cels[layer],next.project.frames[frame].cels[layer])
      return next
    }
    const clip=mask?fxClip(mask,width):undefined
    if(clip&&!clip.length)return false
    const tip=currentTip(),strength=amount.value()/100
    prepare(project,frame,layer,onion)
    if(tool==='blend'){
      const stump=makeStump(preparedPixels(),width,height,tip,strength,mask)
      gesture={
        move:stump.move,
        preview(){
          const patch=stump.patch(false)
          return patch?[patch]:[]
        },
        finish(){
          const patch=stump.patch(true)
          if(patch)return append([patch])
          warn('Drag from painted ink to blend.')
        }
      }
    }else{
      const points:Sample[]=[]
      const marks=()=>featherEraser(points,tip.size,strength,clip)
      gesture={
        move(p){points.push(p)},
        preview:marks,
        finish:()=>append(marks())
      }
    }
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
      const marks=gesture?.preview()
      // Blend picks up color on contact. Until the first change the
      // existing display is already correct, including any onion skins.
      if(marks?.length)previewAdditions(ctx,marks)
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
