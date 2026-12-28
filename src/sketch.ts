import type {State,Project,Stroke} from './project.ts'

export function sampleInk(pixel:Uint8ClampedArray){
  if(pixel.length<4||!pixel[3])return
  return '#'+Array.from(pixel.slice(0,3),v=>v.toString(16).padStart(2,'0')).join('')
}

export function bucketReference(project:Project,layer:number,name:string){
  const index=project.layers.findIndex(l=>l.name===name)
  return index<0?layer:index
}

export function stepZoom(current:number,factor:number){
  return Math.min(10,Math.max(.25,current*factor))
}

// Only materialize the lower sketch layer when committing the first stroke.
// Switching tools, previewing or cancelling must not make a document dirty.
export function sketchTarget(s:State):State|undefined{
  const p=s.project
  const layer=p.layers.findIndex(l=>l.sketch)
  if(layer!==-1)return p.layers[layer].visible?{...s,layer}:undefined
  if(p.layers.length>=24)return
  // Place roughs above imported references, but below the artist's ink.
  const layers=p.layers.slice()
  let at=0
  while(layers[at]?.reference)at++
  layers.splice(at,0,{name:'Blue pencil',visible:true,sketch:true})
  const frames=p.frames.map(f=>{
    const cels=f.cels.slice()
    cels.splice(at,0,[])
    return {...f,cels}
  })
  return {...s,layer:at,project:{...p,layers,frames}}
}

export function addSketch(s:State,target:State,line:Stroke):State{
  const {project,frame,layer}=target
  const frames=project.frames.slice()
  const cels=frames[frame].cels.slice()
  const sketchLayer=project.layers[layer]
  if(sketchLayer.locked||sketchLayer.alphaLock&&!cels[layer].length)return s
  cels[layer]=[...cels[layer],sketchLayer.alphaLock?{...line,atop:true}:line]
  frames[frame]={...frames[frame],cels}
  // Return to the artist's layer, including after inserting a new bottom layer.
  return {...s,layer:s.layer+(layer<=s.layer?project.layers.length-s.project.layers.length:0),project:{...project,frames}}
}

// Export filters visibility in a temporary snapshot. Editable files always
// retain rough work, including hidden sketches, at its original resolution.
export function exportArtwork(project:Project,include:boolean):Project{
  if(!project.layers.some(l=>l.sketch))return project
  return {...project,layers:project.layers.map(l=>l.sketch?{...l,visible:include}:l)}
}

export function fadeSketch(s:State,opacity:number){
  const i=s.project.layers.findIndex(l=>l.sketch)
  if(i===-1)return s
  const frames=s.project.frames.map(f=>{
    const cels=f.cels.slice()
    cels[i]=cels[i].map(op=>'kind' in op||op.erase?op:{...op,opacity})
    return {...f,cels}
  })
  return {...s,project:{...s.project,frames}}
}
