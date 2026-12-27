import {defaultSize} from './project.ts'
import type {Rect,Patch,State} from './project.ts'
import {changeCel} from './project.ts'

// Stop expanding high-detail regions as soon as raw bytes are cheaper.
export function pixelPayload(data:Uint8ClampedArray):Pick<Patch,'runs'|'rgba'>{
  const runs=packPixels(data,Math.max(64,data.length/8))
  return runs ? {runs} : {rgba:data}
}
export function packPixels(data:Uint8ClampedArray):number[]
export function packPixels(data:Uint8ClampedArray,limit:number):number[]|undefined
export function packPixels(data:Uint8ClampedArray,limit=Infinity){
  const runs:number[]=[]
  for(let i=0;i<data.length;i+=4){
    const rgba=((data[i]<<24)|(data[i+1]<<16)|(data[i+2]<<8)|data[i+3])>>>0
    if(runs.at(-1)===rgba)runs[runs.length-2]++
    else if(runs.length>=limit)return undefined
    else runs.push(1,rgba)
  }
  return runs
}
export function unpackPixels(runs:number[],out:Uint8ClampedArray){
  let j=0
  for(let i=0;i<runs.length;i+=2){
    const color=runs[i+1]
    for(let count=runs[i];count>0;count--){
      out[j++]=color>>>24;out[j++]=(color>>>16)&255
      out[j++]=(color>>>8)&255;out[j++]=color&255
    }
  }
}
export function shiftRect(r:Rect,dx:number,dy:number,size=defaultSize):Rect{
  return {w:r.w,h:r.h,x:Math.min(size.width-r.w,Math.max(0,r.x+Math.round(dx))),
    y:Math.min(size.height-r.h,Math.max(0,r.y+Math.round(dy)))}
}
export type Point={x:number,y:number}
export type Lasso={bounds:Rect,path:string,spans:Rect[]}

// Intersect each pixel row at its center. Even-odd pairs match the SVG outline,
// including self-crossings. Store local rectangles so a move needs no new file format.
export function makeLasso(points:Point[]):Lasso|undefined{
  if(points.length<3)return
  const rows=new Map<number,number[]>()
  let a=points[points.length-1]
  for(const b of points){
    const end=Math.ceil(Math.max(a.y,b.y)-.5)
    for(let y=Math.ceil(Math.min(a.y,b.y)-.5);y<end;y++){
      const x=Math.ceil(a.x+(y+.5-a.y)*(b.x-a.x)/(b.y-a.y)-.5)
      if(!rows.has(y))rows.set(y,[])
      rows.get(y)!.push(x)
    }
    a=b
  }
  let left=Infinity,top=Infinity,right=0,bottom=0
  const spans:Rect[]=[]
  for(const y of [...rows.keys()].sort((a,b)=>a-b)){
    const xs=rows.get(y)!.sort((a,b)=>a-b)
    for(let i=0;i+1<xs.length;i+=2){
      const x=xs[i],w=xs[i+1]-x
      if(!w)continue
      left=Math.min(left,x);right=Math.max(right,x+w)
      top=Math.min(top,y);bottom=y+1
      const last=spans.at(-1)
      if(last&&last.x===x&&last.w===w&&last.y+last.h===y)last.h++
      else spans.push({x,y,w,h:1})
    }
  }
  if(right-left<2||bottom-top<2)return
  for(const span of spans){span.x-=left;span.y-=top}
  const path='M'+points.map(p=>(p.x-left)+','+(p.y-top)).join(' ')+'Z'
  return {bounds:{x:left,y:top,w:right-left,h:bottom-top},spans,path}
}

export function containsPoint(r:Rect,x:number,y:number,lasso?:Lasso):boolean{
  if(x<r.x||x>=r.x+r.w||y<r.y||y>=r.y+r.h)return false
  return !lasso||lasso.spans.some(span=>containsPoint(span,x-r.x,y-r.y))
}

// Keep original RGBA, including partially transparent ink. The same spans
// drive the preview and source cut, so boundary pixels cannot be lost twice.
export function maskSelection(data:Uint8ClampedArray,lasso:Lasso){
  const width=lasso.bounds.w
  let offset=0
  for(const span of lasso.spans){
    for(let row=span.y;row<span.y+span.h;row++){
      const start=(row*width+span.x)*4
      data.fill(0,offset,start)
      offset=start+span.w*4
    }
  }
  data.fill(0,offset)
}

export function selectionCuts(r:Rect,lasso?:Lasso):Patch[]{
  if(!lasso)return [{kind:'patch',x:r.x,y:r.y,w:r.w,h:r.h}]
  return lasso.spans.map(span=>({kind:'patch',...span,x:r.x+span.x,y:r.y+span.y}))
}

export function positionPatch(s:State,patch:Patch,where:Rect,mode:'paste'|'move'|'reposition',lasso?:Lasso){
  const placed:Patch={...patch,x:where.x,y:where.y}
  return changeCel(s,cel=>{
    if(mode==='reposition')return [...cel.slice(0,-1),placed]
    if(mode==='move')return [...cel,...selectionCuts(patch,lasso),placed]
    return [...cel,placed]
  })
}
