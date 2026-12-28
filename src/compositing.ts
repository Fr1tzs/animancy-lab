import type {Layer,State,Cel} from './project.ts'

// A clip belongs to the immediately preceding visible **slot**. Do not
// search farther down the stack if that parent is hidden or empty.
export function compositionPlan(layers:Layer[]){
  return layers.map((layer,index)=>({
    visible:layer.visible&&(!layer.clipBelow||index>0&&layers[index-1].visible),
    clip:!!layer.clipBelow,
    mode:layer.blend&&layer.blend!=='normal'?layer.blend:'source-over' as const,
    saveMask:!!layers[index+1]?.clipBelow
  }))
}

export function needsComposition(layers:Layer[]){
  return layers.some(l=>l.clipBelow||l.blend&&l.blend!=='normal')
}

// Apply only to artwork edits, never to timeline reorders. Store the mode
// on the new colour operations, so turning the lock off later does not
// reveal paint outside the original silhouette. No pixel readback or copy
// of existing strokes is required, even for edits spanning several frames.
export function alphaEdit(before:State,after:State):State{
  const p=before.project,next=after.project
  if(p.layers!==next.layers||!p.layers.some(l=>l.alphaLock))return after
  const frames=next.frames.slice()
  let painted=false
  for(let frame=0;frame<frames.length;frame++){
    const original=p.frames[frame]??p.frames.at(-1)!
    const current=frames[frame]
    if(current===original)continue
    const cels=current.cels.slice()
    for(let i=0;i<cels.length;i++){
      const old=original.cels[i],cel=cels[i]
      if(old===cel)continue
      if(!p.layers[i].alphaLock){painted=true;continue}
      // Clearing, object erasing or replacing the base would alter its alpha.
      // Reject the whole gesture to keep a multi-frame edit atomic.
      if(old.some((op,index)=>op!==cel[index]))return before
      const additions:Cel=[]
      for(const op of cel.slice(old.length)){
        if('kind' in op?!op.rgba&&!op.runs:op.erase)return before
        const {behind,...mark}=op
        additions.push({...mark,atop:true})
      }
      if(old.length&&additions.length){
        painted=true
        cels[i]=[...old,...additions]
      }else cels[i]=old
    }
    frames[frame]={...current,cels}
  }
  return painted?{...after,project:{...next,frames}}:before
}
