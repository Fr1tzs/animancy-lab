import {meshPose,poseJoints} from './models.ts'
import {limbHandles,poseLimb} from './limbPose.ts'
import {cameraAxes,createProjector,offset3D,pointAtDepth,pointAtZ,projectPoint} from './space.ts'
import {orbitDoll} from './stage.ts'
import type {Stage,StagePose,Vec3} from './stage.ts'

export type RigMode='object'|'doll'|'orbit'
type RigPoint={x:number,y:number}
type RigHandle=RigPoint & {id:string,label:string,tip:string}
const rigLimit=(n:number,a:number,b:number)=>Math.max(a,Math.min(n,b))
const degreesRig=(r:number)=>((r*180/Math.PI+180)%360+360)%360-180
// Display and hit testing use the same projected points as the renderer.
// Padding is in screen pixels, independent of project resolution and zoom.
export function rigLayout(stage:Stage,p:StagePose,mode:RigMode,w:number,h:number,scale:number){
  const project=createProjector(p,w,h)
  const pad=22/scale
  const handles:RigHandle[]=[]
  function add(point:RigPoint,id:string,label:string,tip:string){
    handles.push({x:point.x,y:point.y,id,label,tip})
  }
  if(mode==='orbit'){
    return {handles,center:project(p.doll),hit:()=>false,headHit:()=>false}
  }
  if(mode==='doll'){
    const {limbs,head,hip,chest}=poseJoints(p)
    for(const [i,limb] of limbs.entries()){
      const [,mid,end]=limbHandles[i]
      for(const [id,point] of [[mid,limb.mid],[end,limb.end]] as const){
        const at=project(point)
        if(at.depth>.05)add(at,id,'','Drag the '+id.replace(/[A-Z]/,c=>' '+c.toLowerCase()))
      }
    }
    const top=project(head),bottom=project(hip),center=project(chest)
    const perUnit=h*6/(3.6*Math.max(.05,center.depth))
    const headRadius=Math.max(15/scale,.16*perUnit)
    if(top.depth>.05)add({x:top.x,y:top.y-headRadius-pad},'bodyTurn','Turn','Drag left or right to turn the body')
    const radius=Math.max(15/scale,.27*perUnit)
    const headHit=({x,y}:RigPoint)=>top.depth>.05&&Math.hypot(x-top.x,y-top.y)<=headRadius
    const hit=({x,y}:RigPoint)=>center.depth>.05&&Math.abs(x-center.x)<=radius&&
      y>=Math.min(top.y,bottom.y)-radius&&y<=Math.max(top.y,bottom.y)+radius
    return {handles,center,hit,headHit}
  }
  const center=project(p.object)
  let left=center.x,right=center.x,top=center.y,bottom=center.y
  const mesh=meshPose(stage,p,stage.low)
  for(const v of mesh?.vertices??[]){
    const pt=project(v)
    if(pt.depth<.05)continue
    left=Math.min(left,pt.x);right=Math.max(right,pt.x)
    top=Math.min(top,pt.y);bottom=Math.max(bottom,pt.y)
  }
  const edge=Math.max(right,center.x+3*pad)
  const floor=Math.max(bottom,center.y+pad*2)
  add({x:center.x,y:Math.min(top,center.y-2*pad)-pad},'turn','Turn','Drag left or right to rotate')
  add({x:edge+pad,y:center.y},'depth','Depth','Drag up to move farther away')
  add({x:edge,y:floor+pad},'size','Size','Drag out to enlarge')
  add({x:center.x,y:floor+pad},'stretch','Stretch','Drag down to stretch vertically')
  return {handles,center,headHit:()=>false,hit:({x,y}:RigPoint)=>x>=left&&x<=right&&y>=top&&y<=bottom}
}

export type RigDrag={
  pose:StagePose,mode:RigMode,handle:string,start:RigPoint,center:RigPoint,width:number,height:number,depthDrag?:boolean
}

// Always solve from the press pose. The same release point produces the
// same key regardless of pointer sample rate or skipped preview frames.
export function dragRig(d:RigDrag,point:RigPoint):StagePose{
  const {pose:p,mode,handle,start,center,width:w,height:h}=d
  const dx=point.x-start.x,dy=point.y-start.y
  if(!dx&&!dy)return p
  if(handle==='orbit'||mode==='orbit')return orbitDoll(p,360*dx/w,-180*dy/h)
  if(handle==='bodyTurn')return dx?{...p,bodyTurn:degreesRig(((p.bodyTurn??0)-dx*540/w)*Math.PI/180)}:p
  if(handle==='head')return {...p,headTurn:rigLimit((p.headTurn??0)-dx*480/w,-90,90),
    headTilt:rigLimit((p.headTilt??0)-dy*270/h,-60,60)}
  // A sideways nudge in Depth mode must not re-solve the skeleton or
  // create an undo step when the intended distance did not change.
  if((d.depthDrag||handle==='depth')&&Math.abs(dy)<1e-8)return p
  const base=p[mode]
  if(handle==='turn')return {...p,turn:degreesRig((p.turn+dx*540/w)*Math.PI/180)}
  if(handle==='size'){
    const radius=(pt:RigPoint)=>Math.hypot(pt.x-center.x,pt.y-center.y)
    return {...p,scale:rigLimit(p.scale*radius(point)/Math.max(1,radius(start)),.25,3)}
  }
  if(handle==='stretch')return {...p,stretch:rigLimit(p.stretch*(1+dy/Math.max(1,start.y-center.y)),.25,3)}
  function moved(at:Vec3){
    if(d.depthDrag||handle==='depth'){
      const {forward}=cameraAxes(p.yaw,p.pitch)
      // Up pushes away, down brings closer, even from the back of the doll.
      const units=handle==='move'||handle==='depth'?6:3
      return offset3D(at,forward,-dy*units/h)
    }
    // Retain the original XY prop constraint in front views. After orbiting,
    // move parallel to the screen so side and overhead drags still work.
    if(mode==='object'&&!p.orbit&&Math.abs(p.yaw)<=40&&Math.abs(p.pitch)<=25){
      const a=pointAtZ(start,p,at.z,w,h),b=pointAtZ(point,p,at.z,w,h)
      return a&&b?offset3D(at,offset3D(b,a,-1),1):at
    }
    const depth=projectPoint(at,p,w,h).depth
    if(depth<=.05)return at
    const a=pointAtDepth(start,p,depth,w,h),b=pointAtDepth(point,p,depth,w,h)
    return offset3D(at,offset3D(b,a,-1),1)
  }
  if(handle==='move'||handle==='depth'){
    const {x,y,z}=moved(base)
    return {...p,[mode]:{x:rigLimit(x,-4,4),y:rigLimit(y,0,5),z:rigLimit(z,-2,5)}}
  }
  return poseLimb(p,handle,moved)
}
