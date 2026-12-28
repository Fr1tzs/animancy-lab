import {defaultSize} from './project.ts'
import {nibPoint} from './strokes.ts'
import type {Cel,Stroke,Patch} from './project.ts'

type XY={x:number,y:number}
const bounds=new WeakMap<Stroke,number[]>()
function touchBounds(line:Stroke){
  let box=bounds.get(line)
  if(!box){
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
    for(const p of line.points){
      left=Math.min(left,p.x);right=Math.max(right,p.x)
      top=Math.min(top,p.y);bottom=Math.max(bottom,p.y)
    }
    box=[left-line.size,top-line.size,right+line.size,bottom+line.size]
    bounds.set(line,box)
  }
  return box
}
function touches(line:Stroke,x:number,y:number){
  const box=touchBounds(line)
  if(x<box[0]||y<box[1]||x>box[2]||y>box[3])return false
  if(line.clip&&!line.clip.some(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h))return false
  const {nib}=line
  const point=nib?nibPoint(x,y,nib):{x,y}
  let a=line.points[0]
  let from=nib?nibPoint(a.x,a.y,nib):a
  for(const b of line.points){
    const to=nib?nibPoint(b.x,b.y,nib):b
    const dx=to.x-from.x,dy=to.y-from.y
    const u=point.x-from.x,v=point.y-from.y
    const t=Math.max(0,Math.min(1,(u*dx+v*dy)/(dx*dx+dy*dy||1)))
    const r=line.size*(.12+.88*(a.pressure+b.pressure)/2)/2
    if((u-t*dx)**2+(v-t*dy)**2<=r*r)return true
    from=to
    a=b
  }
  return false
}
// A sweep can cross thousands of pixels. Index a compressed patch once
// rather than decoding its entire prefix at each contact.
const runEnds=new WeakMap<number[],Uint32Array>()
function covers(p:Patch,x:number,y:number){
  x=Math.floor(x)-p.x;y=Math.floor(y)-p.y
  if(x<0||x>=p.w||y<0||y>=p.h)return false
  const offset=y*p.w+x
  if(p.rgba)return p.rgba[offset*4+3]!==0
  if(!p.runs)return true // cleared by a selection move
  let ends=runEnds.get(p.runs)
  if(!ends){
    ends=new Uint32Array(p.runs.length/2)
    let end=0
    for(let i=0;i<ends.length;i++)ends[i]=end+=p.runs[2*i]
    runEnds.set(p.runs,ends)
  }
  let lo=0,hi=ends.length-1
  while(lo<hi){
    const mid=(lo+hi)>>>1
    if(offset<ends[mid])hi=mid
    else lo=mid+1
  }
  return (p.runs[lo*2+1]&255)!==0
}
// Hit the visible stroke at the original location. An erased gap must not
// remove distant ink, and a second pass over the same spot must not dig deeper.
function front(cel:Cel,x:number,y:number,nearby?:number[]){
  // Destination-over puts each new Behind mark below everything present
  // at that instant. An opaque cut ends the search for earlier artwork.
  let behind=-1
  for(let j=(nearby??cel).length-1;j>=0;j--){
    const i=nearby?nearby[j]:j
    const op=cel[i]
    if('kind' in op){
      if(!covers(op,x,y))continue
      if(op.behind){behind=-1;continue}
      return op.rgba||op.runs?-1:behind
    }
    if(!touches(op,x,y))continue
    if(op.behind){behind=i;continue}
    if(!op.erase)return i
    if(op.opacity===1)return behind
  }
  return behind
}
export function objectSweep(cel:Cel,mask?:Uint8Array,remainder?:(line:Stroke)=>Stroke|undefined,size=defaultSize){
  const removed=new Set<number>()
  // Cache only the current neighborhood for the duration of this drag.
  // Keep original indices and order so strokes hidden by a cut, eraser or
  // foreground patch stay hidden even as the sweep crosses a tile boundary.
  const tile=64
  let left=-tile,top=-tile
  const nearby:number[]=[]
  function candidates(x:number,y:number){
    if(x>=left&&x<left+tile&&y>=top&&y<top+tile)return nearby
    left=Math.floor(x/tile)*tile
    top=Math.floor(y/tile)*tile
    nearby.length=0
    for(let i=0;i<cel.length;i++){
      const op=cel[i]
      if('kind' in op){
        if(op.x>=left+tile||op.x+op.w<=left||op.y>=top+tile||op.y+op.h<=top)continue
      }else{
        const b=touchBounds(op)
        if(b[0]>=left+tile||b[2]<left||b[1]>=top+tile||b[3]<top)continue
      }
      nearby.push(i)
    }
    return nearby
  }
  let last:XY|undefined
  function visit(p:XY){
    const a=last??p
    const first=!last
    last=p
    const count=Math.max(1,Math.ceil(Math.hypot(p.x-a.x,p.y-a.y)))
    const before=removed.size
    for(let i=1;i<=count;i++){
      const x=a.x+(p.x-a.x)*i/count,y=a.y+(p.y-a.y)*i/count
      if(x<0||y<0||x>=size.width||y>=size.height)continue
      if(mask&&!mask[Math.floor(y)*size.width+Math.floor(x)])continue
      // A tap (also used by Line adjust) needs just one reverse hit test.
      const hit=front(cel,x,y,first||cel.length<24?undefined:candidates(x,y))
      if(hit>=0)removed.add(hit)
    }
    return before!==removed.size
  }
  return {visit,result:()=>removed.size?cel.flatMap((op,i):Cel=>{
    if(!removed.has(i))return [op]
    const keep=remainder?.(op as Stroke)
    return keep?[keep]:[]
  }):cel}
}
