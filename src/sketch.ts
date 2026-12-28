import type {Project} from './project.ts'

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
