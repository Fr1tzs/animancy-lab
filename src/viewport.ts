import {drawPlane,drawRoom} from './room.ts'
import {stageAt} from './stage.ts'
import {unprojectPlane} from './space.ts'
import type {Project,State} from './project.ts'
import type {Point} from './selection.ts'

// Keep editor overlays and final output in different surfaces. The editor
// may contain onion ghosts while an asynchronous export reads the same frame.
let output3d:CanvasRenderingContext2D|undefined
let input3d:CanvasRenderingContext2D|undefined
function planeSurface(p:Project,surface?:CanvasRenderingContext2D){
  const ctx=surface??document.createElement('canvas').getContext('2d')!
  if(ctx.canvas.width!==p.width||ctx.canvas.height!==p.height){
    ctx.canvas.width=p.width
    ctx.canvas.height=p.height
  }
  ctx.clearRect(0,0,p.width,p.height)
  return ctx
}
// A known frame raster cannot contain pigment if every visible cel is
// empty. Don't read back the canvas just to discover a transparent texture.
function hasMarks(p:Project,i:number){
  return p.frames[i].cels.some((cel,layer)=>cel.length>0&&p.layers[layer].visible)
}

export function stageOutput(p:Project,i:number,source:HTMLCanvasElement,preview=false){
  if(!p.stage)return source
  const out=output3d=planeSurface(p,output3d)
  const pose=stageAt(p,i)
  const ink=hasMarks(p,i)?source:undefined
  if(p.stage.final)drawRoom(out,p.stage,pose,ink,preview)
  else if(ink)drawPlane(out,p.stage,pose,ink)
  return out.canvas
}

export function previewStage(ctx:CanvasRenderingContext2D,s:State,ink:HTMLCanvasElement,dragging=false){
  const {project:p,frame}=s
  if(!p.stage)return
  // A preview can arrive in the display canvas itself. Copy it before
  // painting the room so the room cannot leak into the texture.
  // The display may contain unsaved strokes or onion skins even when
  // the current cel is empty. Only skip an empty committed frame raster.
  const visible=ink===ctx.canvas||hasMarks(p,frame)
  if(ink===ctx.canvas){
    const texture=input3d=planeSurface(p,input3d)
    texture.drawImage(ink,0,0)
    ink=texture.canvas
  }
  ctx.clearRect(0,0,p.width,p.height)
  drawRoom(ctx,p.stage,stageAt(p,frame),visible?ink:undefined,true,dragging)
}

export function planeContact(point:Point,s:State){
  const {project:p,frame}=s
  if(!p.stage)return point
  const target=unprojectPlane(point,p.stage.plane,stageAt(p,frame),p.width,p.height)
  if(!target||target.x<0||target.y<0||target.x>=p.width||target.y>=p.height)return
  return target
}
