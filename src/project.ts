import type {MadeBrush} from './brushMaker.ts'
import type {Stage,StagePose} from './stage.ts'
import type {SoundClip} from './audio.ts'
import type {ShotKey} from './keyframes.ts'
export type Sample = {x:number,y:number,pressure:number,tiltX:number,tiltY:number,time:number}
// Older drawings have no nib and keep their original round geometry.
export type Nib = {angle:number,aspect:number}
export type Stroke = {atop?:boolean,behind?:boolean,nib?:Nib,clip?:Rect[],points:Sample[],color:string,size:number,opacity:number,erase:boolean}
export type Rect = {x:number,y:number,w:number,h:number}
// A missing pixel stream clears a rectangle. Otherwise pairs encode count and RGBA.
export type Patch = Rect & {kind:'patch',atop?:boolean,behind?:boolean,runs?:number[],rgba?:Uint8ClampedArray}
export type Cel = (Stroke|Patch)[]
export type Layer = {folder?:string,locked?:boolean,name:string,visible:boolean,reference?:boolean,sketch?:boolean,clipBelow?:boolean,alphaLock?:boolean,blend?:'normal'|'multiply'|'screen'|'overlay'}
export type Frame = {note?:string,stageKey?:StagePose,key?:ShotKey,scene?:string,tag?:string,hold:number,cels:Cel[]}
export type Project = {sounds?:SoundClip[],brushes?:MadeBrush[],stickers?:Patch[],stage?:Stage,audio?:SoundClip[],formatVersion:1|2,width:number,height:number,fps:number,layers:Layer[],frames:Frame[]}
export type State = {project:Project,frame:number,layer:number}

export const defaultSize={width:1920,height:1080}
export const canvasSizes=[defaultSize,{width:1280,height:720},{width:960,height:540}]
export function fresh({width,height}=defaultSize):State {
  if(!canvasSizes.some(size=>size.width===width&&size.height===height))throw Error('Unsupported canvas size')
  return {frame:0,layer:0,project:{formatVersion:1,width,height,fps:24,
    layers:[{name:'Ink 1',visible:true}],frames:[{hold:1,cels:[[]]}]}}
}

// Unchanged cels are shared across snapshots. All edits replace arrays.
export function changeCel(s:State,fn:(cel:Cel)=>Cel):State {
  const frames=s.project.frames.slice()
  const f=frames[s.frame], cels=f.cels.slice()
  cels[s.layer]=fn(cels[s.layer])
  frames[s.frame]={...f,cels}
  const formatVersion=cels[s.layer].some(op=>'kind' in op)?2:s.project.formatVersion
  return {...s,project:{...s.project,frames,formatVersion}}
}
// Generated frames inherit the final drawing and scene only. Copying timing
// metadata here would silently insert keys or notes into a new animation.
export function continueDrawing(p:Project):Frame{
  const last=p.frames[p.frames.length-1]
  return {hold:1,cels:last.cels,...(last.scene?{scene:last.scene}:{})}
}
export function editFrame(s:State,op:'blank'|'copy'|'delete'|'left'|'right'|'hold',hold=1):State {
  const p=s.project,frames=p.frames.slice(),i=s.frame
  let frame=i
  if(op==='blank'||op==='copy'){
    if(frames.length>=1000)return s
    frame++
    frames.splice(frame,0,op==='copy'?frames[i]:{...(frames[i].scene?{scene:frames[i].scene}:{}),hold:1,cels:p.layers.map(()=>[])})
  }else if(op==='delete'){
    if(frames.length===1)return s
    frames.splice(i,1)
    frame=Math.min(i,frames.length-1)
  }else if(op==='hold')frames[i]={...frames[i],hold}
  else{
    frame+=op==='left'?-1:1
    if(!frames[frame])return s
    frames.splice(frame,0,...frames.splice(i,1))
  }
  return {...s,frame,project:{...p,frames}}
}
export function editLayer(s:State,op:'add'|'delete'|'toggle'):State {
  const p=s.project,layers=p.layers.slice(),i=s.layer
  if(op==='delete'&&layers.length===1||op==='add'&&layers.length>=24)return s
  if(op==='toggle'){
    layers[i]={...layers[i],visible:!layers[i].visible}
    return {...s,project:{...p,layers}}
  }
  if(op==='add')layers.push({name:'Ink '+(layers.length+1),visible:true})
  else layers.splice(i,1)
  // A clipped layer cannot use a deleted parent as an invisible mask.
  if(op==='delete'&&layers[i]?.clipBelow)layers[i]={...layers[i],clipBelow:false}
  // A reference to a layer remains meaningful when a neighboring layer is removed.
  if(op==='add'){
    let number=1
    while(p.layers.some(l=>l.name==='Ink '+number))number++
    layers[layers.length-1].name='Ink '+number
  }
  const frames=p.frames.map(f=>({...f,cels:op==='add'?[...f.cels,[]]:f.cels.filter((_,j)=>j!==i)}))
  return {...s,layer:op==='add'?layers.length-1:Math.min(i,layers.length-1),project:{...p,layers,frames}}
}
// Frame lists are immutable. Rebuild cumulative hold times only after an edit.
const clocks=new WeakMap<Frame[],number[]>()
export function frameAt(p:Project,ms:number){
  let ends=clocks.get(p.frames)
  if(!ends){
    let sum=0
    ends=p.frames.map(frame=>sum+=frame.hold)
    clocks.set(p.frames,ends)
  }
  const tick=Math.floor(ms*p.fps/1000)%ends[ends.length-1]
  let lo=0,hi=ends.length-1
  while(lo<hi){
    const mid=(lo+hi)>>>1
    if(tick<ends[mid])hi=mid
    else lo=mid+1
  }
  return lo
}
// Conservatively estimate payloads retained by an undo/redo transition.
// Unchanged frames and shared stroke/patch buffers are never charged per point.
function retainedBytes(from:Project,to:Project){
  const keep=new Set(to.frames)
  const removed=from.frames.filter(f=>!keep.has(f))
  let bytes=128+from.frames.length*8
  // Settings edits share the same encoded sound. Charge only removed audio.
  if(from.audio!==to.audio||from.sounds!==to.sounds){
    const retained=new Set([...(to.audio??[]),...(to.sounds??[])].map(clip=>clip.pcm))
    for(const clip of [...(from.audio??[]),...(from.sounds??[])]){
      if(!retained.has(clip.pcm))bytes+=clip.pcm.length*2
      retained.add(clip.pcm)
    }
  }
  if(from.stickers!==to.stickers)for(const sticker of from.stickers??[]){
    if(!to.stickers?.includes(sticker))bytes+=sticker.rgba?.byteLength??(sticker.runs?.length??0)*8
  }
  if(!removed.length)return bytes
  const old=new Set(from.frames)
  const payload=(op:Cel[number])=>'kind' in op ? op.rgba??op.runs : op.points
  const shared=new Set<object|undefined>()
  for(const f of to.frames)if(!old.has(f)){
    for(const cel of f.cels)for(const op of cel)shared.add(payload(op))
  }
  for(const f of new Set(removed))for(const cel of f.cels){
    bytes+=64+cel.length*8
    for(const op of cel){
      if(!('kind' in op)&&op.clip&&!shared.has(op.clip)){
        shared.add(op.clip)
        bytes+=op.clip.length*64
      }
      const data=payload(op)
      if(!data||shared.has(data))continue
      shared.add(data)
      bytes+='kind' in op ? op.rgba?.byteLength??(op.runs?.length??0)*8 : op.points.length*96
    }
  }
  return bytes
}
export class History {
  private budget:number
  private costs=new WeakMap<State,number>()
  constructor(budget=128*1024*1024){this.budget=budget}
  private push(list:State[],next:State){
    this.costs.set(this.current,retainedBytes(this.current.project,next.project))
    list.push(this.current)
    let remaining=this.budget
    // Keep the nearest actions in both directions. Never evict the current drawing.
    for(let i=0;i<80;i++){
      for(const stack of [list,list===this.past?this.future:this.past]){
        const state=stack[stack.length-1-i]
        if(!state)continue
        const bytes=this.costs.get(state)??0
        if(bytes>remaining)stack.splice(0,stack.length-i)
        else remaining-=bytes
      }
    }
    if(list.length>80)list.shift()
  }
  past:State[]=[]
  future:State[]=[]
  current=fresh()
  commit(next:State){
    if(next===this.current)return
    this.future=[]
    this.push(this.past,next)
    this.current=next
  }
  undo(){const s=this.past.pop();if(s){this.push(this.future,s);this.current=s}}
  redo(){const s=this.future.pop();if(s){this.push(this.past,s);this.current=s}}
}
