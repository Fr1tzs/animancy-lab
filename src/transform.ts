import {defaultSize} from './project.ts'
import type {Rect,Patch,Cel} from './project.ts'
import {fromMask,strips,type Area} from './mask.ts'
import {pixelPayload,unpackPixels,type Point} from './selection.ts'
import type {Lift} from './lift.ts'

export function initialPose(r:Rect){
  return {x:r.x+r.w/2,y:r.y+r.h/2,turn:0,k:1,fx:1,fy:1}
}
export type Pose=ReturnType<typeof initialPose>
export function dragPose(start:Pose,a:Point,b:Point,handle:string){
  const dx=a.x-start.x,dy=a.y-start.y,u=b.x-start.x,v=b.y-start.y
  if(handle==='turn')return {...start,turn:start.turn+Math.atan2(v,u)-Math.atan2(dy,dx)}
  if(handle)return {...start,k:Math.max(.02,Math.min(32,start.k*Math.hypot(u,v)/(Math.hypot(dx,dy)||1)))}
  return {...start,x:start.x+b.x-a.x,y:start.y+b.y-a.y}
}
export function poseMatrix(p:Pose,r:Rect){
  return new DOMMatrix().translate(p.x,p.y).rotate(p.turn*180/Math.PI)
    .scale(p.fx*p.k,p.fy*p.k).translate(-r.x-r.w/2,-r.y-r.h/2)
}
// Inverse sampling avoids hairline gaps between adjoining rotated mask rows.
function warpMask(rows:Rect[],m:DOMMatrix,size:typeof defaultSize){
  const source=new Uint8Array(size.width*size.height),out=new Uint8Array(source.length)
  for(const r of rows)for(let y=r.y;y<r.y+r.h;y++)source.fill(1,y*size.width+r.x,y*size.width+r.x+r.w)
  const {a,b,c,d,e,f}=m.inverse()
  for(let y=0;y<size.height;y++)for(let x=0;x<size.width;x++){
    const u=Math.floor(a*(x+.5)+c*(y+.5)+e),v=Math.floor(b*(x+.5)+d*(y+.5)+f)
    if(u>=0&&u<size.width&&v>=0&&v<size.height)out[y*size.width+x]=source[v*size.width+u]
  }
  return fromMask(out,size)
}
function warpPatch(p:Patch,m:DOMMatrix,area:Area):Patch{
  const c=document.createElement('canvas'),r=area.box
  c.width=p.w;c.height=p.h
  const ctx=c.getContext('2d')!,image=ctx.createImageData(p.w,p.h)
  if(p.rgba)image.data.set(p.rgba)
  else unpackPixels(p.runs!,image.data)
  ctx.putImageData(image,0,0)
  const out=document.createElement('canvas')
  out.width=r.w;out.height=r.h
  const dst=out.getContext('2d')!
  dst.translate(-r.x,-r.y)
  for(const row of strips(area))dst.rect(row.x,row.y,row.w,row.h)
  dst.clip()
  dst.transform(m.a,m.b,m.c,m.d,m.e,m.f)
  dst.drawImage(c,p.x,p.y)
  return {kind:'patch',...r,...pixelPayload(dst.getImageData(0,0,r.w,r.h).data)}
}
export function warp(item:Lift,original:Area,p:Pose,size=defaultSize){
  const m=poseMatrix(p,original.box)
  const area=warpMask(strips(original),m,size)
  if(!area)return
  // Reuse a shared boundary for complete strokes. Only a cut stroke needs
  // its own transformed rows. Avoid tracing an SVG outline per stroke.
  const shared=strips(area)
  const source=new Uint8Array(size.width*size.height)
  const {a,b,c,d,e,f}=m.inverse()
  function cutRows(rows:Rect[]){
    let left=size.width,top=size.height,right=0,bottom=0
    for(const r of rows){
      left=Math.min(left,r.x);top=Math.min(top,r.y)
      right=Math.max(right,r.x+r.w);bottom=Math.max(bottom,r.y+r.h)
      for(let y=r.y;y<r.y+r.h;y++)source.fill(1,y*size.width+r.x,y*size.width+r.x+r.w)
    }
    const corners=[{x:left,y:top},{x:right,y:top},{x:left,y:bottom},{x:right,y:bottom}].map(pt=>m.transformPoint(pt))
    const x1=Math.max(0,Math.floor(Math.min(...corners.map(pt=>pt.x))))
    const y1=Math.max(0,Math.floor(Math.min(...corners.map(pt=>pt.y))))
    const x2=Math.min(size.width,Math.ceil(Math.max(...corners.map(pt=>pt.x))))
    const y2=Math.min(size.height,Math.ceil(Math.max(...corners.map(pt=>pt.y))))
    const result:Rect[]=[]
    for(let y=y1;y<y2;y++){
      let start=-1
      for(let x=x1;x<=x2;x++){
        const u=Math.floor(a*(x+.5)+c*(y+.5)+e),v=Math.floor(b*(x+.5)+d*(y+.5)+f)
        if(x<x2&&u>=left&&u<right&&v>=top&&v<bottom&&source[v*size.width+u]){
          if(start<0)start=x
        }else if(start>=0){
          result.push({x:start,y,w:x-start,h:1})
          start=-1
        }
      }
    }
    for(const r of rows)for(let y=r.y;y<r.y+r.h;y++)source.fill(0,y*size.width+r.x,y*size.width+r.x+r.w)
    return result
  }
  const ops:Cel=[]
  for(const op of item.ops){
    if('kind' in op){ops.push(warpPatch(op,m,area));continue}
    const clip=op.clip?cutRows(op.clip):shared
    if(!clip.length)continue
    const points=op.points.map(point=>{
      const {x,y}=m.transformPoint(point)
      return {...point,x,y}
    })
    // Reflect the nib with the artwork before applying the rotation.
    const next={...op,points,size:Math.min(3840,p.k*op.size),clip}
    if(op.nib)next.nib={...op.nib,angle:p.turn+p.fx*p.fy*op.nib.angle}
    ops.push(next)
  }
  return {area,ops}
}
