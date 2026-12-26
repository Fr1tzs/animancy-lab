export type Sample = {x:number,y:number,pressure:number,tiltX:number,tiltY:number,time:number}
export type Stroke = {points:Sample[],color:string,size:number,opacity:number,erase:boolean}
export type Rect = {x:number,y:number,w:number,h:number}
// A missing pixel stream clears a rectangle. Otherwise pairs encode count and RGBA.
export type Patch = Rect & {kind:'patch',runs?:number[]}
export type Cel = (Stroke|Patch)[]
export type Layer = {name:string,visible:boolean}
export type Frame = {hold:number,cels:Cel[]}
export type Project = {formatVersion:1|2,width:number,height:number,fps:number,layers:Layer[],frames:Frame[]}
export type State = {project:Project,frame:number,layer:number}

export function fresh():State {
  return {frame:0,layer:0,project:{formatVersion:1,width:1920,height:1080,fps:12,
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
export function editFrame(s:State,op:'blank'|'copy'|'delete'|'left'|'right'|'hold',hold=1):State {
  const p=s.project,frames=p.frames.slice(),i=s.frame
  let frame=i
  if(op==='blank'||op==='copy'){
    frame++
    frames.splice(frame,0,op==='copy'?frames[i]:{hold:1,cels:p.layers.map(()=>[])})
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
  if(op==='delete'&&layers.length===1)return s
  if(op==='toggle'){
    layers[i]={...layers[i],visible:!layers[i].visible}
    return {...s,project:{...p,layers}}
  }
  if(op==='add')layers.push({name:'Ink '+(layers.length+1),visible:true})
  else layers.splice(i,1)
  layers.forEach((l,j)=>layers[j]={...l,name:'Ink '+(j+1)})
  const frames=p.frames.map(f=>({...f,cels:op==='add'?[...f.cels,[]]:f.cels.filter((_,j)=>j!==i)}))
  return {...s,layer:op==='add'?layers.length-1:Math.min(i,layers.length-1),project:{...p,layers,frames}}
}
export function frameAt(p:Project,ms:number){
  let tick=Math.floor(ms*p.fps/1000)%p.frames.reduce((n,f)=>n+f.hold,0)
  for(const [i,f] of p.frames.entries()){
    if(tick<f.hold)return i
    tick-=f.hold
  }
  return 0
}
export class History {
  past:State[]=[]
  future:State[]=[]
  current=fresh()
  commit(next:State){
    if(next===this.current)return
    this.past.push(this.current)
    if(this.past.length>80)this.past.shift()
    this.current=next
    this.future=[]
  }
  undo(){const s=this.past.pop();if(s){this.future.push(this.current);this.current=s}}
  redo(){const s=this.future.pop();if(s){this.past.push(this.current);this.current=s}}
}
