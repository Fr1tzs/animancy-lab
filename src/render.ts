import {compositionPlan,needsComposition} from './compositing.ts'
import {nibPoint} from './strokes.ts'
import type {Project,Stroke,Sample,Frame,Cel,Rect,Patch} from './project.ts'
import {pixelPayload,unpackPixels,maskSelection,selectionCuts,type Lasso} from './selection.ts'
import {onionFrames,traceOffset,type OnionRange} from './onion.ts'

function buffer(width=1920,height=1080){
  const c=document.createElement('canvas')
  c.width=width;c.height=height
  return c.getContext('2d')!
}
// A background thumbnail or export must never overwrite the live pen/move mask.
const layerBuffer=buffer(), ink=buffer(1,1), replay=buffer()
const fullLayer=layerBuffer,fullReplay=replay
const cache=new Map<Frame,HTMLCanvasElement>()
let viewLayers:Project['layers']|undefined

export function tipDiameter(size:number,pressure:number){
  return size*(.12+.88*pressure)
}

// Build one opaque mask per stroke so overlap doesn't increase opacity.
function maskPath(mask:CanvasRenderingContext2D,line:Stroke,first:Sample,points:Sample[]){
  const {nib}=line
  mask.strokeStyle=mask.fillStyle=line.color
  mask.lineCap='round'
  if(nib){
    mask.save()
    mask.rotate(nib.angle)
    mask.scale(1,nib.aspect)
  }
  // Replay a complete stroke with one nib transform. Keep the individual
  // fills so that pressure, round caps and anti-aliased joins remain identical.
  let from=nib?nibPoint(first.x,first.y,nib):first
  let width=tipDiameter(line.size,first.pressure)
  for(const b of points){
    const to=nib?nibPoint(b.x,b.y,nib):b
    const next=tipDiameter(line.size,b.pressure)
    mask.lineWidth=(width+next)/2
    mask.beginPath();mask.moveTo(from.x,from.y);mask.lineTo(to.x,to.y);mask.stroke()
    mask.beginPath();mask.arc(to.x,to.y,next/2,0,2*Math.PI);mask.fill()
    from=to
    width=next
  }
  if(nib)mask.restore()
}
export function segment(a:Sample,b:Sample,line:Stroke,mask=ink){
  maskPath(mask,line,a,[b])
}
export function startMask(){ink.clearRect(0,0,ink.canvas.width,ink.canvas.height)}
const clipPaths=new WeakMap<Rect[],Path2D>()
function stamp(line:Stroke,target=layerBuffer,mask=ink,scale=1,area?:Rect){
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
  target.globalCompositeOperation=line.erase?'destination-out':line.atop?'source-atop':line.behind?'destination-over':'source-over'
  if(area){
    const {x,y,w,h}=area
    target.drawImage(mask.canvas,x,y,w,h,x,y,w,h)
  }else target.drawImage(mask.canvas,0,0,mask.canvas.width/scale,mask.canvas.height/scale)
  if(line.clip)target.restore()
}
// Only committed strokes reach replay. Cache their conservative pixel bounds,
// including a two-pixel antialiasing margin. Live strokes are still growing.
const replayBounds=new WeakMap<Stroke,Rect>()
function strokeBounds(line:Stroke){
  const hit=replayBounds.get(line)
  if(hit)return hit
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  for(const {x,y} of line.points){
    left=Math.min(left,x);top=Math.min(top,y)
    right=Math.max(right,x);bottom=Math.max(bottom,y)
  }
  const pad=line.size/2+2
  const x=Math.max(0,Math.floor(left-pad)),y=Math.max(0,Math.floor(top-pad))
  const w=Math.min(replay.canvas.width,Math.ceil(right+pad))-x
  const h=Math.min(replay.canvas.height,Math.ceil(bottom+pad))-y
  const area={x,y,w,h}
  replayBounds.set(line,area)
  return area
}
const thumbLayer=buffer(160,90),thumbMask=buffer(160,90)
// Borrow the last uncached playback surface until the next raster call.
// A playhead thumbnail must not request a second, full-quality render.
let playingFrame:{frame:Frame,layers:Project['layers'],surface:HTMLCanvasElement}|undefined

// Vector previews use small masks and never displace a playback frame.
// Pixel patches need native sampling, so use the regular compositor for them.
export function drawThumbnail(ctx:CanvasRenderingContext2D,p:Project,index:number,current:boolean){
  const frame=p.frames[index]
  ctx.clearRect(0,0,160,90)
  if(current&&playingFrame?.frame===frame&&playingFrame.layers===p.layers){
    ctx.drawImage(playingFrame.surface,0,0,160,90)
    return
  }
  if(current||needsComposition(p.layers)||frame.cels.some(cel=>cel.some(op=>'kind' in op))){
    ctx.drawImage(raster(p,index),0,0,160,90)
    return
  }
  const scale=160/p.width
  thumbLayer.setTransform(scale,0,0,scale,0,0)
  thumbMask.setTransform(scale,0,0,scale,0,0)
  frame.cels.forEach((cel,i)=>{
    if(p.layers[i].visible)drawLayer(ctx,cel,thumbLayer,thumbMask,scale)
  })
}
function drawLayer(out:CanvasRenderingContext2D,cel:Cel,layerBuffer=fullLayer,replay=fullReplay,scale=1){
    if(!cel.length)return
    if(scale===1 && cel===preparedCel && out!==active){
      out.drawImage(active.canvas,0,0)
      return
    }
    renderCel(cel,layerBuffer,replay,scale)
    out.drawImage(layerBuffer.canvas,0,0)
}
function renderCel(cel:Cel,layerBuffer:CanvasRenderingContext2D,replay:CanvasRenderingContext2D,scale=1){
    layerBuffer.clearRect(0,0,layerBuffer.canvas.width/scale,layerBuffer.canvas.height/scale)
    appendMarks(cel,layerBuffer,replay,scale)
}
// Blend and Soft only add operations to a cel. Replay these in isolation
// so the cost of a drag doesn't scale with every existing stroke.
function appendMarks(cel:Cel,layerBuffer:CanvasRenderingContext2D,replay:CanvasRenderingContext2D,scale=1){
    for(const line of cel){
      if('kind' in line){
        const {x,y,w,h,runs,rgba}=line
        if(!runs&&!rgba)layerBuffer.clearRect(x,y,w,h)
        else{
          const pixels=replay.createImageData(w,h)
          if(rgba)pixels.data.set(rgba)
          else unpackPixels(runs!,pixels.data)
          replay.putImageData(pixels,0,0)
          layerBuffer.globalAlpha=1;layerBuffer.globalCompositeOperation=line.atop?'source-atop':line.behind?'destination-over':'source-over'
          layerBuffer.drawImage(replay.canvas,0,0,w,h,x,y,w,h)
        }
        continue
      }
      const area=scale===1?strokeBounds(line):undefined
      if(area){
        if(area.w<=0||area.h<=0)continue
        replay.clearRect(area.x,area.y,area.w,area.h)
      }else replay.clearRect(0,0,replay.canvas.width/scale,replay.canvas.height/scale)
      if(line.points.length)maskPath(replay,line,line.points[0],line.points)
      stamp(line,layerBuffer,replay,scale,area)
    }
}

// One scratch mask for the entire stack. A clipped parent passes on its
// masked result. Never use the composite (which includes other layers) as
// a mask, and never mutate an immutable cached cel such as active.canvas.
const parentMask=buffer(1,1)
function drawComposite(out:CanvasRenderingContext2D,p:Project,index:number,replace=-1){
  const plan=compositionPlan(p.layers)
  const cels=p.frames[index].cels
  out.save()
  out.globalAlpha=1
  for(const [i,step] of plan.entries()){
    const cel=cels[i]
    if(!step.visible||(!cel.length&&i!==replace)){
      if(step.saveMask)parentMask.clearRect(0,0,p.width,p.height)
      continue
    }
    if(i===replace||cel===preparedCel){
      layerBuffer.globalAlpha=1
      layerBuffer.globalCompositeOperation='copy'
      layerBuffer.drawImage(i===replace?below.canvas:active.canvas,0,0)
    }else renderCel(cel,layerBuffer,replay)
    if(step.clip){
      allocate(parentMask,p)
      layerBuffer.globalAlpha=1
      layerBuffer.globalCompositeOperation='destination-in'
      layerBuffer.drawImage(parentMask.canvas,0,0)
    }
    if(step.saveMask){
      allocate(parentMask,p)
      parentMask.globalCompositeOperation='copy'
      parentMask.drawImage(layerBuffer.canvas,0,0)
    }
    out.globalCompositeOperation=step.mode
    out.drawImage(layerBuffer.canvas,0,0)
  }
  out.restore()
}
// Read artwork only. The display canvas includes onion skins and previews.
export function fillSource(p:Project,index:number,layer:number,visible:boolean){
  if(visible||p.layers.length===1)return raster(p,index).getContext('2d')!.getImageData(0,0,p.width,p.height).data
  allocate(ink,p)
  ink.clearRect(0,0,p.width,p.height)
  drawLayer(ink,p.frames[index].cels[layer])
  return ink.getImageData(0,0,p.width,p.height).data
}
export function copyRegion(cel:Cel,r:Rect,lasso?:Lasso):Patch|undefined{
  if(!cel.length)return
  // Limit readback to the selection and keep it off the live drawing canvas.
  const out=buffer(r.w,r.h)
  out.translate(-Math.trunc(r.x),-Math.trunc(r.y))
  drawLayer(out,cel)
  const data=out.getImageData(0,0,r.w,r.h).data
  if(lasso)maskSelection(data,lasso)
  for(let i=3;i<data.length;i+=4){
    if(data[i])return {kind:'patch',x:r.x,y:r.y,w:r.w,h:r.h,...pixelPayload(data)}
  }
}
const spare:HTMLCanvasElement[]=[]
function ensureResolution(p:Project){
  if(layerBuffer.canvas.width!==p.width||layerBuffer.canvas.height!==p.height){
    // Reset references before a smaller document can borrow a larger surface.
    stacks.clear();cache.clear();spare.length=0
    styledPreview=undefined; parentMask.canvas.width=parentMask.canvas.height=1
    preparedCel=undefined;lastGhosts=undefined;previewGhosts=false
    for(const c of [layerBuffer,replay])allocate(c,p)
    for(const c of [active,below,above,ink,ghosts]){c.canvas.width=1;c.canvas.height=1}
  }
}
// During playback a fixed-width round stroke can use a single round-join
// path. Only edge antialiasing at joins can differ. Keep the precise mask
// for pressure, clips, erasers, blend modes, and every still/export.
function playRoundLines(out:CanvasRenderingContext2D,cel:Cel){
  if(!cel.every((op):op is Stroke=>!('kind' in op)&&!op.nib&&!op.clip&&!op.behind&&!op.atop&&!op.erase&&
    op.points.length>1&&op.points.every(pt=>pt.pressure===op.points[0].pressure)))return false
  out.save()
  out.lineCap=out.lineJoin='round'
  for(const line of cel){
    const first=line.points[0]
    out.lineWidth=tipDiameter(line.size,first.pressure)
    out.strokeStyle=line.color
    out.globalAlpha=line.opacity
    out.beginPath()
    out.moveTo(first.x,first.y)
    for(const pt of line.points)out.lineTo(pt.x,pt.y)
    out.stroke()
  }
  out.restore()
  return true
}

// Borrowed until the next call. Copy before yielding to another job.
export function raster(p:Project,index:number,playing=false){
  playingFrame=undefined
  ensureResolution(p)
  if(viewLayers!==p.layers){
    spare.push(...cache.values())
    cache.clear()
    viewLayers=p.layers
  }
  const frame=p.frames[index]
  // Reopening a project recreates frame wrappers. Timing can vary while
  // every layer still points to the same immutable drawing. Reuse those
  // pixels by identity only, within the existing three-entry cache.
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
  if(cache.size>=3){
    const oldest=cache.keys().next().value!
    spare.push(cache.get(oldest)!)
    cache.delete(oldest)
  }
  const surface=spare.pop()
  const out=surface?.getContext('2d')??buffer(p.width,p.height)
  if(surface)out.clearRect(0,0,p.width,p.height)
  // Only reuse a prepared stack if every visible drawing still matches.
  // Onion skins are display-only and must never enter a saved frame.
  if(needsComposition(p.layers)){
    drawComposite(out,p,index)
    cache.set(frame,out.canvas)
    return out.canvas
  }
  const visible=frame.cels.filter((c,i)=>p.layers[i].visible&&c.length)
  const lower=stacks.get(below),upper=stacks.get(above)
  if(lower&&upper&&preparedCel&&visible.length===lower.length+upper.length+1&&
    visible[lower.length]===preparedCel&&lower.every((c,i)=>visible[i]===c)&&
    upper.every((c,i)=>visible[i+lower.length+1]===c)){
    for(const part of [below,active,above])out.drawImage(part.canvas,0,0)
  }else if(playing&&visible.some(cel=>cel.length>=64)){
    let simplified=false
    for(const cel of visible){
      if(playRoundLines(out,cel))simplified=true
      else drawLayer(out,cel)
    }
    // Never let preview pixels enter an export, eyedropper or onion skin.
    // Reuse a spare surface within the same three-canvas memory limit.
    if(simplified){
      playingFrame={frame,layers:p.layers,surface:out.canvas}
      spare.push(out.canvas)
      return out.canvas
    }
  }else for(const cel of visible)drawLayer(out,cel)
  cache.set(frame,out.canvas)
  return out.canvas
}
// Prepare lower, active and upper layers once per pen-down.
const below=buffer(1,1),active=buffer(1,1),above=buffer(1,1)
// Keep unused surfaces transparent and tiny until their first real draw.
function allocate(ctx:CanvasRenderingContext2D,p:Project){
  if(ctx.canvas.width!==p.width||ctx.canvas.height!==p.height){
    ctx.canvas.width=p.width;ctx.canvas.height=p.height
  }
}
let preparedCel:Cel|undefined
let previewLocked=false
let styledPreview:{project:Project,index:number,layer:number}|undefined

// In a blended stack, moving the active layer changes the appearance of
// adjacent layers too. Reuse the usual below/above buffers as scratch space
// for the active preview and its complete stack. Keep ghosts out of both.
function compositePreview(ctx:CanvasRenderingContext2D){
  const {project,index,layer}=styledPreview!
  above.clearRect(0,0,project.width,project.height)
  drawComposite(above,project,index,layer)
  ctx.clearRect(0,0,project.width,project.height)
  if(previewGhosts)drawGhostLayer(ctx)
  ctx.drawImage(above.canvas,0,0)
}

// Only the live pen mask may be appended. Selection previews invalidate this cache.
export function finishStroke(previous:Cel,next:Cel,line:Stroke){
  if(previous!==preparedCel)return
  stamp(line,active)
  preparedCel=next
}
// Keep onion pixels separate so pen-up can reuse both clean stacks.
let previewGhosts=false
const stacks=new Map<CanvasRenderingContext2D,Cel[]>()
function prepareStack(ctx:CanvasRenderingContext2D,cels:Cel[],p:Project){
  const previous=stacks.get(ctx)
  if(previous?.length===cels.length&&cels.every((cel,i)=>cel===previous[i]))return
  if(cels.length)allocate(ctx,p)
  ctx.clearRect(0,0,p.width,p.height)
  stacks.set(ctx,cels)
  for(const cel of cels)drawLayer(ctx,cel)
}
export function prepare(p:Project,index:number,layer:number,onion:OnionRange){
  ensureResolution(p)
  allocate(active,p);allocate(ink,p)
  const cels=p.frames[index].cels
  previewGhosts=ghost(undefined,p,index,onion)
  previewLocked=!!p.layers[layer].alphaLock
  styledPreview=needsComposition(p.layers)?{project:p,index,layer}:undefined
  if(styledPreview){
    stacks.clear()
    allocate(below,p);allocate(above,p)
  }else{
    below.globalAlpha=1;below.globalCompositeOperation='source-over'
    prepareStack(below,cels.filter((c,i)=>i<layer&&p.layers[i].visible&&c.length),p)
    prepareStack(above,cels.filter((c,i)=>i>layer&&p.layers[i].visible&&c.length),p)
  }
  const current=cels[layer]
  if(current!==preparedCel){
    active.globalAlpha=1;active.globalCompositeOperation='source-over'
    active.clearRect(0,0,p.width,p.height)
    // A single unstyled visible layer is already the exact frame. Copy
    // those pixels on first contact instead of replaying a dense drawing.
    const frame=p.frames[index]
    const single=!styledPreview&&viewLayers===p.layers&&p.layers.length===1&&p.layers[layer].visible
    const ready=single&&cache.get(frame)
    if(ready)active.drawImage(ready,0,0)
    else drawLayer(active,current)
    preparedCel=current
  }
  startMask()
}
// Sampling the prepared cel prevents a second full replay when blending
// in a multi-layer drawing. The composite may include unrelated colors.
export function preparedPixels(){
  return active.getImageData(0,0,active.canvas.width,active.canvas.height).data
}

// The prepared layer is immutable during preview. In a styled stack the
// compositor expects the replacement layer in below, not in layerBuffer.
export function previewAdditions(ctx:CanvasRenderingContext2D,marks:Cel){
  const surface=styledPreview?below:layerBuffer
  surface.globalAlpha=1
  surface.globalCompositeOperation='copy'
  surface.drawImage(active.canvas,0,0)
  surface.globalCompositeOperation='source-over'
  appendMarks(marks,surface,replay)
  if(styledPreview)return compositePreview(ctx)
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
  if(previewGhosts)drawGhostLayer(ctx)
  for(const part of [below,surface,above])ctx.drawImage(part.canvas,0,0)
}

// Only a successful append may advance the cache. Guard against a selection
// move or alpha-lock rewrite taking ownership of the active layer meanwhile.
export function finishAdditions(previous:Cel,next:Cel){
  if(previous!==preparedCel||previewLocked||next.length<=previous.length)return
  if(!previous.every((mark,i)=>mark===next[i]))return
  appendMarks(next.slice(previous.length),active,replay)
  preparedCel=next
}

// The temporary cel is never cached or saved. Only pointer-up commits it.
export function previewObjects(ctx:CanvasRenderingContext2D,cel:Cel){
  if(styledPreview){
    renderCel(cel,below,replay)
    return compositePreview(ctx)
  }
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
  if(previewGhosts)drawGhostLayer(ctx)
  ctx.drawImage(below.canvas,0,0)
  drawLayer(ctx,cel)
  ctx.drawImage(above.canvas,0,0)
}
export function preview(ctx:CanvasRenderingContext2D,line:Stroke){
  layerBuffer.globalAlpha=1;layerBuffer.globalCompositeOperation='copy'
  layerBuffer.drawImage(active.canvas,0,0)
  if(!previewLocked||!line.erase)stamp(previewLocked?{...line,atop:true}:line)
  if(styledPreview){
    below.globalAlpha=1;below.globalCompositeOperation='copy'
    below.drawImage(layerBuffer.canvas,0,0)
    return compositePreview(ctx)
  }
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
  if(previewGhosts)drawGhostLayer(ctx)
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
  const target=styledPreview?below:ctx
  target.save()
  target.globalAlpha=1;target.globalCompositeOperation='source-over'
  target.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
  if(!styledPreview){
    if(previewGhosts)drawGhostLayer(ctx)
    ctx.drawImage(below.canvas,0,0)
  }
  target.drawImage(active.canvas,0,0)
  if(m)target.transform(m.a,m.b,m.c,m.d,m.e,m.f)
  target.drawImage(ink.canvas,0,0,r.w,r.h,r.x,r.y,r.w,r.h)
  target.restore()
  if(styledPreview)return compositePreview(ctx)
  ctx.drawImage(above.canvas,0,0)
}
// Keep just one composite. A long range must not rerasterize on every pen-down.
const ghosts=buffer(1,1)
let registration={x:0,y:0}
function drawGhostLayer(ctx?:CanvasRenderingContext2D){
  // Shift only when displaying the cached composite so adjusting the
  // registration does not rebuild all the neighbouring drawings.
  ctx?.drawImage(ghosts.canvas,registration.x,registration.y)
}
let lastGhosts:{layers:Project['layers'],frames:Frame[],offsets:number[]}|undefined
export function ghost(ctx:CanvasRenderingContext2D|undefined,p:Project,index:number,range:OnionRange){
  // On open, ghosts can be the first paint before the current frame.
  ensureResolution(p)
  const samples=onionFrames(range,index,p.frames.length)
  if(!samples.length)return false
  registration=traceOffset(range)
  const previous=lastGhosts
  if(previous && previous.layers===p.layers && previous.frames.length===samples.length &&
    samples.every((s,i)=>previous.frames[i]===p.frames[s.index] && previous.offsets[i]===s.index-index)){
    drawGhostLayer(ctx)
    return true
  }
  allocate(ghosts,p)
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
  drawGhostLayer(ctx)
  return true
}
