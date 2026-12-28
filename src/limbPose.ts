import {boneLengths,figureJoints} from './mannequin.ts'
import {dot3D,offset3D} from './space.ts'
import type {StagePose,Vec3} from './stage.ts'

export const limbHandles=[
  ['leftLeg','leftKnee','leftAnkle'],['rightLeg','rightKnee','rightAnkle'],
  ['leftArm','leftElbow','leftWrist'],['rightArm','rightElbow','rightWrist']
] as const

type Limb=ReturnType<typeof figureJoints>['limbs'][number]
const limbDelta=(at:Vec3,from:Vec3)=>offset3D(at,from,-1)
const limbLength=(v:Vec3)=>Math.hypot(v.x,v.y,v.z)
const limbHeading=(angle:number)=>((angle+180)%360+360)%360-180

function directionOf(v:Vec3,fallback:Vec3){
  const length=limbLength(v)
  if(length<1e-8)return fallback
  return {x:v.x/length,y:v.y/length,z:v.z/length}
}

// An elbow lies on the circle where two spheres (upper and lower arm)
// intersect. Take the closest stable bend direction from the previous pose.
// At full extension there is no unique bend, so point knees forward and
// elbows back, with a little outward separation for the front view.
function solveReach(limb:Limb,target:Vec3,body:ReturnType<typeof figureJoints>['body']){
  const {root,mid,end,arm,side}=limb
  const [a,b]=boneLengths(arm)
  const to=limbDelta(target,root)
  const oldAxis=directionOf(limbDelta(end,root),body.up)
  const axis=directionOf(to,oldAxis)
  const reach=Math.max(Math.abs(a-b),Math.min(a+b,limbLength(to)))
  const along=(a*a-b*b+reach*reach)/(2*reach)
  const radius=Math.sqrt(Math.max(0,a*a-along*along))
  const perpendicular=(v:Vec3,n:Vec3)=>offset3D(v,n,-dot3D(v,n))
  const previous=perpendicular(limbDelta(mid,root),oldAxis)
  const rest=offset3D(arm?body.back:{x:-body.back.x,y:0,z:-body.back.z},body.right,side*.52)
  let pole=perpendicular(limbLength(previous)<.006?rest:previous,axis)
  if(limbLength(pole)<1e-6)pole=perpendicular(Math.abs(axis.y)<.9?body.up:body.right,axis)
  return {
    mid:offset3D(offset3D(root,axis,along),directionOf(pole,body.right),radius),
    end:offset3D(root,axis,reach)
  }
}

function guideBend(limb:Limb,target:Vec3){
  const {root,end,arm,upperAxes,lowerAxes}=limb
  const [a,b]=boneLengths(arm)
  // Aim the lower bone toward the old hand or foot while repositioning
  // the bend. Neither segment ever scales, even when dragged over its pivot.
  const down=(up:Vec3)=>({x:-up.x,y:-up.y,z:-up.z})
  const mid=offset3D(root,directionOf(limbDelta(target,root),down(upperAxes.up)),a)
  return {mid,end:offset3D(mid,directionOf(limbDelta(end,mid),down(lowerAxes.up)),b)}
}

export function poseLimb(pose:StagePose,handle:string,move:(at:Vec3)=>Vec3):StagePose{
  const i=limbHandles.findIndex(([,mid,end])=>handle===mid||handle===end)
  if(i<0)return pose
  const [upper,bend,tip]=limbHandles[i]
  const {body,limbs}=figureJoints(pose)
  const limb=limbs[i]
  const {mid,end}=handle===tip?solveReach(limb,move(limb.end),body):guideBend(limb,move(limb.mid))

  // Store angles in the mannequin's own axes. Turning the body or moving
  // the camera later must not rotate a previously posed limb twice.
  function angles(from:Vec3,to:Vec3,oldHeading:number){
    const v=limbDelta(to,from)
    const x=dot3D(v,body.right),z=dot3D(v,body.back)
    const flat=Math.hypot(x,v.y)
    return {
      heading:flat<1e-7?oldHeading:Math.atan2(x,-v.y)*180/Math.PI,
      depth:Math.atan2(z,flat)*180/Math.PI
    }
  }
  const a=angles(limb.root,mid,pose[upper])
  const b=angles(mid,end,pose[upper]+(pose[bend]??0))
  return {...pose,[upper]:a.heading,[bend]:limbHeading(b.heading-a.heading),
    depthAngles:{...pose.depthAngles,[upper]:a.depth,[bend]:b.depth}}
}
