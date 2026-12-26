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
export function shiftRect(r:Rect,dx:number,dy:number):Rect{
  return {w:r.w,h:r.h,x:Math.min(1920-r.w,Math.max(0,r.x+Math.round(dx))),
    y:Math.min(1080-r.h,Math.max(0,r.y+Math.round(dy)))}
}
export function positionPatch(s:State,patch:Patch,where:Rect,mode:'paste'|'move'|'reposition'){
  const placed:Patch={...patch,x:where.x,y:where.y}
  return changeCel(s,cel=>{
    if(mode==='reposition')return [...cel.slice(0,-1),placed]
    if(mode==='move')return [...cel,{kind:'patch',x:patch.x,y:patch.y,w:patch.w,h:patch.h},placed]
    return [...cel,placed]
  })
}
