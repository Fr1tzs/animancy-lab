import type {Plane,StagePose,Vec3} from './stage.ts'

type ScreenPoint={x:number,y:number}
const radians3D=(degrees:number)=>degrees*Math.PI/180
const dot3D=(a:Vec3,b:Vec3)=>a.x*b.x+a.y*b.y+a.z*b.z
const offset3D=(a:Vec3,b:Vec3,distance:number)=>({
  x:a.x+b.x*distance,y:a.y+b.y*distance,z:a.z+b.z*distance
})

// Camera axes in world space. Positive yaw turns right and positive pitch
// looks up. Only the final screen projection inverts Y.
function cameraAxes(yaw:number,pitch:number){
  const a=radians3D(yaw),b=radians3D(pitch)
  const c=Math.cos(a),s=Math.sin(a),u=Math.cos(b),v=Math.sin(b)
  return {
    right:{x:c,y:0,z:-s},
    up:{x:-s*v,y:u,z:-c*v},
    forward:{x:s*u,y:v,z:c*u}
  }
}

export function projectPoint(pos:Vec3,pose:StagePose,width:number,height:number){
  const axes=cameraAxes(pose.yaw,pose.pitch)
  const relative=offset3D(pos,pose.camera,-1)
  const depth=dot3D(relative,axes.forward)
  // The default lens covers 6.4 by 3.6 world units at a distance of six.
  const magnification=6/Math.max(.01,depth)
  return {x:width*(.5+dot3D(relative,axes.right)*magnification/6.4),
    y:height*(.5-dot3D(relative,axes.up)*magnification/3.6),depth}
}

function drawingAxes(plane:Plane,pose:StagePose){
  if(plane.mode==='world')return {...cameraAxes(0,0),origin:{x:0,y:2,z:plane.depth},sx:1,sy:1}
  if(plane.mode==='object'){
    const axes=cameraAxes(pose.turn,0)
    // The box spans -1..1 in local space. Zero depth lands on its front
    // face. Keep the depth offset in world units when resizing the object.
    const origin=offset3D(pose.object,axes.forward,plane.depth-pose.scale)
    return {...axes,origin,sx:pose.scale,sy:pose.scale*pose.stretch}
  }
  const axes=cameraAxes(pose.yaw,pose.pitch)
  return {...axes,origin:offset3D(pose.camera,axes.forward,6+plane.depth),sx:1,sy:1}
}

export function planePoint(pt:ScreenPoint,plane:Plane,pose:StagePose,width:number,height:number):Vec3{
  const {origin,right,up,sx,sy}=drawingAxes(plane,pose)
  const row=offset3D(origin,up,(.5-pt.y/height)*3.6*sy)
  return offset3D(row,right,(pt.x/width-.5)*6.4*sx)
}

function cameraRay(pt:ScreenPoint,pose:StagePose,width:number,height:number){
  const axes=cameraAxes(pose.yaw,pose.pitch)
  const row=offset3D(axes.forward,axes.up,(.5-pt.y/height)*3.6/6)
  return offset3D(row,axes.right,(pt.x/width-.5)*6.4/6)
}

// Object and limb drags stay at their original world depth, even after
// the camera has turned. Drawing planes can have a different orientation.
export function pointAtZ(pt:ScreenPoint,pose:StagePose,z:number,width:number,height:number){
  const ray=cameraRay(pt,pose,width,height)
  const distance=(z-pose.camera.z)/ray.z
  if(!Number.isFinite(distance)||distance<.05)return
  return offset3D(pose.camera,ray,distance)
}

// Intersect the camera ray with the very same work plane used for display.
// Ignore parallel rays or intersections behind the camera to keep stored
// stroke coordinates finite when the plane is viewed edge-on.
export function unprojectPlane(pt:ScreenPoint,plane:Plane,pose:StagePose,width:number,height:number):ScreenPoint|undefined{
  const ray=cameraRay(pt,pose,width,height)
  const {origin,right,up,forward,sx,sy}=drawingAxes(plane,pose)
  const divisor=dot3D(ray,forward)
  if(Math.abs(divisor)<1e-6)return
  const distance=dot3D(offset3D(origin,pose.camera,-1),forward)/divisor
  if(distance<.05)return
  const local=offset3D(offset3D(pose.camera,ray,distance),origin,-1)
  return {x:width*(.5+dot3D(local,right)/6.4/sx),y:height*(.5-dot3D(local,up)/3.6/sy)}
}
