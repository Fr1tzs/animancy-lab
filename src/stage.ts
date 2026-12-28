import {validMesh} from './mesh.ts'
import {cameraAxes,dot3D,offset3D} from './space.ts'
import type {State,Project} from './project.ts'

export type Vec3={x:number,y:number,z:number}
export type Plane={mode:'camera'|'world'|'object',depth:number}
const limbKeys=['leftArm','rightArm','leftLeg','rightLeg'] as const
const bendKeys=['leftElbow','rightElbow','leftKnee','rightKnee'] as const
const boneKeys=[...limbKeys,...bendKeys] as const
export type BoneKey=typeof boneKeys[number]

export type StagePose={
  camera:Vec3,yaw:number,pitch:number,
  object:Vec3,turn:number,scale:number,stretch:number,
  doll:Vec3,leftArm:number,rightArm:number,leftLeg:number,rightLeg:number,
  // Relative to the upper limb. Older files used only straight limbs.
  leftElbow?:number,rightElbow?:number,leftKnee?:number,rightKnee?:number,
  // In degrees out of the figure's frontal plane. Omitted fields preserve
  // the slight forward bends and neutral head of legacy mannequins.
  depthAngles?:Partial<Record<BoneKey,number>>
  bodyTurn?:number,headTurn?:number,headTilt?:number
  orbit?:boolean,ease:number
}
export type Mesh={vertices:Vec3[],faces:number[][],name:string,license:string}
export type Stage={
  plane:Plane,final:boolean,low:boolean,light:number,shadow:boolean,wall:string,
  model:'none'|'box'|'pyramid'|'mesh',mesh?:Mesh,material:string,dollVisible:boolean,
  pose:StagePose
}

// Each legacy bone had a fixed Z displacement and length in the XY plane.
export function defaultInclination(key:BoneKey):number{
  if(key.endsWith('Arm'))return Math.atan2(-.04,.37)*180/Math.PI
  if(key.endsWith('Elbow'))return Math.atan2(-.04,.33)*180/Math.PI
  if(key.endsWith('Leg'))return Math.atan2(-.035,.49)*180/Math.PI
  return Math.atan2(.035,.46)*180/Math.PI
}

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
  const angles=pose.depthAngles
  if(angles!==undefined){
    if(!angles||typeof angles!=='object'||Array.isArray(angles))return false
    if(!Object.entries(angles).every(([k,v])=>boneKeys.includes(k as BoneKey)&&typeof v==='number'&&bounded(v,-90,90)))return false
  }
  return [c.x,c.y,c.z].every(v=>bounded(v,-32,32))&&
    bounded(pose.yaw,-180,180)&&bounded(pose.pitch,-80,80)&&
    (pose.orbit===undefined||typeof pose.orbit==='boolean')&&
    (pose.bodyTurn===undefined||bounded(pose.bodyTurn,-180,180))&&
    (pose.headTurn===undefined||bounded(pose.headTurn,-90,90))&&
    (pose.headTilt===undefined||bounded(pose.headTilt,-60,60))&&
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

// Wrap only complete rotations. At a half turn preserve the direction
// supplied by the key or pointer, including a negative half turn.
function stageAngle(degrees:number){
  const angle=degrees%360
  if(angle>180)return angle-360
  if(angle< -180)return angle+360
  return angle||0
}

function dollPivot(pose:StagePose):Vec3{
  const {x,y,z}=pose.doll
  return {x,y:y+1.1,z}
}

// Express the offset from pivot to eye in the camera's local basis.
// Its X and Y preserve off-centre framing when orbit starts mid-shot.
function orbitOffset(pose:StagePose):Vec3{
  const delta=offset3D(pose.camera,dollPivot(pose),-1)
  const {right,up,forward}=cameraAxes(pose.yaw,pose.pitch)
  return {x:dot3D(delta,right),y:dot3D(delta,up),z:dot3D(delta,forward)}
}

function orbitCamera(pose:StagePose,offset:Vec3):Vec3{
  const {right,up,forward}=cameraAxes(pose.yaw,pose.pitch)
  const row=offset3D(dollPivot(pose),right,offset.x)
  const column=offset3D(row,up,offset.y)
  const position=offset3D(column,forward,offset.z)
  // A saved camera in a far corner of the permitted cube can rotate
  // outside that cube. Keep those edge cases valid for undo and save.
  const limit=(n:number)=>Math.max(-32,Math.min(32,n))
  return {x:limit(position.x),y:limit(position.y),z:limit(position.z)}
}

export function orbitDoll(pose:StagePose,yawDelta:number,pitchDelta:number):StagePose{
  const yaw=stageAngle(pose.yaw+yawDelta)
  const pitch=Math.max(-80,Math.min(80,pose.pitch+pitchDelta))
  if(yaw===pose.yaw&&pitch===pose.pitch)return pose
  const next={...pose,yaw,pitch,orbit:true}
  return {...next,camera:orbitCamera(next,orbitOffset(pose))}
}

export function frameDoll(pose:StagePose):StagePose{
  return {...pose,orbit:true,camera:orbitCamera(pose,{x:0,y:0,z:-5.4})}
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
  const angle=(a:number,b:number)=>stageAngle(a+stageAngle(b-a)*u)
  const pose:StagePose={...left,object:vector(left.object,right.object),doll:vector(left.doll,right.doll)}
  for(const k of ['pitch','scale','stretch'] as const)pose[k]=mix(left[k],right[k])
  pose.yaw=angle(left.yaw,right.yaw)
  // Older absolute keys could explicitly request a long turn. Preserve
  // that timing until one endpoint uses the new pose or orbit controls.
  const expanded=(key:StagePose)=>key.orbit!==undefined||key.depthAngles!==undefined||
    key.bodyTurn!==undefined||key.headTurn!==undefined||key.headTilt!==undefined
  const turn=expanded(left)||expanded(right)?angle:mix
  for(const k of ['turn',...limbKeys] as const)pose[k]=turn(left[k],right[k])
  for(const k of ['bodyTurn',...bendKeys] as const){
    if(left[k]!==undefined||right[k]!==undefined)pose[k]=turn(left[k]??0,right[k]??0)
  }
  for(const k of ['headTurn','headTilt'] as const){
    if(left[k]!==undefined||right[k]!==undefined)pose[k]=mix(left[k]??0,right[k]??0)
  }
  if(left.depthAngles||right.depthAngles){
    pose.depthAngles={}
    for(const k of boneKeys){
      const a=left.depthAngles?.[k],b=right.depthAngles?.[k]
      if(a===undefined&&b===undefined)continue
      pose.depthAngles[k]=mix(a??defaultInclination(k),b??defaultInclination(k))
    }
  }
  // World-space interpolation would cut through the subject on a half
  // orbit. Blend the two local offsets, then rotate with the current view.
  if(left.orbit||right.orbit){
    pose.orbit=true
    pose.camera=orbitCamera(pose,vector(orbitOffset(left),orbitOffset(right)))
  }else pose.camera=vector(left.camera,right.camera)
  return pose
}
