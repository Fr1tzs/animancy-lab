import type {State} from './project.ts'
import {changeCel} from './project.ts'
import {brushTip,type BrushStyle} from './strokes.ts'
import {prismAllowed} from './prism.ts'

export type MadeBrush={name:string,style:BrushStyle,size:number,opacity:number,color:string}
export function validBrushes(value:unknown):value is MadeBrush[]{
  if(!Array.isArray(value)||value.length>24)return false
  const names=new Set<string>()
  for(const item of value){
    if(!item||typeof item.name!=='string'||item.name!==item.name.trim()||!item.name||item.name.length>40||
       !['ink','marker','round'].includes(item.style)||!Number.isInteger(item.size)||item.size<1||item.size>120||
       !Number.isInteger(item.opacity)||item.opacity<1||item.opacity>100||
       typeof item.color!=='string'||!/^#[0-9a-f]{6}$/i.test(item.color))return false
    const key=item.name.toLowerCase()
    if(names.has(key))return false
    names.add(key)
  }
  return true
}

export function editBrushPreset(state:State,index:number,brush?:MadeBrush){
  const brushes=state.project.brushes?.slice()??[]
  if(index<0||index>brushes.length||(!brush&&index===brushes.length))return state
  if(brush)brushes[index]=brush
  else brushes.splice(index,1)
  if(!validBrushes(brushes))return state
  return {...state,project:{...state.project,brushes}}
}

// Return paintable operations only. The positions remain stable as brush
// parameters change, even when the cel also contains fills and erase marks.
export function brushTargets(state:State){
  const cel=state.project.frames[state.frame].cels[state.layer]
  return cel.flatMap((op,i)=>'kind' in op||op.erase?[]:[i])
}

export function swapBrush(state:State,index:number,brush:MadeBrush){
  if(!prismAllowed(state)||!validBrushes([brush])||!brushTargets(state).includes(index))return state
  return changeCel(state,cel=>cel.map((op,i)=>{
    if(i!==index||'kind' in op||op.erase)return op
    // Omit the old nib entirely when switching to Round. Keep the original
    // path, clipping mask, pressure, timing and drawing order intact.
    const {nib,...path}=op
    const opacity=brush.opacity/100*(brush.style==='marker'?.4:1)
    return {...path,...brushTip(brush.style,brush.size),opacity,color:brush.color}
  }))
}
