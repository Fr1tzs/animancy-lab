import type {Sample,Nib} from './project.ts'

export type BrushStyle='round'|'ink'|'marker'

// Keep width and darkness separate from measured pressure. The same preset
// works with a full-width mouse sample or a calibrated pen sample.
export function brushTip(style:BrushStyle,size:number,angle?:number):{size:number,nib?:Nib}{
  if(style==='ink')return {size:Math.max(1,size*.78),nib:{aspect:.22,angle:angle??-Math.PI/6}}
  if(style==='marker')return {size:size*1.75,nib:{aspect:.48,angle:angle??-Math.PI/3}}
  return {size}
}

// Pointer tilts are two projections measured in degrees from upright. Near
// vertical, a one-degree wobble can reverse direction, so keep the preset.
export function penAngle(contact:{pointerType:string,tiltX:number,tiltY:number},viewAngle:number){
  const {pointerType,tiltX,tiltY}=contact
  if(pointerType!=='pen'||!Number.isFinite(tiltX)||!Number.isFinite(tiltY))return
  if(Math.abs(tiltX)>90||Math.abs(tiltY)>90||Math.hypot(tiltX,tiltY)<3)return
  const radians=Math.PI/180
  return Math.atan2(Math.tan(tiltY*radians),Math.tan(tiltX*radians))-viewAngle
}

// Work in coordinates where the angled tip is circular. Both drawing and
// object erasing must use the same inverse of rotate(angle) * scale(1,aspect).
export function nibPoint(x:number,y:number,nib:Nib){
  const c=Math.cos(nib.angle),s=Math.sin(nib.angle)
  return {x:c*x+s*y,y:(c*y-s*x)/nib.aspect}
}

// Scale the filter in screen pixels. Slow, noisy strokes get more smoothing,
// while fast movement shortens the delay. The caller flushes the last point.
export function steadyPoint(previous:Sample|undefined,raw:Sample,scale:number,strength:number){
  if(!previous||!strength)return raw
  const dt=Math.max(1,Math.min(50,raw.time-previous.time))
  const distance=Math.hypot(raw.x-previous.x,raw.y-previous.y)*scale
  const weight=1-Math.exp(-(dt+distance*2)/strength)
  const width=1-Math.exp(-dt/8)
  return {...raw,x:previous.x+(raw.x-previous.x)*weight,y:previous.y+(raw.y-previous.y)*weight,
    pressure:previous.pressure+(raw.pressure-previous.pressure)*width}
}

// WebKit may also expose Pencil pressure on a stylus Touch. Never borrow
// a finger's force, synthesize pressure from speed or use a previous stroke.
type Reading={force:number,clientX:number,clientY:number,time:number}
export function pressureSource(e:PointerEvent,reading?:Reading){
  const reported=Number.isFinite(e.pressure)?e.pressure:0
  if(e.pointerType==='pen'&&(reported===0||reported===.5)&&reading&&
     reading.force>0&&Math.abs(e.timeStamp-reading.time)<85&&
     Math.hypot(e.clientX-reading.clientX,e.clientY-reading.clientY)<75){
    return {value:Math.min(1,reading.force),source:'Stylus force'}
  }
  return {value:reported,source:e.pointerType==='pen'?'Pen':e.pointerType==='touch'?'Finger':'Mouse'}
}
export function trackForce(surface:HTMLElement){
  let reading:Reading|undefined
  function update(e:TouchEvent){
    for(const t of Array.from(e.changedTouches)){
      if((t as Touch & {touchType?:string}).touchType!=='stylus')continue
      reading=e.type==='touchcancel'||e.type==='touchend'?undefined:
        {force:t.force,clientX:t.clientX,clientY:t.clientY,time:e.timeStamp}
    }
  }
  for(const type of ['touchstart','touchmove','touchend','touchcancel'] as const)
    surface.addEventListener(type,update,{passive:true})
  return (e:PointerEvent)=>pressureSource(e,reading)
}

// Keep precise coalesced positions, but use the parent pen reading if a
// browser supplies placeholder pressure or no pointer type on the samples.
export function strokeEvents(e:PointerEvent){
  const batch=e.getCoalescedEvents?.()
  if(!batch?.length)return [e]
  if(e.pointerType!=='pen')return batch
  if(batch.some(p=>p.pointerType!=='pen'))return [e]
  if(batch.every(p=>p.pressure===0||p.pressure===.5)&&e.pressure>0&&e.pressure!==.5)return [e]
  return batch
}
