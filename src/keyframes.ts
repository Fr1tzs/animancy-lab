import type {Project,State} from './project.ts'

// Offsets use canvas pixels from the center. Rotation is in degrees. Easing
// belongs to the interval starting at this key, and zoom is a percentage.
export type ShotKey={x:number,y:number,zoom:number,rotation:number,easeIn:number,easeOut:number}
export const defaultShot:ShotKey={x:0,y:0,zoom:100,rotation:0,easeIn:0,easeOut:0}
export function validKey(value:unknown):value is ShotKey{
  if(!value||typeof value!=='object')return false
  const key=value as ShotKey
  const inRange=(v:number,min:number,max:number)=>Number.isFinite(v)&&v>=min&&v<=max
  return inRange(key.x,-1920,1920)&&inRange(key.y,-1080,1080)&&inRange(key.zoom,25,800)&&
    inRange(key.rotation,-180,180)&&inRange(key.easeIn,0,100)&&inRange(key.easeOut,0,100)
}
export function setShotKey(state:State,key?:ShotKey){
  const {project,frame}=state,old=project.frames[frame]
  if(key&&!validKey(key))throw Error('Invalid camera key')
  if(!key&&!old.key)return state
  const frames=project.frames.slice()
  frames[frame]={...old}
  if(key)frames[frame].key={...key}
  else delete frames[frame].key
  return {...state,project:{...project,frames}}
}

// Manual mode updates an existing key only. A gesture ending where it
// started should create neither a surprise key nor an extra undo step.
export function updateShot(state:State,key:ShotKey,auto:boolean){
  if(!auto&&!state.project.frames[state.frame].key)return state
  const old=shotAt(state.project,state.frame)
  if((Object.keys(defaultShot) as (keyof ShotKey)[]).every(name=>old[name]===key[name]))return state
  return setShotKey(state,key)
}

// Cubic Hermite curve. Either end may ease independently. Both at zero
// gives a straight line, both at 100 yields a smooth start and finish.
export function shotCurve(key:ShotKey,t:number){
  const u=1-t
  return t+t*u*(t*key.easeOut-u*key.easeIn)/100
}

// The editable rectangle in My View and the crop in Shot Camera use the
// same geometry. Flipping or turning the workspace never changes this pose.
export function shotPose(width:number,height:number,key:ShotKey){
  const scale=key.zoom/100
  return {cx:width/2+key.x,cy:height/2+key.y,width:width/scale,height:height/scale,scale,angle:key.rotation*Math.PI/180}
}

export function shotAt(project:Project,index:number):ShotKey{
  const frames=project.frames,current=frames[index]
  if(current.key)return current.key
  const scene=current.scene??'Scene 1'
  let before:ShotKey|undefined,after:ShotKey|undefined
  let elapsed=0,remaining=0
  // An exposure lasts its full hold. Measure the distance between drawing
  // starts in playback ticks, stopping at the first cut in either direction.
  for(let i=index-1;i>=0&&(frames[i].scene??'Scene 1')===scene;i--){
    elapsed+=frames[i].hold
    if(frames[i].key){before=frames[i].key;break}
  }
  for(let i=index+1;i<frames.length&&(frames[i].scene??'Scene 1')===scene;i++){
    remaining+=frames[i-1].hold
    if(frames[i].key){after=frames[i].key;break}
  }
  if(!before||!after)return before??after??defaultShot
  const t=shotCurve(before,elapsed/(elapsed+remaining))
  const mix=(a:number,b:number)=>a+(b-a)*t
  return {...before,x:mix(before.x,after.x),y:mix(before.y,after.y),
    rotation:mix(before.rotation,after.rotation),zoom:mix(before.zoom,after.zoom)}
}
