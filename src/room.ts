import type {Stage,StagePose,Vec3} from './stage.ts'
import {createProjector,planePoint} from './space.ts'
import {drawObjects} from './models.ts'

type RoomContext=CanvasRenderingContext2D
type Projection={x:number,y:number,depth:number}
const roomNear=.05

// The front is open like a stage. A camera orbit can pass a side wall, so
// clip faces in world coordinates before perspective division.
function traceFace(ctx:RoomContext,pose:StagePose,points:Vec3[]){
  const {width,height}=ctx.canvas
  const near=roomNear
  const project=createProjector(pose,width,height)
  let last=points[points.length-1],depth=project(last).depth
  ctx.beginPath()
  for(const point of points){
    const p=project(point)
    if((depth<near)!==(p.depth<near)){
      const t=(near-depth)/(p.depth-depth)
      const edge=project({x:last.x+(point.x-last.x)*t,y:last.y+(point.y-last.y)*t,z:last.z+(point.z-last.z)*t})
      ctx.lineTo(edge.x,edge.y)
    }
    if(p.depth>=near)ctx.lineTo(p.x,p.y)
    last=point;depth=p.depth
  }
  ctx.closePath()
}

function roomWalls(ctx:RoomContext,stage:Stage,pose:StagePose,low:boolean){
  const base=[{x:-5,y:0,z:-2},{x:-5,y:0,z:6},{x:5,y:0,z:6},{x:5,y:0,z:-2}]
  const top=base.map(v=>({...v,y:5}))
  ctx.fillStyle=stage.wall
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)
  // The room is a cutaway. Hide only the surfaces between the camera
  // and the stage, so an exterior orbit can still see inside.
  const eye=pose.camera
  const inside=[eye.x>-5,eye.z<6,eye.x<5]
  for(let i=0;i<3;i++){
    if(!inside[i])continue
    traceFace(ctx,pose,[base[i],base[i+1],top[i+1],top[i]])
    ctx.fillStyle=['#28415b43','#ffffff18','#30496322'][i]
    ctx.fill()
  }
  if(eye.y<5){
    traceFace(ctx,pose,top)
    ctx.fillStyle='#edf4fa'
    ctx.fill()
  }
  if(eye.y>0)roomFloor(ctx,pose,base,low)
  ctx.fillStyle='rgba(14,28,49,'+(1-stage.light/100)*.75+')'
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)
  return base
}

function roomFloor(ctx:RoomContext,pose:StagePose,base:Vec3[],low:boolean){
  traceFace(ctx,pose,base)
  const floor=ctx.createLinearGradient(0,ctx.canvas.height*.4,0,ctx.canvas.height)
  floor.addColorStop(0,'#a1bacf');floor.addColorStop(1,'#e4e8ed')
  ctx.fillStyle=floor
  ctx.fill()
  if(!low){
    ctx.fillStyle='#52718d55'
    for(let x=-4;x<5;x++){
      traceFace(ctx,pose,[{x,y:0,z:-2},{x,y:0,z:6},{x:x+.015,y:0,z:6},{x:x+.015,y:0,z:-2}])
      ctx.fill()
    }
    for(let z=-1;z<6;z++){
      traceFace(ctx,pose,[{x:-5,y:0,z},{x:5,y:0,z},{x:5,y:0,z:z+.015},{x:-5,y:0,z:z+.015}])
      ctx.fill()
    }
  }
}

// Canvas 2D supports affine transforms only. Face-on views need a single
// draw. For oblique views, subdivide a projection into small affine patches.
// Each triangle's local axes begin at the right-angle vertex (u,v).
function planeTriangle(ctx:RoomContext,ink:HTMLCanvasElement,a:Projection,b:Projection,c:Projection,
  u:number,v:number,du:number,dv:number){
  const {width,height}=ctx.canvas
  if(Math.max(a.x,b.x,c.x)<0||Math.max(a.y,b.y,c.y)<0||
     Math.min(a.x,b.x,c.x)>width||Math.min(a.y,b.y,c.y)>height)return
  const ax=(b.x-a.x)/du,ay=(b.y-a.y)/du,bx=(c.x-a.x)/dv,by=(c.y-a.y)/dv
  if(Math.abs(ax*by-ay*bx)<.001)return
  ctx.save()
  ctx.beginPath()
  // Slightly overlap the antialiased clip edges to avoid hairline gaps.
  const midX=(a.x+b.x+c.x)/3,midY=(a.y+b.y+c.y)/3
  for(const p of [a,b,c]){
    const x=p.x-midX,y=p.y-midY
    const k=.95/Math.max(1,Math.hypot(x,y))
    ctx.lineTo(p.x+x*k,p.y+y*k)
  }
  ctx.closePath();ctx.clip()
  ctx.transform(ax,ay,bx,by,a.x-u*ax-v*bx,a.y-u*ay-v*by)
  ctx.drawImage(ink,0,0,1,1)
  ctx.restore()
}

function mapInk(ctx:RoomContext,stage:Stage,pose:StagePose,ink:HTMLCanvasElement,low:boolean,shadow=false){
  // A screen-aligned sheet at its default depth is exactly the canvas.
  // Avoid resampling its edges due to floating-point camera drift.
  if(!shadow&&stage.plane.mode==='camera'&&stage.plane.depth===0){
    ctx.drawImage(ink,0,0)
    return
  }
  // Only the temporary projection shrinks during motion. The original ink
  // stays sharp and the released preview uses the same resolution as export.
  const width=low&&stage.plane.mode!=='camera'?Math.min(ctx.canvas.width,960):ctx.canvas.width
  const scale=ctx.canvas.width/width,height=Math.round(ctx.canvas.height/scale)
  const project=createProjector(pose,width,height)
  function corner(u:number,v:number){
    const p=planePoint({x:u,y:v},stage.plane,pose,1,1)
    // A directional key light casts a silhouette away from the camera.
    return shadow?{x:p.x+.4*p.y,y:0,z:p.z+.7*p.y}:p
  }
  const vertex=(u:number,v:number)=>project(corner(u,v))
  const origin=vertex(0,0),right=vertex(1,0),bottom=vertex(0,1)
  const deviation=Math.max(Math.abs(origin.depth-right.depth),Math.abs(origin.depth-bottom.depth))
  if(deviation<1e-6){
    if(origin.depth<roomNear)return
    ctx.save()
    if(scale!==1)ctx.scale(scale,scale)
    ctx.transform((right.x-origin.x)/ink.width,(right.y-origin.y)/ink.width,
      (bottom.x-origin.x)/ink.height,(bottom.y-origin.y)/ink.height,origin.x,origin.y)
    ctx.drawImage(ink,0,0)
    ctx.restore()
    return
  }
  const last=vertex(1,1)
  if(Math.max(origin.depth,right.depth,bottom.depth,last.depth)<roomNear)return
  const crossing=Math.min(origin.depth,right.depth,bottom.depth,last.depth)<roomNear
  // Bound the final blit to the projected sheet. A near-plane crossing can
  // extend beyond all four projected corners, so keep the full surface then.
  let x0=0,y0=0,x1=width,y1=height
  if(!crossing){
    x0=Math.max(0,Math.floor(Math.min(origin.x,right.x,bottom.x,last.x))-2)
    x1=Math.min(width,Math.ceil(Math.max(origin.x,right.x,bottom.x,last.x))+2)
    y0=Math.max(0,Math.floor(Math.min(origin.y,right.y,bottom.y,last.y))-2)
    y1=Math.min(height,Math.ceil(Math.max(origin.y,right.y,bottom.y,last.y))+2)
    if(x0>=x1||y0>=y1)return
  }
  // Overlapping clipped triangles would repeatedly darken translucent ink.
  // Replace pixels in a transparent scratch layer, then composite just once.
  const target=shadow?ctx:shadeSurface(width,height)
  target.save()
  target.globalCompositeOperation='copy'
  // Clip the entire sheet in world space before dividing by depth. A
  // triangle crossing the eye must never wrap around to the opposite side.
  if(crossing){
    traceFace(target,pose,[corner(0,0),corner(1,0),corner(1,1),corner(0,1)])
    target.clip()
  }
  function tile(a:Projection,b:Projection,c:Projection,d:Projection,u:number,v:number,size:number){
    const far=Math.max(a.depth,b.depth,c.depth,d.depth)
    if(far<roomNear||Math.max(a.x,b.x,c.x,d.x)<0||Math.max(a.y,b.y,c.y,d.y)<0||
       Math.min(a.x,b.x,c.x,d.x)>width||Math.min(a.y,b.y,c.y,d.y)>height)return
    const near=Math.min(a.depth,b.depth,c.depth,d.depth)
    // Spend extra triangles only where perspective changes quickly. Split
    // until even a tile crossing the clip edge lies fully in front of the eye.
    if(far-near>Math.max(roomNear/2,near*(low?.55:.18))){
      const r=size/2,x=u+r,y=v+r
      const top=vertex(x,v),left=vertex(u,y),center=vertex(x,y)
      const right=vertex(u+size,y),bottom=vertex(x,v+size)
      tile(a,top,left,center,u,v,r)
      tile(top,b,center,right,x,v,r)
      tile(left,center,c,bottom,u,y,r)
      tile(center,right,bottom,d,x,y,r)
      return
    }
    planeTriangle(target,ink,a,b,c,u,v,size,size)
    planeTriangle(target,ink,d,c,b,u+size,v+size,-size,-size)
  }
  const divisions=Math.min(low?6:24,Math.max(2,Math.ceil(26*Math.sqrt(deviation/Math.max(1,origin.depth)))))
  const row=(y:number)=>Array.from({length:divisions+1},(_,x)=>vertex(x/divisions,y/divisions))
  const step=1/divisions
  let previous=row(0)
  for(let y=1;y<=divisions;y++){
    const next=row(y)
    for(let x=1;x<=divisions;x++){
      tile(previous[x-1],previous[x],next[x-1],next[x],(x-1)*step,(y-1)*step,step)
    }
    previous=next
  }
  target.restore()
  if(!shadow){
    const w=x1-x0,h=y1-y0
    ctx.drawImage(target.canvas,x0,y0,w,h,x0*scale,y0*scale,w*scale,h*scale)
  }
}

export function drawPlane(ctx:RoomContext,stage:Stage,pose:StagePose,ink:HTMLCanvasElement){
  mapInk(ctx,stage,pose,ink,false)
}

let roomShade:RoomContext|undefined
function shadeSurface(width:number,height:number){
  const shade=roomShade??=document.createElement('canvas').getContext('2d')!
  if(shade.canvas.width!==width||shade.canvas.height!==height){
    shade.canvas.width=width;shade.canvas.height=height
  }
  shade.clearRect(0,0,width,height)
  return shade
}
export function drawRoom(ctx:RoomContext,stage:Stage,pose:StagePose,ink:HTMLCanvasElement|undefined,preview:boolean,dragging=false){
  const low=preview&&stage.low
  ctx.save()
  const base=roomWalls(ctx,stage,pose,low)
  // Projected ink shadows cost hundreds of clipped blits even on a blank
  // drawing. Defer them while dragging and restore full quality on release.
  const shadows=stage.shadow&&pose.camera.y>0
  if(ink&&shadows&&!low&&!dragging&&stage.light>0){
    const {width,height}=ctx.canvas
    const shade=shadeSurface(width,height)
    mapInk(shade,stage,pose,ink,false,true)
    shade.save()
    shade.globalCompositeOperation='source-in'
    shade.fillStyle='#193554';shade.fillRect(0,0,width,height)
    shade.restore()
    ctx.save();traceFace(ctx,pose,base);ctx.clip()
    ctx.globalAlpha=.35*stage.light/100
    ctx.drawImage(shade.canvas,0,0)
    ctx.restore()
  }
  // An imported model must not turn into a proxy box under the pointer.
  // Keep its geometry and all joint positions, even during quick edits.
  const quick=dragging&&stage.model!=='mesh'
  drawObjects(ctx,shadows===stage.shadow?stage:{...stage,shadow:false},pose,low||quick)
  if(ink)mapInk(ctx,stage,pose,ink,low||dragging)
  ctx.restore()
}
