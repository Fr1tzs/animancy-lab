import {nibPoint} from './strokes.ts'
import type {Project,Stroke,Sample,Frame,Cel,Rect,Patch} from './project.ts'
import {pixelPayload,unpackPixels,maskSelection,selectionCuts,type Lasso} from './selection.ts'
import {onionFrames,type OnionRange} from './onion.ts'

function buffer(){
  const c=document.createElement('canvas')
  c.width=1920;c.height=1080
  return c.getContext('2d')!
}
// A background thumbnail or export must never overwrite the live pen/move mask.
const layerBuffer=buffer(), ink=buffer(), replay=buffer()
const cache=new Map<Frame,HTMLCanvasElement>()
let viewLayers:Project['layers']|undefined

export function tipDiameter(size:number,pressure:number){
  return size*(.12+.88*pressure)
}

// Build one opaque mask per stroke so overlap doesn't increase opacity.
export function segment(a:Sample,b:Sample,line:Stroke,mask=ink){
  const width=(p:Sample)=>tipDiameter(line.size,p.pressure)
  mask.strokeStyle=mask.fillStyle=line.color
  mask.lineCap='round'
  mask.lineWidth=(width(a)+width(b))/2
  const {nib}=line
  const from=nib?nibPoint(a.x,a.y,nib):a
  const to=nib?nibPoint(b.x,b.y,nib):b
  if(nib){
    mask.save()
    mask.rotate(nib.angle)
    mask.scale(1,nib.aspect)
  }
  mask.beginPath();mask.moveTo(from.x,from.y);mask.lineTo(to.x,to.y);mask.stroke()
  mask.beginPath();mask.arc(to.x,to.y,width(b)/2,0,2*Math.PI);mask.fill()
  if(nib)mask.restore()
}
export function startMask(){ink.clearRect(0,0,1920,1080)}
const clipPaths=new WeakMap<Rect[],Path2D>()
function stamp(line:Stroke,target=layerBuffer,mask=ink){
  if(line.clip){
    let path=clipPaths.get(line.clip)
    if(!path){
      path=new Path2D()
      for(const r of line.clip)path.rect(r.x,r.y,r.w,r.h)
      clipPaths.set(line.clip,path)
    }
    target.save();target.clip(path)
  }
  target.globalAlpha=line.opacity
  target.globalCompositeOperation=line.erase?'destination-out':'source-over'
  target.drawImage(mask.canvas,0,0)
  if(line.clip)target.restore()
}
function drawLayer(out:CanvasRenderingContext2D,cel:Cel){
    if(!cel.length)return
    if(cel===preparedCel && out!==active){
      out.drawImage(active.canvas,0,0)
      return
    }
    layerBuffer.clearRect(0,0,layerBuffer.canvas.width,layerBuffer.canvas.height)
    for(const line of cel){
      if('kind' in line){
        const {x,y,w,h,runs,rgba}=line
        if(!runs&&!rgba)layerBuffer.clearRect(x,y,w,h)
        else{
          const pixels=replay.createImageData(w,h)
          if(rgba)pixels.data.set(rgba)
          else unpackPixels(runs!,pixels.data)
          replay.putImageData(pixels,0,0)
          layerBuffer.globalAlpha=1;layerBuffer.globalCompositeOperation=line.behind?'destination-over':'source-over'
          layerBuffer.drawImage(replay.canvas,0,0,w,h,x,y,w,h)
        }
        continue
      }
      replay.clearRect(0,0,replay.canvas.width,replay.canvas.height)
      line.points.forEach((b,j)=>segment(line.points[j-1]??b,b,line,replay))
      stamp(line,layerBuffer,replay)
    }
    out.drawImage(layerBuffer.canvas,0,0)
}
// Read artwork only. The display canvas includes onion skins and previews.
export function fillSource(p:Project,index:number,layer:number,visible:boolean){
  if(visible||p.layers.length===1)return raster(p,index).getContext('2d')!.getImageData(0,0,p.width,p.height).data
  ink.clearRect(0,0,p.width,p.height)
  drawLayer(ink,p.frames[index].cels[layer])
  return ink.getImageData(0,0,p.width,p.height).data
}
export function copyRegion(cel:Cel,r:Rect,lasso?:Lasso):Patch|undefined{
  const out=buffer()
  drawLayer(out,cel)
  const data=out.getImageData(r.x,r.y,r.w,r.h).data
  if(lasso)maskSelection(data,lasso)
  if(!data.some((a,i)=>i%4===3&&a))return
  return {kind:'patch',x:r.x,y:r.y,w:r.w,h:r.h,...pixelPayload(data)}
}
// Borrowed until eviction. Callers draw immediately or take a PNG snapshot.
const spare:HTMLCanvasElement[]=[]
export function raster(p:Project,index:number){
  if(viewLayers!==p.layers){
    spare.push(...cache.values())
    cache.clear()
    viewLayers=p.layers
  }
  const frame=p.frames[index]
  // Reopening a project recreates frame wrappers. Timing can vary while
  // every layer still points to the same immutable drawing. Reuse those
  // pixels by identity only, within the existing five-entry cache.
  let key=frame
  if(!cache.has(frame)){
    for(const candidate of cache.keys()){
      if(frame.cels.every((cel,i)=>cel===candidate.cels[i])){
        key=candidate
        break
      }
    }
  }
  const hit=cache.get(key)
  if(hit){
    cache.delete(key)
    cache.set(frame,hit)
    return hit
  }
  if(cache.size>=5){
    const oldest=cache.keys().next().value!
    spare.push(cache.get(oldest)!)
    cache.delete(oldest)
  }
  const surface=spare.pop()
  const out=surface?.getContext('2d')??buffer()
  if(surface)out.clearRect(0,0,p.width,p.height)
  frame.cels.forEach((cel,i)=>{if(p.layers[i].visible)drawLayer(out,cel)})
  cache.set(frame,out.canvas)
  return out.canvas
}
// Prepare lower, active and upper layers once per pen-down.
const below=buffer(),active=buffer(),above=buffer()
let preparedCel:Cel|undefined

// Only the live pen mask may be appended. Selection previews invalidate this cache.
export function finishStroke(previous:Cel,next:Cel,line:Stroke){
  if(previous!==preparedCel)return
  stamp(line,active)
  preparedCel=next
}
export function prepare(p:Project,index:number,layer:number,onion:OnionRange){
  for(const ctx of [below,above])ctx.clearRect(0,0,p.width,p.height)
  if(onion.enabled)ghost(below,p,index,onion)
  const current=p.frames[index].cels[layer]
  if(current!==preparedCel){
    active.globalAlpha=1;active.globalCompositeOperation='source-over'
    active.clearRect(0,0,p.width,p.height)
    drawLayer(active,current)
    preparedCel=current
  }
  p.frames[index].cels.forEach((cel,i)=>{
    if(i!==layer&&p.layers[i].visible)drawLayer(i<layer?below:above,cel)
  })
  startMask()
}
// The temporary cel is never cached or saved. Only pointer-up commits it.
export function previewObjects(ctx:CanvasRenderingContext2D,cel:Cel){
  ctx.clearRect(0,0,1920,1080)
  ctx.drawImage(below.canvas,0,0)
  drawLayer(ctx,cel)
  ctx.drawImage(above.canvas,0,0)
}
export function preview(ctx:CanvasRenderingContext2D,line:Stroke){
  layerBuffer.globalAlpha=1;layerBuffer.globalCompositeOperation='copy'
  layerBuffer.drawImage(active.canvas,0,0)
  stamp(line)
  ctx.clearRect(0,0,1920,1080)
  for(const part of [below,layerBuffer,above])ctx.drawImage(part.canvas,0,0)
}
// Reuse the three layer buffers during a drag, even on a complex drawing.
export function prepareMove(p:Project,index:number,layer:number,onion:OnionRange,patch:Patch,base:Cel|undefined,lasso?:Lasso){
  prepare(p,index,layer,onion)
  preparedCel=undefined
  if(base){
    active.globalAlpha=1;active.globalCompositeOperation='source-over'
    active.clearRect(0,0,p.width,p.height)
    drawLayer(active,base)
  }else for(const r of selectionCuts(patch,lasso))active.clearRect(r.x,r.y,r.w,r.h)
  const pixels=ink.createImageData(patch.w,patch.h)
  if(patch.rgba)pixels.data.set(patch.rgba)
  else unpackPixels(patch.runs!,pixels.data)
  ink.putImageData(pixels,0,0)
}
export function previewMove(ctx:CanvasRenderingContext2D,r:Rect,m?:DOMMatrix){
  ctx.clearRect(0,0,1920,1080)
  ctx.drawImage(below.canvas,0,0)
  ctx.drawImage(active.canvas,0,0)
  ctx.save()
  if(m)ctx.transform(m.a,m.b,m.c,m.d,m.e,m.f)
  ctx.drawImage(ink.canvas,0,0,r.w,r.h,r.x,r.y,r.w,r.h)
  ctx.restore()
  ctx.drawImage(above.canvas,0,0)
}
// Keep just one composite. A long range must not rerasterize on every pen-down.
const ghosts=buffer()
let lastGhosts:{layers:Project['layers'],frames:Frame[],offsets:number[]}|undefined
export function ghost(ctx:CanvasRenderingContext2D,p:Project,index:number,range:OnionRange){
  const samples=onionFrames(range,index,p.frames.length)
  if(!samples.length)return
  const previous=lastGhosts
  if(previous && previous.layers===p.layers && previous.frames.length===samples.length &&
    samples.every((s,i)=>previous.frames[i]===p.frames[s.index] && previous.offsets[i]===s.index-index)){
    ctx.drawImage(ghosts.canvas,0,0)
    return
  }
  ghosts.clearRect(0,0,p.width,p.height)
  for(const sample of samples){
    const adjacent=raster(p,sample.index)
    layerBuffer.globalAlpha=1;layerBuffer.globalCompositeOperation='copy'
    layerBuffer.drawImage(adjacent,0,0)
    layerBuffer.globalCompositeOperation='source-in'
    layerBuffer.fillStyle=sample.side==='before'?'#7552eb':'#fd6547'
    layerBuffer.fillRect(0,0,p.width,p.height)
    ghosts.globalAlpha=sample.opacity
    ghosts.drawImage(layerBuffer.canvas,0,0)
  }
  lastGhosts={layers:p.layers,frames:samples.map(s=>p.frames[s.index]),offsets:samples.map(s=>s.index-index)}
  ctx.drawImage(ghosts.canvas,0,0)
}
