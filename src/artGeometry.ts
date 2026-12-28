import {changeCel,type Patch,type State} from './project.ts'
import {containsPoint,type Point} from './selection.ts'

export const captionFonts=['sans-serif','serif','monospace','cursive'] as const
export type Caption={
  words:string,font:typeof captionFonts[number],size:number,color:string,balloon:boolean,
  left:number,top:number
}
export type CaptionPatch=Patch & {caption:Caption}

// Pixels are the portable appearance. The optional recipe lets the artist
// re-typeset a caption even after saving, without requiring fonts on load.
export function hasCaption(p:Patch):p is CaptionPatch{
  const c=(p as CaptionPatch).caption
  return !!c&&typeof c.words==='string'&&c.words.length<=500&&captionFonts.includes(c.font)&&
    Number.isInteger(c.size)&&c.size>=8&&c.size<=256&&typeof c.balloon==='boolean'&&
    typeof c.color==='string'&&/^#[0-9a-f]{6}$/i.test(c.color)&&
    Number.isFinite(c.left)&&Number.isFinite(c.top)&&Math.abs(c.left)<=3840&&Math.abs(c.top)<=2160
}

export function captionAt(state:State,point:Point){
  const cel=state.project.frames[state.frame].cels[state.layer]
  for(let i=cel.length-1;i>=0;i--){
    const op=cel[i]
    if(!('kind' in op)||!containsPoint(op,point.x,point.y))continue
    // Clear operations above a deleted caption must prevent reopening it.
    if(!op.runs&&!op.rgba)return
    if(hasCaption(op))return op
  }
}

// An in-place edit keeps newer marks above the caption. If undo, a frame
// switch or a layer change invalidated the target, never silently append it.
export function setCaption(state:State,patch:CaptionPatch,previous?:CaptionPatch){
  const cel=state.project.frames[state.frame].cels[state.layer]
  const index=previous?cel.lastIndexOf(previous):cel.length
  if(index<0)return
  return changeCel(state,()=>[...cel.slice(0,index),patch,...cel.slice(index+1)])
}

export function dragBounds(a:Point,b:Point,pad=0){
  return {x:Math.min(a.x,b.x)-pad,y:Math.min(a.y,b.y)-pad,
    w:Math.abs(a.x-b.x)+2*pad,h:Math.abs(a.y-b.y)+2*pad}
}

// A fixed bounding box means reversing a drag does not mirror the polygon.
export function polygonPoints(a:Point,b:Point,sides:number){
  const {x,y,w,h}=dragBounds(a,b)
  const count=Math.max(3,Math.min(16,Math.round(sides)))
  return Array.from({length:count},(_,i)=>{
    const angle=i*2*Math.PI/count
    return {x:x+w*(1+Math.sin(angle))/2,y:y+h*(1-Math.cos(angle))/2}
  })
}

export function stampBounds(center:Point,width:number,height:number,angle:number){
  const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle))
  const w=width*c+height*s+4,h=height*c+width*s+4
  return {x:center.x-w/2,y:center.y-h/2,w,h}
}

// Trim transparent margins from a captured layer so its longest inked
// dimension, rather than the document width, matches the stamp size.
export function inkBox(data:Uint8ClampedArray,width:number){
  let left=width,top=Infinity,right=-1,bottom=-1
  for(let i=3;i<data.length;i+=4){
    if(!data[i])continue
    const pixel=i>>>2,x=pixel%width,y=Math.floor(pixel/width)
    left=Math.min(left,x);right=Math.max(right,x)
    top=Math.min(top,y);bottom=y
  }
  if(right<0)return
  return {x:left,y:top,w:right-left+1,h:bottom-top+1}
}

// Stamp phases follow the source timeline, including holds. A held drawing
// remains a single drawing. Sampling at its start avoids changing its timing.
export function stampSequence(state:State,patches:(Patch|undefined)[],holds:number[],sourceFps:number,speed:number,loop:boolean){
  const {project,frame,layer}=state
  const frames=project.frames.slice()
  const start=frames[frame]
  let duration=0
  const ends=holds.map(count=>duration+=count)
  const rate=sourceFps*speed/project.fps
  if(!(duration>0&&rate>0)||!patches.some(Boolean))return
  let elapsed=0
  let painted=false
  // Add only the missing tail of one pass. Loop repeats through the
  // remaining drawings if the existing sequence is longer than the stamp.
  for(let i=frame;elapsed<duration||(loop&&i<project.frames.length);i++){
    if(i>=1000)return
    const current=frames[i]??{...start,hold:1}
    const source=ends.findIndex(end=>end>elapsed%duration)
    const patch=patches[source]
    const cels=current.cels.slice()
    if(patch){
      cels[layer]=[...cels[layer],patch]
      painted=true
    }
    frames[i]={...current,cels}
    elapsed+=rate*current.hold
  }
  if(!painted)return
  return {...state,project:{...project,formatVersion:2 as const,frames}}
}
