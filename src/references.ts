import type {State,Layer,Patch,Frame} from './project.ts'
import {pixelPayload} from './selection.ts'

// Fit media without cropping. Coordinates always refer to project pixels,
// regardless of the board's size or the editor's current pan and zoom.
export function referenceRect(width:number,height:number,target:{width:number,height:number}){
  if(!(width>0&&height>0&&Number.isFinite(width)&&Number.isFinite(height)))throw Error('Media size unavailable.')
  const factor=Math.min(target.width/width,target.height/height)
  const w=Math.max(1,Math.round(width*factor)),h=Math.max(1,Math.round(height*factor))
  return {x:Math.floor((target.width-w)/2),y:Math.floor((target.height-h)/2),w,h}
}

// Keep the source file out of the project. Placed pixels use the same
// bounded, editable layer operations as stamps and bucket fills.
export function referencePatch(rect:ReturnType<typeof referenceRect>,data:Uint8ClampedArray):Patch{
  if(data.length!==rect.w*rect.h*4)throw Error('Invalid reference image.')
  return {kind:'patch',...rect,...pixelPayload(data)}
}

export function placeReferences(state:State,patches:Patch[],name:string):State{
  const {project,frame,layer}=state
  if(!patches.length||patches.length>24||frame+patches.length>1000)throw Error('Choose a shorter reference range.')
  const layers:Layer[]=[{name:'Reference '+name.slice(0,48),locked:true,visible:true,reference:true},...project.layers]
  const frames=project.frames.slice()
  const scene=frames.at(-1)!.scene
  while(frames.length<frame+patches.length){
    frames.push({...(scene?{scene}:{}),hold:1,cels:project.layers.map(()=>[])})
  }
  // Use a blank active layer when possible. Otherwise reserve a separate
  // trace layer so subsequent ink can never damage existing artwork.
  const active=project.layers[layer]
  const extra=!!(active.locked||active.sketch||active.alphaLock||active.clipBelow||!active.visible||
    frames.slice(frame,frame+patches.length).some(f=>f.cels[layer].length))
  if(extra)layers.push({name:'Trace '+name.slice(0,48),visible:true})
  if(layers.length>24)throw Error('Free a layer before placing a reference.')
  const drawings:Frame[]=frames.map((f,i)=>{
    const patch=patches[i-frame]
    const cels=[patch?[patch]:[],...f.cels]
    if(extra)cels.push([])
    return {...f,cels}
  })
  return {...state,layer:extra?layers.length-1:layer+1,
    project:{...project,formatVersion:2,layers,frames:drawings}}
}

// Remove excess green with a feathered transition rather than cutting
// threshold edges into hard stair-steps. Never increase original opacity.
export function keyReference(rgba:Uint8ClampedArray,opacity:number,green:boolean,threshold:number){
  const gain=Math.min(1,Math.max(0,opacity/100))
  for(let i=0;i<rgba.length;i+=4){
    let coverage=1
    if(green){
      const other=Math.max(rgba[i],rgba[i+2])
      const excess=rgba[i+1]-other
      coverage=Math.max(0,Math.min(1,(threshold+24-excess)/24))
      if(coverage<1)rgba[i+1]=other+Math.max(0,excess)*coverage
    }
    rgba[i+3]*=coverage*gain
  }
  return rgba
}

// Sample at the start of each drawing in project time. A held drawing
// advances the source by its full duration, with no duplicate cels.
export function referenceTimes(state:State,start:number,duration:number,count:number){
  if(!Number.isInteger(count)||count<1||count>24)throw Error('Choose 1–24 drawings.')
  const {project,frame}=state
  const times:number[]=[]
  let ticks=0
  for(let i=0;i<count;i++){
    const time=start+ticks/project.fps
    if(time>=duration)break
    times.push(time)
    ticks+=project.frames[frame+i]?.hold??1
  }
  return times
}
