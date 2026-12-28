import {hasCaption} from './artGeometry.ts'
import type {Cel,Patch,State,Stroke} from './project.ts'

export type PrismPreset='prism'|'mono'|'warm'|'wobble'

// Work on RGB only, with the original alpha (including clear pixels) intact.
// Packed colour here is 0xRRGGBB. Saved runs add a final alpha byte.
function tintInk(rgb:number,effect:PrismPreset,amount:number){
  const r=rgb>>>16,g=rgb>>>8&255,b=rgb&255
  const gray=.299*r+.587*g+.114*b
  const mix=(old:number,next:number)=>Math.round(old+(Math.min(255,next)-old)*amount)
  if(effect==='prism')return (mix(r,g)<<16)|(mix(g,b)<<8)|mix(b,r)
  const warm=effect==='warm'
  return (mix(r,warm?gray*1.13+23:gray)<<16)|
    (mix(g,warm?gray*.98+9:gray)<<8)|mix(b,warm?gray*.76:gray)
}

function tintPixels(patch:Patch,effect:PrismPreset,amount:number):Patch{
  // The recipe must match the preview when the artist reopens a caption.
  if(hasCaption(patch)){
    const rgb=tintInk(parseInt(patch.caption.color.slice(1),16),effect,amount)
    const caption={...patch.caption,color:'#'+rgb.toString(16).padStart(6,'0')}
    patch=Object.assign({},patch,{caption})
  }
  if(patch.runs){
    const runs=patch.runs.map((v,i)=>i%2&&v&255?(tintInk(v>>>8,effect,amount)<<8|v&255)>>>0:v)
    return {...patch,runs}
  }
  if(!patch.rgba)return patch
  const rgba=patch.rgba.slice()
  for(let i=0;i<rgba.length;i+=4){
    if(!rgba[i+3])continue
    const rgb=tintInk(rgba[i]<<16|rgba[i+1]<<8|rgba[i+2],effect,amount)
    rgba[i]=rgb>>>16;rgba[i+1]=rgb>>>8&255;rgba[i+2]=rgb&255
  }
  return {...patch,rgba}
}

// Phase follows the timeline, not playback time. Holding a drawing holds
// the effect and reopening it never randomizes a finished animation.
function wobbleInk(line:Stroke,index:number,amount:number):Stroke{
  const phase=index*2.39996
  const points=line.points.map(p=>({
    ...p,x:p.x+amount*8*Math.cos(phase+p.y*.085+p.x*.014),
    y:p.y+amount*8*Math.sin(phase+p.x*.085-p.y*.014)
  }))
  return {...line,points}
}

export function prismAllowed(state:State){
  const layer=state.project.layers[state.layer]
  return layer.visible&&!layer.locked&&!layer.alphaLock
}

// Keep unchanged drawings shared across duplicate frames. Only a moving
// wobble must generate a distinct path at each drawing.
export function prismEdit(state:State,effect:PrismPreset,percent:number,all:boolean){
  if(!prismAllowed(state)||!Number.isFinite(percent)||percent<=0||percent>100)return state
  const {project,layer}=state,amount=percent/100
  const cache=new Map<Cel[number],Cel[number]>()
  function color(op:Cel[number]){
    const saved=cache.get(op)
    if(saved)return saved
    const result='kind' in op?tintPixels(op,effect,amount):op.erase?op:
      {...op,color:'#'+tintInk(parseInt(op.color.slice(1),16),effect,amount).toString(16).padStart(6,'0')}
    cache.set(op,result)
    return result
  }
  let changed=false
  const frames=project.frames.map((frame,index)=>{
    if(!all&&index!==state.frame)return frame
    const original=frame.cels[layer]
    const marks=effect==='wobble'
      ?original.map(op=>'kind' in op||op.erase?op:wobbleInk(op,index,amount))
      :original.map(color)
    if(marks.every((op,i)=>op===original[i]))return frame
    changed=true
    const cels=frame.cels.slice()
    cels[layer]=marks
    return {...frame,cels}
  })
  return changed?{...state,project:{...project,frames}}:state
}
