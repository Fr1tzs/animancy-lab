import type {Project,State} from './project.ts'
import {exportArtwork} from './sketch.ts'
import {shotAt} from './keyframes.ts'
import {stageAt} from './stage.ts'

// A panel is a drawing, not an exposure tick. The note travels with the
// drawing when reordered and does not change the scene or artwork.
export function boardNote(state:State,index:number,note:string):State{
  const frame=state.project.frames[index]
  if(!frame||note.length>180||note===(frame.note??''))return state
  const frames=state.project.frames.slice()
  frames[index]={...frame}
  if(note)frames[index].note=note
  else delete frames[index].note
  return {...state,project:{...state.project,frames}}
}

export const boardsPerPage=6
export function boardSheet(project:Project,page:number){
  const first=page*boardsPerPage
  return project.frames.slice(first,first+boardsPerPage).map((frame,i)=>{
    const index=first+i
    return {index,note:frame.note??'',title:(frame.scene||'Scene 1')+' · Drawing '+(index+1)+' · '+frame.hold+(frame.hold===1?' tick':' ticks'),
      x:24+(i%2)*744,y:24+Math.floor(i/2)*624,w:720,h:405}
  })
}

export function boardExport(project:Project,sketch:boolean,half:boolean){
  return {project:exportArtwork(project,sketch),opacity:half ? .5 : 1}
}

// Measure words using the actual export font. An artist can enter CJK text
// or a long unbroken word, so split by code point when a word cannot fit.
export function boardLines(note:string,width:number,measure:(text:string)=>number){
  const lines:string[]=[]
  let line=''
  for(const word of note.trim().split(/\s+/)){
    if(line&&measure(line+' '+word)>width){lines.push(line);line=''}
    if(line)line+=' '
    for(const letter of word){
      if(line&&measure(line+letter)>width){lines.push(line);line=''}
      line+=letter
    }
  }
  if(line)lines.push(line)
  return lines
}

// GIF ranges are inclusive and artist-facing numbers start at 1. Bake
// poses on a disposable snapshot before cropping: keys outside the range
// may still affect the first or last exported drawing.
export function gifRange(p:Project,first:number,last:number,speed:number,sketch:boolean):Project{
  if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last>p.frames.length||last<first){
    throw Error('Use a drawing range from 1 to '+p.frames.length+'.')
  }
  if(![.25,.5,1,1.5,2].includes(speed))throw Error('Choose a GIF speed.')
  const fps=p.fps*speed
  const frames=p.frames.slice(first-1,last).map((frame,i)=>{
    if(frame.hold*100<fps)throw Error('This speed is too fast for GIF timing. Try a slower speed.')
    const index=i+first-1
    return {...frame,key:shotAt(p,index),...(p.stage?{stageKey:stageAt(p,index)}:{})}
  })
  return {...exportArtwork(p,sketch),frames,fps,audio:undefined}
}

// Manual page turns visit each drawing once, irrespective of exposure.
// A short tap on the left/right half works as well as a swipe.
export function flipPage(index:number,count:number,startX:number,endX:number,width:number){
  const forward=Math.abs(endX-startX)<18?endX>=width/2:endX<startX
  return (index+(forward?1:-1)+count)%count
}
