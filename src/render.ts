import type {Project,Stroke,Sample,Frame,Cel,Rect,Patch} from './project.ts'
import {packPixels,unpackPixels} from './selection.ts'
import {onionFrames,type OnionRange} from './onion.ts'

function buffer(){
  const c=document.createElement('canvas')
  c.width=1920;c.height=1080
  return c.getContext('2d')!
}
const layerBuffer=buffer(), ink=buffer()
const cache=new Map<Frame,HTMLCanvasElement>()
let viewLayers:Project['layers']|undefined

export function tipDiameter(size:number,pressure:number){
  return size*(.12+.88*pressure)
}

// Build one opaque mask per stroke so overlap doesn't increase opacity.
export function segment(a:Sample,b:Sample,line:Stroke){
  const width=(p:Sample)=>tipDiameter(line.size,p.pressure)
  ink.strokeStyle=ink.fillStyle=line.color
  ink.lineCap='round'
  ink.lineWidth=(width(a)+width(b))/2
  ink.beginPath();ink.moveTo(a.x,a.y);ink.lineTo(b.x,b.y);ink.stroke()
  ink.beginPath();ink.arc(b.x,b.y,width(b)/2,0,2*Math.PI);ink.fill()
}
export function startMask(){ink.clearRect(0,0,1920,1080)}
function stamp(line:Stroke){
  layerBuffer.globalAlpha=line.opacity
  layerBuffer.globalCompositeOperation=line.erase?'destination-out':'source-over'
  layerBuffer.drawImage(ink.canvas,0,0)
}
function drawLayer(out:CanvasRenderingContext2D,cel:Cel){
    if(!cel.length)return
    layerBuffer.clearRect(0,0,layerBuffer.canvas.width,layerBuffer.canvas.height)
    for(const line of cel){
      if('kind' in line){
        const {x,y,w,h,runs}=line
        if(!runs)layerBuffer.clearRect(x,y,w,h)
        else{
          const pixels=ink.createImageData(w,h)
          unpackPixels(runs,pixels.data)
          ink.putImageData(pixels,0,0)
          layerBuffer.globalAlpha=1;layerBuffer.globalCompositeOperation='source-over'
          layerBuffer.drawImage(ink.canvas,0,0,w,h,x,y,w,h)
        }
        continue
      }
      startMask()
      line.points.forEach((b,j)=>segment(line.points[j-1]??b,b,line))
      stamp(line)
    }
    out.drawImage(layerBuffer.canvas,0,0)
}
export function copyRegion(cel:Cel,r:Rect):Patch|undefined{
  const out=buffer()
  drawLayer(out,cel)
  const data=out.getImageData(r.x,r.y,r.w,r.h).data
  if(!data.some((a,i)=>i%4===3&&a))return
  return {kind:'patch',x:r.x,y:r.y,w:r.w,h:r.h,runs:packPixels(data)}
}
export function raster(p:Project,index:number){
  if(viewLayers!==p.layers){cache.clear();viewLayers=p.layers}
  const frame=p.frames[index]
  const hit=cache.get(frame)
  if(hit)return hit
  const out=buffer()
  frame.cels.forEach((cel,i)=>{if(p.layers[i].visible)drawLayer(out,cel)})
  if(cache.size>=5)cache.delete(cache.keys().next().value!)
  cache.set(frame,out.canvas)
  return out.canvas
}
// Prepare lower, active and upper layers once per pen-down.
const below=buffer(),active=buffer(),above=buffer()
export function prepare(p:Project,index:number,layer:number,onion:OnionRange){
  for(const ctx of [below,active,above])ctx.clearRect(0,0,p.width,p.height)
  if(onion.enabled)ghost(below,p,index,onion)
  p.frames[index].cels.forEach((cel,i)=>{
    if(p.layers[i].visible)drawLayer(i<layer?below:i===layer?active:above,cel)
  })
  startMask()
}
export function preview(ctx:CanvasRenderingContext2D,line:Stroke){
  layerBuffer.globalAlpha=1;layerBuffer.globalCompositeOperation='copy'
  layerBuffer.drawImage(active.canvas,0,0)
  stamp(line)
  ctx.clearRect(0,0,1920,1080)
  for(const part of [below,layerBuffer,above])ctx.drawImage(part.canvas,0,0)
}
// Reuse the three layer buffers during a drag, even on a complex drawing.
export function prepareMove(p:Project,index:number,layer:number,onion:OnionRange,patch:Patch,reposition:boolean){
  prepare(p,index,layer,onion)
  if(reposition){
    active.clearRect(0,0,p.width,p.height)
    drawLayer(active,p.frames[index].cels[layer].slice(0,-1))
  }else active.clearRect(patch.x,patch.y,patch.w,patch.h)
  const pixels=ink.createImageData(patch.w,patch.h)
  unpackPixels(patch.runs!,pixels.data)
  ink.putImageData(pixels,0,0)
}
export function previewMove(ctx:CanvasRenderingContext2D,r:Rect){
  ctx.clearRect(0,0,1920,1080)
  ctx.drawImage(below.canvas,0,0)
  ctx.drawImage(active.canvas,0,0)
  ctx.drawImage(ink.canvas,0,0,r.w,r.h,r.x,r.y,r.w,r.h)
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
