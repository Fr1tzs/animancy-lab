import type {Project,Stroke,Sample,Frame} from './project.ts'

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
function drawLayer(out:CanvasRenderingContext2D,cel:Stroke[]){
    if(!cel.length)return
    layerBuffer.clearRect(0,0,layerBuffer.canvas.width,layerBuffer.canvas.height)
    for(const line of cel){
      startMask()
      line.points.forEach((b,j)=>segment(line.points[j-1]??b,b,line))
      stamp(line)
    }
    out.drawImage(layerBuffer.canvas,0,0)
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
export function prepare(p:Project,index:number,layer:number,onion:boolean){
  for(const ctx of [below,active,above])ctx.clearRect(0,0,p.width,p.height)
  if(onion)ghost(below,p,index)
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
export function ghost(ctx:CanvasRenderingContext2D,p:Project,index:number){
  ctx.save()
  for(const delta of [-1,1]){
    if(!p.frames[index+delta])continue
    const adjacent=raster(p,index+delta)
    layerBuffer.globalAlpha=1;layerBuffer.globalCompositeOperation='copy'
    layerBuffer.drawImage(adjacent,0,0)
    layerBuffer.globalCompositeOperation='source-in'
    layerBuffer.fillStyle=delta<0?'#7552eb':'#fd6547'
    layerBuffer.fillRect(0,0,p.width,p.height)
    ctx.globalAlpha=.28
    ctx.drawImage(layerBuffer.canvas,0,0)
  }
  ctx.restore()
}
