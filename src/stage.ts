import {validMesh} from './mesh.ts'
import type {State,Project} from './project.ts'

export type Vec3={x:number,y:number,z:number}
export type Plane={mode:'camera'|'world'|'object',depth:number}
export type StagePose={
  camera:Vec3,yaw:number,pitch:number,
  object:Vec3,turn:number,scale:number,stretch:number,
  doll:Vec3,leftArm:number,rightArm:number,leftLeg:number,rightLeg:number,
  // Relative to the upper limb. Older files used only straight limbs.
  leftElbow?:number,rightElbow?:number,leftKnee?:number,rightKnee?:number,
  ease:number
}
export type Mesh={vertices:Vec3[],faces:number[][],name:string,license:string}
export type Stage={
  plane:Plane,final:boolean,low:boolean,light:number,shadow:boolean,wall:string,
  model:'none'|'box'|'pyramid'|'mesh',mesh?:Mesh,material:string,dollVisible:boolean,
  pose:StagePose
}

const bendKeys=['leftElbow','rightElbow','leftKnee','rightKnee'] as const

export function newStage():Stage{
  return {plane:{mode:'camera',depth:0},final:false,low:false,light:75,shadow:true,wall:'#c3dae9',
    model:'none',material:'#eda45a',dollVisible:false,
    pose:{camera:{x:0,y:2,z:-6},yaw:0,pitch:0,object:{x:1.2,y:1.4,z:1.8},turn:-25,scale:1,stretch:1,
      doll:{x:-.85,y:0,z:1.2},leftArm:-20,rightArm:20,leftLeg:-10,rightLeg:10,ease:50}}
}

function bounded(n:number,min:number,max:number){
  return Number.isFinite(n)&&n>=min&&n<=max
}
export function validPose(pose:StagePose){
  if(!pose||!pose.camera||!pose.object||!pose.doll)return false
  const c=pose.camera
  return bounded(c.x,-3,3)&&bounded(c.y,.5,4.5)&&bounded(c.z,-10,-4)&&
    bounded(pose.yaw,-40,40)&&bounded(pose.pitch,-25,25)&&
    [pose.object,pose.doll].every(v=>bounded(v.x,-4,4)&&bounded(v.y,0,5)&&bounded(v.z,-2,5))&&
    [pose.turn,pose.leftArm,pose.rightArm,pose.leftLeg,pose.rightLeg].every(v=>bounded(v,-180,180))&&
    bendKeys.every(k=>pose[k]===undefined||bounded(pose[k],-180,180))&&
    bounded(pose.scale,.25,3)&&bounded(pose.stretch,.25,3)&&bounded(pose.ease,0,100)
}
export function validStage(stage:Stage){
  return !!stage?.plane&&['world','camera','object'].includes(stage.plane.mode)&&bounded(stage.plane.depth,-2,2)&&
    [stage.final,stage.low,stage.dollVisible,stage.shadow].every(v=>typeof v==='boolean')&&
    [stage.material,stage.wall].every(c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c))&&
    ['box','pyramid','none','mesh'].includes(stage.model)&&bounded(stage.light,0,100)&&validPose(stage.pose)&&
    (stage.model!=='mesh'&&stage.mesh===undefined||validMesh(stage.mesh))
}

export function setStage(s:State,stage:Stage|undefined):State{
  if(stage&&!validStage(stage))throw Error('Invalid 3D set')
  const frames=stage?s.project.frames:s.project.frames.map(({stageKey,...frame})=>frame)
  return {...s,project:{...s.project,stage,frames}}
}

export function keyStage(s:State,pose:StagePose|undefined):State{
  if(!s.project.stage||pose&&!validPose(pose))return s
  const frames=s.project.frames.slice()
  frames[s.frame]={...frames[s.frame],stageKey:pose}
  return {...s,project:{...s.project,frames}}
}

// Interpolate in timeline ticks, independently from the 2D framing camera.
// Scene cuts stop interpolation. All keys, poses and stroke coordinates stay immutable.
export function stageAt(p:Project,index:number):StagePose{
  const frames=p.frames,scene=frames[index].scene??'Scene 1'
  if(frames[index].stageKey)return frames[index].stageKey!
  let left:StagePose|undefined,right:StagePose|undefined,elapsed=0,remaining=0
  for(let i=index-1;i>=0&&(frames[i].scene??'Scene 1')===scene;i--){
    elapsed+=frames[i].hold
    if(frames[i].stageKey){left=frames[i].stageKey;break}
  }
  for(let i=index+1;i<frames.length&&(frames[i].scene??'Scene 1')===scene;i++){
    remaining+=frames[i-1].hold
    if(frames[i].stageKey){right=frames[i].stageKey;break}
  }
  if(!left||!right)return left??right??p.stage?.pose??newStage().pose
  const t=elapsed/(elapsed+remaining)
  const u=t+(t*t*(3-2*t)-t)*left.ease/100
  const mix=(a:number,b:number)=>a+(b-a)*u
  const vector=(a:Vec3,b:Vec3)=>({x:mix(a.x,b.x),y:mix(a.y,b.y),z:mix(a.z,b.z)})
  const pose={...left,camera:vector(left.camera,right.camera),object:vector(left.object,right.object),doll:vector(left.doll,right.doll)}
  for(const k of ['yaw','pitch','turn','scale','stretch','leftArm','rightArm','leftLeg','rightLeg'] as const)pose[k]=mix(left[k],right[k])
  for(const k of bendKeys){
    if(left[k]!==undefined||right[k]!==undefined)pose[k]=mix(left[k]??0,right[k]??0)
  }
  return pose
}
