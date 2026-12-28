import type {Vec3,StagePose,Stage} from './stage.ts'
import {projectPoint} from './space.ts'

const boxCorners=[
  {x:-1,y:-1,z:-1},{x:1,y:-1,z:-1},{x:1,y:-1,z:1},{x:-1,y:-1,z:1},
  {x:-1,y:1,z:-1},{x:1,y:1,z:-1},{x:1,y:1,z:1},{x:-1,y:1,z:1}
]
const stageBox={vertices:boxCorners,faces:[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]]}
const stagePyramid={vertices:[...boxCorners.slice(0,4),{x:0,y:1,z:0}],
  faces:[[0,1,2,3],[0,4,1],[1,4,2],[2,4,3],[3,4,0]]}

// Match the object drawing plane. Only the local vertical axis stretches.
export function meshPose(stage:Stage,pose:StagePose,low:boolean){
  if(stage.model==='none')return
  const mesh=stage.model==='mesh'&&stage.mesh&&!(low&&stage.mesh.faces.length>512)?stage.mesh:
    stage.model==='pyramid'?stagePyramid:stageBox
  const angle=pose.turn*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
  const vertices=mesh.vertices.map(({x,y,z})=>({
    x:pose.object.x+pose.scale*(x*c+z*s),
    y:pose.object.y+pose.scale*pose.stretch*y,
    z:pose.object.z+pose.scale*(z*c-x*s)
  }))
  return {vertices,faces:mesh.faces}
}

function stageTint(hex:string,factor:number){
  const rgb=[1,3,5].map(i=>Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*factor)))
  return 'rgb('+rgb.join(',')+')'
}

// Double-sided faces support OBJ files with inconsistent winding. Orient
// the normal toward the viewer and light from above, left and forward.
export function faceLight(a:Vec3,b:Vec3,c:Vec3,pose:StagePose,power:number){
  const u={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z},v={x:c.x-a.x,y:c.y-a.y,z:c.z-a.z}
  const x=u.y*v.z-u.z*v.y,y=u.z*v.x-u.x*v.z,z=u.x*v.y-u.y*v.x
  const eye=pose.camera
  const sign=x*(eye.x-a.x)+y*(eye.y-a.y)+z*(eye.z-a.z)<0?-1:1
  const cosine=sign*(-.4*x+.8*y-.45*z)/(Math.hypot(x,y,z)||1)
  return .28+power/100*(.35+.85*Math.max(0,cosine))
}


// Each pair of rigid segments rotates around a hip or shoulder. Keeping the
// in-plane angle independent of the camera makes keyframes survive fly view.
export function poseJoints(pose:StagePose){
  const base=pose.doll
  const joint=(x:number,y:number,z=0)=>({x:base.x+x,y:base.y+y,z:base.z+z})
  function limb(side:number,arm:boolean,angle:number){
    const root=arm?joint(.26*side,1.62):joint(.13*side,1.04)
    const turn=angle*Math.PI/180
    const length=arm ? .395 : .475
    const bend=arm?-.09:.055
    const mid={x:root.x+length*Math.sin(turn),y:root.y-length*Math.cos(turn),z:root.z+bend}
    const end={x:mid.x+length*Math.sin(turn),y:mid.y-length*Math.cos(turn),z:root.z+bend*2}
    return {root,mid,end,arm}
  }
  return {head:joint(0,1.98),neck:joint(0,1.75),chest:joint(0,1.53),hip:joint(0,1.04),
    limbs:[limb(-1,false,pose.leftLeg),limb(1,false,pose.rightLeg),limb(-1,true,pose.leftArm),limb(1,true,pose.rightArm)]}
}

export function drawObjects(ctx:CanvasRenderingContext2D,stage:Stage,pose:StagePose,low:boolean){
  const {width,height}=ctx.canvas
  const project=(p:Vec3)=>projectPoint(p,pose,width,height)
  const mesh=meshPose(stage,pose,low)
  const joints=stage.dollVisible?poseJoints(pose):undefined
  ctx.save()
  ctx.lineJoin='round'
  ctx.lineCap='round'

  function polygon(points:ReturnType<typeof projectPoint>[]){
    ctx.beginPath()
    for(const pt of points)ctx.lineTo(pt.x,pt.y)
    ctx.closePath()
  }
  function shadow(at:Vec3,rx:number,rz:number){
    const points=Array.from({length:20},(_,i)=>{
      const angle=i*Math.PI/10
      return project({x:at.x+Math.cos(angle)*rx+.35*at.y,y:0,z:at.z+Math.sin(angle)*rz+.18*at.y})
    })
    if(points.some(p=>p.depth<=.05))return
    polygon(points)
    ctx.fillStyle='rgba(20,39,65,'+(.07+.18*stage.light/100)+')'
    ctx.fill()
  }
  if(stage.shadow){
    if(mesh)shadow(pose.object,pose.scale*1.25,pose.scale)
    if(joints)shadow(pose.doll,.56,.26)
  }

  function drawMesh(){
    if(!mesh)return
    const projected=mesh.vertices.map(project)
    const faces=mesh.faces.map(ids=>({
      ids,depth:ids.reduce((sum,i)=>sum+projected[i].depth,0)/ids.length
    }))
    faces.sort((a,b)=>b.depth-a.depth)
    for(const {ids} of faces){
      const points=ids.map(id=>projected[id])
      if(points.some(p=>p.depth<=.05))continue
      const [a,b,c]=ids
      const tint=faceLight(mesh.vertices[a],mesh.vertices[b],mesh.vertices[c],pose,stage.light)
      polygon(points)
      ctx.fillStyle=stageTint(stage.material,tint)
      ctx.fill()
      if(!low&&faces.length<100){
        ctx.lineWidth=Math.max(.8,height/820)
        ctx.strokeStyle=stageTint(stage.material,tint*.77)
        ctx.stroke()
      }
    }
  }

  function drawDoll(){
    if(!joints)return
    const brightness=.45+.0075*stage.light
    const tint=(shade:number)=>stageTint('#a0c2dc',brightness*shade)
    const radius=(depth:number,size:number)=>height*6*size/(3.6*depth)
    function sphere(center:Vec3,size:number,shade=1){
      const p=project(center)
      if(p.depth<=.05)return
      const r=radius(p.depth,size)
      ctx.beginPath()
      ctx.arc(p.x,p.y,r,0,2*Math.PI)
      if(low)ctx.fillStyle=tint(shade)
      else{
        const gradient=ctx.createRadialGradient(p.x-.3*r,p.y-.42*r,.02*r,p.x,p.y,r)
        gradient.addColorStop(0,tint(shade*1.38))
        gradient.addColorStop(.56,tint(shade))
        gradient.addColorStop(1,tint(shade*.68))
        ctx.fillStyle=gradient
      }
      ctx.fill()
      ctx.lineWidth=Math.max(1,r*.035)
      ctx.strokeStyle=tint(.48)
      ctx.stroke()
    }
    function bone(from:Vec3,to:Vec3,size:number){
      const a=project(from),b=project(to)
      if(Math.min(a.depth,b.depth)<=.05)return
      const r=radius((a.depth+b.depth)/2,size)
      const turn=Math.atan2(b.y-a.y,b.x-a.x)
      const x=Math.sin(turn)*r,y=-Math.cos(turn)*r
      ctx.beginPath()
      ctx.moveTo(a.x,a.y)
      ctx.lineTo(b.x,b.y)
      if(!low){
        ctx.lineWidth=2*r+2
        ctx.strokeStyle=tint(.5)
        ctx.stroke()
        const gradient=ctx.createLinearGradient(a.x-x,a.y-y,a.x+x,a.y+y)
        gradient.addColorStop(0,tint(.7))
        gradient.addColorStop(.68,tint(1.12))
        gradient.addColorStop(1,tint(.8))
        ctx.strokeStyle=gradient
      }else ctx.strokeStyle=tint(.95)
      ctx.lineWidth=2*r
      ctx.stroke()
    }
    bone(joints.chest,joints.neck,.10)
    bone(joints.hip,joints.chest,.175)
    sphere(joints.hip,.19)
    sphere(joints.chest,.245)
    sphere(joints.head,.185,1.05)
    for(const {root,mid,end,arm} of joints.limbs){
      const r=arm ? .074 : .094
      bone(root,mid,r)
      bone(mid,end,r*.87)
      sphere(root,r*1.17)
      sphere(mid,r,.81)
      sphere(end,r)
    }
  }
  // Depth order between models follows the camera, including sideways views.
  if(project(pose.object).depth>project(pose.doll).depth){drawMesh();drawDoll()}
  else{drawDoll();drawMesh()}
  ctx.restore()
}
