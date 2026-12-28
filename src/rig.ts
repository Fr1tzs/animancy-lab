import {meshPose,poseJoints} from './models.ts'
import {limbLengths} from './mannequin.ts'
import {pointAtZ,projectPoint} from './space.ts'
import type {Stage,StagePose,Vec3} from './stage.ts'

export type RigMode='object'|'doll'
type RigPoint={x:number,y:number}
type RigHandle=RigPoint & {id:string,label:string,tip:string}
const rigLimit=(n:number,a:number,b:number)=>Math.max(a,Math.min(n,b))
const degreesRig=(r:number)=>((r*180/Math.PI+180)%360+360)%360-180
const limbsRig=[
  ['leftLeg','leftKnee','leftAnkle'],['rightLeg','rightKnee','rightAnkle'],
  ['leftArm','leftElbow','leftWrist'],['rightArm','rightElbow','rightWrist']
] as const

// Display and hit testing use the same projected points as the renderer.
// Padding is in screen pixels, independent of project resolution and zoom.
export function rigLayout(stage:Stage,p:StagePose,mode:RigMode,w:number,h:number,scale:number){
  const project=(point:Vec3)=>projectPoint(point,p,w,h)
  const pad=22/scale
  const handles:RigHandle[]=[]
  function add(point:RigPoint,id:string,label:string,tip:string){
    handles.push({x:point.x,y:point.y,id,label,tip})
  }
  if(mode==='doll'){
    const {limbs,head,hip,chest}=poseJoints(p)
    for(const [i,limb] of limbs.entries()){
      const [,mid,end]=limbsRig[i]
      for(const [id,point] of [[mid,limb.mid],[end,limb.end]] as const){
        add(project(point),id,'','Drag the '+id.replace(/[A-Z]/,c=>' '+c.toLowerCase()))
      }
    }
    const top=project(head),bottom=project(hip),center=project(chest)
    add({x:top.x,y:top.y-2*pad},'depth','Depth','Drag up to move farther away')
    const radius=Math.max(pad,Math.abs(bottom.y-top.y)*.34)
    return {handles,center,hit:({x,y}:RigPoint)=>Math.abs(x-center.x)<=radius&&y>=top.y-radius&&y<=bottom.y+radius}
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
  return {handles,center,hit:({x,y}:RigPoint)=>x>=left&&x<=right&&y>=top&&y<=bottom}
}

export type RigDrag={
  pose:StagePose,mode:RigMode,handle:string,start:RigPoint,center:RigPoint,width:number,height:number
}

// Always solve from the press pose. The same release point produces the
// same key regardless of pointer sample rate or skipped preview frames.
export function dragRig(d:RigDrag,point:RigPoint):StagePose{
  const {pose:p,mode,handle,start,center,width:w,height:h}=d
  const dx=point.x-start.x,dy=point.y-start.y
  if(!dx&&!dy)return p
  const base=p[mode]
  if(handle==='depth')return {...p,[mode]:{...base,z:rigLimit(base.z-dy*6/h,-2,5)}}
  if(handle==='turn')return {...p,turn:degreesRig((p.turn+dx*540/w)*Math.PI/180)}
  if(handle==='size'){
    const radius=(pt:RigPoint)=>Math.hypot(pt.x-center.x,pt.y-center.y)
    return {...p,scale:rigLimit(p.scale*radius(point)/Math.max(1,radius(start)),.25,3)}
  }
  if(handle==='stretch')return {...p,stretch:rigLimit(p.stretch*(1+dy/Math.max(1,start.y-center.y)),.25,3)}
  function moved(at:Vec3){
    const a=pointAtZ(start,p,at.z,w,h),b=pointAtZ(point,p,at.z,w,h)
    if(!a||!b)return at
    return {x:at.x+b.x-a.x,y:at.y+b.y-a.y,z:at.z}
  }
  if(handle==='move'){
    const {x,y,z}=moved(base)
    return {...p,[mode]:{x:rigLimit(x,-4,4),y:rigLimit(y,0,5),z}}
  }
  const i=limbsRig.findIndex(([,mid,end])=>handle===mid||handle===end)
  if(i<0)return p
  const [upper,bend,tip]=limbsRig[i]
  const {root,mid,end,arm,side}=poseJoints(p).limbs[i]
  const target=moved(handle===tip?end:mid)
  const x=target.x-root.x,y=target.y-root.y
  const direction=Math.atan2(x,-y)
  if(handle!==tip){
    // Guide the elbow or knee directly. Aim the lower segment back at
    // its previous end so the artist can choose the side of the bend.
    const [length]=arm?limbLengths.arm:limbLengths.leg
    const lower=Math.atan2(end.x-root.x-length*Math.sin(direction),root.y-end.y-length*Math.cos(direction))
    return {...p,[upper]:degreesRig(direction),[bend]:degreesRig(lower-direction)}
  }
  // Two-link inverse kinematics. Clamp unreachable targets to the nearest
  // possible reach without ever stretching the bones.
  const [a,b]=arm?limbLengths.arm:limbLengths.leg
  const sign=Math.sign(p[bend]??0)||(arm?-side:side)
  const angle=sign*Math.acos(rigLimit((x*x+y*y-a*a-b*b)/(2*a*b),-1,1))
  const offset=Math.atan2(b*Math.sin(angle),a+b*Math.cos(angle))
  return {...p,[upper]:degreesRig(direction-offset),[bend]:degreesRig(angle)}
}
