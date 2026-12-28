import type {Nib,Patch,Rect,Sample,Stroke} from './project.ts'
import {pixelPayload} from './selection.ts'

// Carry a little of the previous dab into the next, picking up local colour
// at each stop. Only changed pixels enter the overlay. A transparent region
// offers no pigment, and a mask blocks both sampling and deposition.
export function makeStump(source:Uint8ClampedArray,width:number,height:number,
  tip:{size:number,nib?:Nib},strength:number,mask?:Uint8Array){
  const paint=new Uint8ClampedArray(source.length)
  let left=width,top=height,right=-1,bottom=-1
  let red=0,green=0,blue=0,load=0
  let previous:Sample|undefined
  const {size,nib}=tip
  // The nib stays fixed for this gesture. Project its elliptical bounds once
  // and invert rotation directly inside the loop, using the nibPoint transform.
  // Calling sin/cos or allocating an object for every pixel stalls large tips.
  const angle=nib?.angle??0,aspect=nib?.aspect??1
  const c=Math.cos(angle),s=Math.sin(angle)
  const extentX=Math.hypot(c,s*aspect),extentY=Math.hypot(s,c*aspect)
  const step=Math.max(1,size*aspect*.15)
  function dab(x:number,y:number,pressure:number,travel:number){
    const radius=Math.max(1,size*(.12+.88*pressure)*.5)
    const rx=radius*extentX,ry=radius*extentY
    const x0=Math.max(0,Math.floor(x-rx)),x1=Math.min(width,Math.ceil(x+rx))
    const y0=Math.max(0,Math.floor(y-ry)),y1=Math.min(height,Math.ceil(y+ry))
    const r=Math.round(red),g=Math.round(green),b=Math.round(blue)
    const distanceFactor=Math.min(1,travel/radius)
    let sumR=0,sumG=0,sumB=0,weight=0,area=0
    for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
      const pixel=j*width+i
      if(mask&&!mask[pixel])continue
      const dx=i+.5-x,dy=j+.5-y
      const u=c*dx+s*dy,v=(c*dy-s*dx)/aspect
      const falloff=1-(u*u+v*v)/(radius*radius)
      if(falloff<=0)continue
      const offset=pixel*4
      const a=source[offset+3]/255
      const pickup=falloff*a
      sumR+=source[offset]*pickup
      sumG+=source[offset+1]*pickup
      sumB+=source[offset+2]*pickup
      weight+=pickup
      area+=falloff
      if(load<.004||!travel)continue
      if(a===1&&r===source[offset]&&g===source[offset+1]&&b===source[offset+2])continue
      // Composite successive dabs in an independent layer. Saving only the
      // overlay avoids replacing editable ink inside the stroke's bounds.
      const alpha=load*falloff*strength*distanceFactor
      if(alpha*255<.5)continue
      const kept=paint[offset+3]/255*(1-alpha),total=alpha+kept
      paint[offset]=(red*alpha+paint[offset]*kept)/total
      paint[offset+1]=(green*alpha+paint[offset+1]*kept)/total
      paint[offset+2]=(blue*alpha+paint[offset+2]*kept)/total
      paint[offset+3]=255*total
      left=Math.min(left,i);right=Math.max(right,i)
      top=Math.min(top,j);bottom=Math.max(bottom,j)
    }
    if(!area){load=0;return}
    const uptake=load?1-Math.exp(-travel/radius*.6):1
    const old=load*(1-uptake),fresh=weight/area*uptake
    load=old+fresh
    if(!load)return
    red=(red*old+sumR/area*uptake)/load
    green=(green*old+sumG/area*uptake)/load
    blue=(blue*old+sumB/area*uptake)/load
  }
  function move(p:Sample){
    const a=previous??p
    previous=p
    const distance=Math.hypot(p.x-a.x,p.y-a.y)
    const steps=Math.max(1,Math.ceil(distance/step))
    for(let i=1;i<=steps;i++){
      const k=i/steps
      dab(a.x+(p.x-a.x)*k,a.y+(p.y-a.y)*k,a.pressure+(p.pressure-a.pressure)*k,distance/steps)
    }
  }
  function patch(compress:boolean):Patch|undefined{
    if(right<left)return
    const w=right-left+1,h=bottom-top+1
    const rgba=new Uint8ClampedArray(w*h*4)
    for(let row=0;row<h;row++){
      const from=((row+top)*width+left)*4
      rgba.set(paint.subarray(from,from+w*4),row*w*4)
    }
    return {kind:'patch',x:left,y:top,w,h,...compress?pixelPayload(rgba):{rgba}}
  }
  return {move,patch}
}

// A sequence of nested translucent strokes yields a pressure-sensitive
// soft edge without introducing a new archive format. The innermost pass
// brings cumulative removal to the requested opacity, including 100%.
export function featherEraser(path:Sample[],size:number,opacity:number,clip?:Rect[]):Stroke[]{
  const rings=Math.max(1,Math.min(12,Math.round(size/3)))
  const passes:Stroke[]=[]
  let removed=0
  for(let i=1;i<=rings;i++){
    const t=i/rings
    const target=opacity*t*t*(3-2*t)
    const alpha=(target-removed)/(1-removed)
    passes.push({points:path,size:size*(rings-i+1)/rings,opacity:alpha,color:'#000000',erase:true,...clip?{clip}:{}})
    removed=target
  }
  return passes
}

// Clip a stroke to a lasso with integer spans. Avoid tracing a second
// marching-ants path when only a mask for saving and replay is needed.
export function fxClip(mask:Uint8Array,width:number){
  const spans:Rect[]=[]
  for(let i=0;i<mask.length;){
    if(!mask[i]){i++;continue}
    const start=i
    do{i++}while(i%width&&mask[i])
    const x=start%width,y=Math.floor(start/width),w=i-start
    const last=spans.at(-1)
    if(last&&last.x===x&&last.w===w&&last.y+last.h===y)last.h++
    else spans.push({x,y,w,h:1})
  }
  return spans
}
