import {defaultSize} from './project.ts'
import type {Rect} from './project.ts'
import type {Lasso} from './selection.ts'

export type Area={box:Rect,shape?:Lasso}
export function strips({box,shape}:Area):Rect[]{
  if(!shape)return [box]
  return shape.spans.map(r=>({...r,x:r.x+box.x,y:r.y+box.y}))
}
export function maskBytes(area:Area,size=defaultSize){
  const data=new Uint8Array(size.width*size.height)
  for(const r of strips(area)){
    for(let y=r.y;y<r.y+r.h;y++)data.fill(1,y*size.width+r.x,y*size.width+r.x+r.w)
  }
  return data
}

// Trace only the edges separating selected and unselected pixels.
// Stitch them into loops so even holes get continuous marching ants.
export function fromMask(data:Uint8Array,size=defaultSize):Area|undefined{
  const stride=size.width+1
  let left=size.width,right=0,top=size.height,bottom=0
  const spans:Rect[]=[]
  const edges=new Map<number,number[]>()
  function edge(a:number,b:number){
    const ends=edges.get(a)
    if(ends)ends.push(b)
    else edges.set(a,[b])
  }
  for(let y=0;y<size.height;y++){
    const row=y*size.width
    for(let x=0;x<size.width;){
      if(!data[row+x]){x++;continue}
      const start=x
      while(x<size.width&&data[row+x]){
        const i=row+x,v=i+y
        if(!data[i-size.width])edge(v,v+1)
        if(!data[i+size.width])edge(v+stride+1,v+stride)
        x++
      }
      edge(row+y+start+stride,row+y+start)
      edge(row+y+x,row+y+x+stride)
      left=Math.min(left,start);right=Math.max(right,x)
      top=Math.min(top,y);bottom=y+1
      const last=spans.at(-1)
      if(last&&last.x===start&&last.w===x-start&&last.y+last.h===y)last.h++
      else spans.push({x:start,y,w:x-start,h:1})
    }
  }
  if(!spans.length)return
  const box={x:left,y:top,w:right-left,h:bottom-top}
  if(spans.length===1)return {box}
  let path=''
  for(const start of edges.keys()){
    while(edges.has(start)){
      let i=start,dir=0
      do{
        const ends=edges.get(i)!
        const next=ends.pop()!
        if(!ends.length)edges.delete(i)
        if(dir!==next-i)path+=(dir?'L':'M')+(i%stride-left)+' '+(Math.floor(i/stride)-top)
        dir=next-i;i=next
      }while(i!==start)
      path+='Z'
    }
  }
  for(const r of spans){r.x-=left;r.y-=top}
  return {box,shape:{bounds:box,spans,path}}
}

export function combineArea(area:Area,other?:Area,remove=false,size=defaultSize){
  const data=maskBytes(area,size)
  if(!other){
    for(let i=0;i<data.length;i++)data[i]^=1
  }else for(const r of strips(other)){
    for(let y=r.y;y<r.y+r.h;y++)data.fill(remove?0:1,y*size.width+r.x,y*size.width+r.x+r.w)
  }
  return fromMask(data,size)
}
