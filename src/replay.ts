import type {Project,State,Frame,Cel} from './project.ts'
import {exportArtwork} from './sketch.ts'
import {shotAt} from './keyframes.ts'
import {stageAt} from './stage.ts'

// Reconstruct a drawing from its stored operations. This also works for old
// projects where edits have no wall clock, including fills and erasures.
export function replayDrawing(s:State,sketch:boolean,rate:number):Project{
  const p=exportArtwork(s.project,sketch)
  const source=p.frames[s.frame]
  const cels=source.cels.map((cel,i)=>p.layers[i].visible?cel:[])
  const count=cels.reduce((n,cel)=>n+cel.length,0)
  if(!count)throw Error('Draw on a visible layer first, or include a Blue pencil sketch.')
  if(![2,6,12].includes(rate))throw Error('Choose a replay speed.')
  const key=shotAt(p,s.frame)
  const pose=p.stage?{stageKey:stageAt(p,s.frame)}:{}
  // Bound the extra references for a dense cel. Share operations and reuse
  // whole layers once they are complete. Never clone a bitmap per step.
  const steps=Math.max(1,Math.min(120,count,Math.floor(500000/count)))
  const frames:Frame[]=[]
  for(let i=0;i<=steps;i++){
    let left=Math.ceil(i*count/steps)
    const shown:Cel[]=cels.map(cel=>{
      const take=Math.min(cel.length,left)
      left-=take
      return take===cel.length?cel:cel.slice(0,take)
    })
    frames.push({hold:i===steps?rate:1,cels:shown,key,...pose})
  }
  return {...p,frames,fps:rate,audio:undefined}
}

// Append a separate scene. Freeze the sampled camera so a preceding animation
// cannot move the paper during a replay. Keep the original project timing.
export function appendReplay(s:State,sequence:Project):State{
  const {project:p}=s
  if(p.frames.length+sequence.frames.length>1000)throw Error('No space for these drawings. Save the replay as a GIF instead.')
  let name='Replay',n=1
  while(p.frames.some(f=>f.scene===name))name='Replay '+(++n)
  const frames=sequence.frames.map(f=>({...f,scene:name,hold:Math.max(1,Math.round(f.hold*p.fps/sequence.fps))}))
  return {...s,frame:p.frames.length,project:{...p,frames:p.frames.concat(frames)}}
}
