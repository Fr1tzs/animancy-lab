import {defaultSize} from './project.ts'
import type {Stroke,Cel,Rect,Patch} from './project.ts'
import {maskBytes,type Area} from './mask.ts'
import {pixelPayload,unpackPixels,selectionCuts} from './selection.ts'
import {segment} from './render.ts'

// Keep the floating artwork separate from its destination. Repositioning
// must never pick up the drawing underneath, even after several drags.
export type Lift={base:Cel,ops:Cel,preview:Patch}
function pixels(p:Patch){
  if(p.rgba)return p.rgba
  const bytes=new Uint8ClampedArray(p.w*p.h*4)
  unpackPixels(p.runs!,bytes)
  return bytes
}
function extent(line:Stroke,size:typeof defaultSize){
  let x=size.width,y=size.height,r=0,b=0
  const pad=line.size/2+1
  for(const p of line.points){
    x=Math.min(x,p.x-pad);r=Math.max(r,p.x+pad)
    y=Math.min(y,p.y-pad);b=Math.max(b,p.y+pad)
  }
  return {x:Math.max(0,Math.floor(x)),y:Math.max(0,Math.floor(y)),
    right:Math.min(size.width,Math.ceil(r)),bottom:Math.min(size.height,Math.ceil(b))}
}
// Restrict the original samples to rows of the mask. Never infer a hit
// from the endpoints alone: a long segment can cross a narrow selection.
export function clipped(line:Stroke,mask:Uint8Array,outside=false,size=defaultSize):Stroke|undefined{
  const {x,y,right,bottom}=extent(line,size)
  const clip:Rect[]=[]
  const source=line.clip??[{x,y,w:right-x,h:bottom-y}]
  let full=true
  for(const r of source){
    const end=Math.min(right,r.x+r.w)
    for(let j=Math.max(y,r.y);j<Math.min(bottom,r.y+r.h);j++){
      const row=j*size.width
      for(let i=Math.max(x,r.x);i<end;){
        if(Boolean(mask[row+i])===outside){full=false;i++;continue}
        const start=i++
        while(i<end&&Boolean(mask[row+i])!==outside)i++
        const last=clip.at(-1)
        if(last&&last.x===start&&last.w===i-start&&last.y+last.h===j)last.h++
        else clip.push({x:start,y:j,w:i-start,h:1})
      }
    }
  }
  if(!clip.length)return
  if(full&&!line.clip&&line.points.every(p=>p.x>=line.size/2&&p.x<=size.width-line.size/2&&p.y>=line.size/2&&p.y<=size.height-line.size/2))return line
  return {...line,clip}
}
function cutPatch(p:Patch,mask:Uint8Array,size:typeof defaultSize){
  const data=p.rgba?.slice()??pixels(p)
  let left=p.w,right=-1,top=p.h,bottom=-1
  for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){
    const i=(y*p.w+x)*4
    if(!mask[(p.y+y)*size.width+p.x+x])data.fill(0,i,i+4)
    else if(data[i+3]){
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=y
    }
  }
  if(right<0)return
  const w=right-left+1,h=bottom-top+1,out=new Uint8ClampedArray(w*h*4)
  for(let j=0;j<h;j++){
    const start=((top+j)*p.w+left)*4
    out.set(data.subarray(start,start+w*4),j*w*4)
  }
  return {kind:'patch' as const,x:p.x+left,y:p.y+top,w,h,...pixelPayload(out)}
}
export function lift(cel:Cel,area:Area,preview:Patch,size=defaultSize):Lift{
  const mask=maskBytes(area,size),ops:Cel=[],back:Cel=[],base:Cel=[]
  const original=mask.slice()
  // Only the pixels touched by a soft eraser need a composited sample.
  // Replaying an eraser at the destination would damage unrelated ink.
  let soft:Uint8Array|undefined
  let scratch:CanvasRenderingContext2D|undefined
  for(let i=cel.length-1;i>=0;i--){
    const op=cel[i]
    if('kind' in op){
      base.push(op)
      if(!op.rgba&&!op.runs){
        for(let y=op.y;y<op.y+op.h;y++)mask.fill(0,y*size.width+op.x,y*size.width+op.x+op.w)
      }else{
        const patch=cutPatch(op,mask,size)
        if(patch)(op.behind?back:ops).push(patch)
      }
      continue
    }
    const bounds=extent(op,size),box=area.box
    if(bounds.right<=box.x||bounds.bottom<=box.y||bounds.x>=box.x+box.w||bounds.y>=box.y+box.h){
      base.push(op)
      continue
    }
    const keep=clipped(op,original,true,size)
    if(keep)base.push(keep)
    const part=clipped(op,mask,false,size)
    if(!part)continue
    if(!part.erase){ops.push(part);continue}
    if(!scratch){
      const c=document.createElement('canvas')
      c.width=size.width;c.height=size.height
      scratch=c.getContext('2d',{willReadFrequently:true})!
    }
    const {x,y,right,bottom}=extent(part,size),w=right-x,h=bottom-y
    scratch.clearRect(x,y,w,h)
    const surface=scratch
    part.points.forEach((p,j)=>segment(part.points[j-1]??p,p,part,surface))
    const data=surface.getImageData(x,y,w,h).data
    for(const r of part.clip??[{x,y,w,h}]){
      for(let j=r.y;j<r.y+r.h;j++)for(let k=r.x;k<r.x+r.w;k++){
        const a=data[((j-y)*w+k-x)*4+3]*part.opacity
        if(!a)continue
        mask[j*size.width+k]=0
        if(a<255)(soft??=new Uint8Array(mask.length))[j*size.width+k]=1
      }
    }
  }
  let ink=back.concat(ops.reverse())
  if(soft){
    const edge=cutPatch(preview,soft,size)
    for(let i=0;i<original.length;i++)if(soft[i])original[i]=0
    ink=ink.flatMap((op):Cel=>{
      const part='kind' in op?cutPatch(op,original,size):clipped(op,soft!,true,size)
      return part?[part]:[]
    })
    if(edge)ink.push(edge)
  }
  base.reverse()
  if(base.some(p=>'kind' in p))base.push(...selectionCuts(area.box,area.shape))
  return {ops:ink,base,preview}
}
export function translateLift(item:Lift,to:Rect):Lift{
  const dx=to.x-item.preview.x,dy=to.y-item.preview.y
  const offset=<T extends {x:number,y:number}>(p:T)=>({...p,x:p.x+dx,y:p.y+dy})
  const ops=item.ops.map(op=>{
    if(!('kind' in op))return {...op,points:op.points.map(offset),clip:op.clip?.map(offset)}
    return offset(op)
  })
  return {ops,base:item.base,preview:offset(item.preview)}
}
