import {continueDrawing} from './project.ts'
import type {Nib,Patch,Rect,Sample,State,Stroke} from './project.ts'
import {pixelPayload} from './selection.ts'
import {nibPoint} from './strokes.ts'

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
  function dab(x:number,y:number,pressure:number,travel:number){
    const radius=Math.max(1,size*(.12+.88*pressure)*.5)
    const x0=Math.max(0,Math.floor(x-radius)),x1=Math.min(width,Math.ceil(x+radius))
    const y0=Math.max(0,Math.floor(y-radius)),y1=Math.min(height,Math.ceil(y+radius))
    let sumR=0,sumG=0,sumB=0,weight=0,area=0
    for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
      const pixel=j*width+i
      if(mask&&!mask[pixel])continue
      const dx=i+.5-x,dy=j+.5-y
      const q=nib?nibPoint(dx,dy,nib):{x:dx,y:dy}
      const falloff=1-(q.x*q.x+q.y*q.y)/(radius*radius)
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
      if(a===1&&Math.round(red)===source[offset]&&Math.round(green)===source[offset+1]&&Math.round(blue)===source[offset+2])continue
      // Composite successive dabs in an independent layer. Saving only the
      // overlay avoids replacing editable ink inside the stroke's bounds.
      const alpha=load*falloff*strength*Math.min(1,travel/radius)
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
    const step=Math.max(1,size*(nib?.aspect??1)*.15)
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

export type MagicKind='trail'|'living'|'pulse'

// Draw a moving streak or a looping variation of a line. Every generated
// stroke is a standard editable object, including the selected nib and clip.
export function magicStroke(line:Stroke,style:'trail'|'living',phase:number):Stroke{
  const points=line.points
  if(style==='living'){
    const wave=phase*2*Math.PI
    const amount=Math.min(24,Math.max(3,line.size*.45))
    return {...line,points:points.map(p=>({
      ...p,x:p.x+amount*Math.cos(p.y*.04+wave),y:p.y+amount*Math.sin(p.x*.04+wave)
    }))}
  }
  const end=Math.min(points.length,Math.floor(points.length*phase)+1)
  const start=Math.max(0,end-Math.ceil(points.length*.4))
  const trail=points.slice(start,end)
  return {...line,points:trail.map((p,i)=>({...p,pressure:p.pressure*(i+1)/trail.length}))}
}

// Preserve the connected region and animate only its colour. Dense masks
// stay dense, while a full page of flat colour stays a two-number run.
export function pulseFill(patch:Patch,color:string,phase:number):Patch{
  const rgb=parseInt(color.slice(1),16)
  const r=rgb>>16,g=rgb>>8&255,b=rgb&255
  const target=r*.3+g*.59+b*.11<128?255:0
  const weight=.24*(1-Math.cos(phase*Math.PI*2))
  const tint=(channel:number)=>Math.round(channel+(target-channel)*weight)
  const packed=(tint(r)<<24|tint(g)<<16|tint(b)<<8|255)>>>0
  if(patch.runs)return {...patch,runs:patch.runs.map((value,i)=>i%2&&value?packed:value)}
  const rgba=patch.rgba!.slice()
  for(let i=0;i<rgba.length;i+=4)if(rgba[i+3]){
    rgba[i]=packed>>>24
    rgba[i+1]=packed>>>16&255
    rgba[i+2]=packed>>>8&255
  }
  return {...patch,rgba}
}

// Apply the effect over existing drawings, extending only beyond the end
// with copies of the original last pose. Never copy a generated mark forward.
export function animateMarks(state:State,count:number,make:(index:number)=>Stroke|Patch):State|undefined{
  const {project,layer,frame}=state
  if(count<2||frame+count>1000)return
  const frames=project.frames.slice()
  let formatVersion=project.formatVersion
  for(let i=0;i<count;i++){
    const target=project.frames[frame+i]??continueDrawing(project)
    const cels=target.cels.slice()
    const mark=make(i)
    if('kind' in mark)formatVersion=2
    cels[layer]=[...cels[layer],mark]
    frames[frame+i]={...target,cels}
  }
  return {...state,project:{...project,frames,formatVersion}}
}
