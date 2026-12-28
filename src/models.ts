import {figureJoints,figureMesh} from './mannequin.ts'
import type {Vec3,StagePose,Stage} from './stage.ts'
import {createProjector} from './space.ts'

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

export const poseJoints=figureJoints

type FigureSample={x:number,y:number,depth:number,shade:number}
type FigureTile={surface:CanvasRenderingContext2D,image:ImageData,depth:Float32Array,cols:number,rows:number}

// Give the mannequin its own bounded depth buffer. This keeps crossing
// limbs in order without drawing thousands of tiny paths on the main canvas.
function paintTriangle(tile:FigureTile,a:FigureSample,b:FigureSample,c:FigureSample){
  const u=b.x-a.x,v=b.y-a.y,r=c.x-a.x,s=c.y-a.y
  const det=u*s-r*v
  if(det<=0||Math.min(a.depth,b.depth,c.depth)<.05)return
  const {data,width}=tile.image
  const left=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)))
  const right=Math.min(tile.cols-1,Math.floor(Math.max(a.x,b.x,c.x)))
  const top=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y)))
  const bottom=Math.min(tile.rows-1,Math.floor(Math.max(a.y,b.y,c.y)))
  if(left>right||top>bottom)return
  const za=1/a.depth,zb=1/b.depth-za,zc=1/c.depth-za
  const sb=b.shade-a.shade,sc=c.shade-a.shade
  for(let y=top;y<=bottom;y++){
    let m=(left-a.x)*s-(y-a.y)*r,n=(y-a.y)*u-(left-a.x)*v
    for(let x=left;x<=right;x++,m+=s,n-=v){
      if(m<0||n<0||m+n>det)continue
      const i=y*width+x,z=za+(m*zb+n*zc)/det
      if(z<=tile.depth[i])continue
      tile.depth[i]=z
      const light=a.shade+(m*sb+n*sc)/det
      data[4*i]=26+177*light
      data[4*i+1]=49+174*light
      data[4*i+2]=84+157*light
      data[4*i+3]=255
    }
  }
}

// Camera orbits reuse the posed mesh, normals and sample storage. The
// second cache skips projection and shading when only the drawing changes.
let posedFigure:{key:string,mesh:ReturnType<typeof figureMesh>,points:FigureSample[]}|undefined
let figureTile:FigureTile|undefined
let lastFigure:{key:string,x:number,y:number,w:number,h:number,ratio:number}|undefined

function clearFigureTile(tile:FigureTile,cols:number,rows:number){
  tile.cols=cols
  tile.rows=rows
  const {data,width}=tile.image
  if(cols*2>=width){
    // A single bulk fill is faster for nearly full rows.
    data.fill(0,0,rows*width*4)
    tile.depth.fill(0,0,rows*width)
  }else{
    for(let y=0;y<rows;y++){
      const start=y*width
      data.fill(0,start*4,(start+cols)*4)
      tile.depth.fill(0,start,start+cols)
    }
  }
}

function drawFigure(ctx:CanvasRenderingContext2D,pose:StagePose,light:number,low:boolean){
  const {width,height}=ctx.canvas
  const {camera,doll,depthAngles:d}=pose
  const meshKey=[low,doll.x,doll.y,doll.z,pose.bodyTurn,pose.headTurn,pose.headTilt,
    pose.leftArm,pose.rightArm,pose.leftLeg,pose.rightLeg,pose.leftElbow,pose.rightElbow,pose.leftKnee,pose.rightKnee,
    d?.leftArm,d?.rightArm,d?.leftLeg,d?.rightLeg,d?.leftElbow,d?.rightElbow,d?.leftKnee,d?.rightKnee].join(',')
  const key=[meshKey,width,height,light,camera.x,camera.y,camera.z,pose.yaw,pose.pitch].join(',')
  if(lastFigure?.key!==key){
    if(posedFigure?.key!==meshKey){
      const mesh=figureMesh(poseJoints(pose),low)
      const points=posedFigure?.points.length===mesh.vertices.length?posedFigure.points:
        mesh.vertices.map(()=>({x:0,y:0,depth:0,shade:0}))
      posedFigure={key:meshKey,mesh,points}
    }
    const {mesh:{vertices,indices},points}=posedFigure
    const project=createProjector(pose,width,height)
    let x=width,y=height,right=0,bottom=0
    for(let i=0;i<vertices.length;i++){
      const v=vertices[i],p=project(v),point=points[i]
      point.x=p.x
      point.y=p.y
      point.depth=p.depth
      point.shade=v.shade*(.26+.01*light)
      if(p.depth>.05){
        x=Math.min(x,p.x)
        y=Math.min(y,p.y)
        right=Math.max(right,p.x)
        bottom=Math.max(bottom,p.y)
      }
    }
    x=Math.max(0,Math.floor(x)-1)
    y=Math.max(0,Math.floor(y)-1)
    const w=Math.min(width,Math.ceil(right)+1)-x,h=Math.min(height,Math.ceil(bottom)+1)-y
    if(w<=0||h<=0)return
    // Supersample small silhouettes only. Grow the workspace in steps so
    // dragging a wrist by one pixel never reallocates a full-size buffer.
    const ratio=low||w*h>250000?1:2
    if(!figureTile||figureTile.image.width<w*ratio||figureTile.image.height<h*ratio){
      const surface=document.createElement('canvas').getContext('2d')!
      const cols=surface.canvas.width=Math.ceil(w*ratio/128)*128
      const rows=surface.canvas.height=Math.ceil(h*ratio/128)*128
      figureTile={surface,image:surface.createImageData(cols,rows),depth:new Float32Array(cols*rows),cols,rows}
    }
    for(const p of points){
      p.x=(p.x-x)*ratio-.5
      p.y=(p.y-y)*ratio-.5
    }
    const tile=figureTile
    clearFigureTile(tile,w*ratio,h*ratio)
    for(let i=0;i<indices.length;i+=3){
      paintTriangle(tile,points[indices[i]],points[indices[i+1]],points[indices[i+2]])
    }
    tile.surface.putImageData(tile.image,0,0,0,0,w*ratio,h*ratio)
    lastFigure={key,x,y,w,h,ratio}
  }
  const {x,y,w,h,ratio}=lastFigure
  ctx.drawImage(figureTile!.surface.canvas,0,0,w*ratio,h*ratio,x,y,w,h)
}

export function drawObjects(ctx:CanvasRenderingContext2D,stage:Stage,pose:StagePose,low:boolean){
  const {width,height}=ctx.canvas
  const project=createProjector(pose,width,height)
  const mesh=meshPose(stage,pose,low)
  ctx.save()
  ctx.lineJoin='round'
  ctx.lineCap='round'

  function polygon(points:ReturnType<typeof project>[]){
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
    if(stage.dollVisible)shadow(pose.doll,.56,.26)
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
    if(stage.dollVisible)drawFigure(ctx,pose,stage.light,low)
  }
  // Depth order between models follows the camera, including sideways views.
  if(project(pose.object).depth>project(pose.doll).depth){drawMesh();drawDoll()}
  else{drawDoll();drawMesh()}
  ctx.restore()
}
