import {setupReplay} from './replayPanel.ts'
import {setupSoundboard} from './soundboardPanel.ts'
import {setupBoards} from './boardsPanel.ts'
import {setupStickers} from './stickerPanel.ts'
import {setupReferences} from './referencePanel.ts'
import {setupPrism} from './prismPanel.ts'
import {setupRig} from './rigControls.ts'
import {setupStagePanel} from './stagePanel.ts'
import {previewStage,planeContact} from './viewport.ts'
import {setupAudio} from './audio.ts'
import {setupShot,shotRaster} from './shot.ts'
import {setupScenes} from './scenes.ts'
import {setupStudio} from './studio.ts'
import {alphaEdit} from './compositing.ts'
import {setupGuides} from './guides.ts'
import {setupArtTools} from './artTools.ts'
import {setupReshape,cutSelection} from './reshape.ts'
import {setupFxTools} from './fxTools.ts'
import {sampleInk,bucketReference,stepZoom} from './sketch.ts'
import {setupPanels} from './panels.ts'
import {initialPose,dragPose,poseMatrix,warp,type Pose} from './transform.ts'
import {lift,translateLift,clipped,type Lift} from './lift.ts'
import {combineArea,maskBytes,strips,type Area} from './mask.ts'
import {bucketPatch} from './bucket.ts'
import {objectSweep} from './objects.ts'
import {brushTip,penAngle,steadyPoint,trackForce,strokeEvents} from './strokes.ts'
import {setupInput} from './input.ts'
import {penPreferences} from './pen.ts'
import {setupRecovery} from './recovery.ts'
import {setupMenus} from './menus.ts'
import {setupColors} from './colors.ts'
import {setupToolbox} from './toolbox.ts'
import type {ToolId} from './toolbox.ts'
import {setupTimeline} from './timeline.ts'
import type {OnionRange} from './onion.ts'
import {selectionCuts,shiftRect,containsPoint,makeLasso,type Lasso,type Point} from './selection.ts'
import type {Rect,Patch} from './project.ts'
import {fillSource,copyRegion,prepareMove,previewMove} from './render.ts'
import {platform} from './browser.ts'
import {History,changeCel,editFrame,editLayer,frameAt} from './project.ts'
import type {State,Stroke,Project,Sample} from './project.ts'
import {previewObjects,finishStroke,raster,prepare,segment,preview,ghost,tipDiameter} from './render.ts'
import {setupFileCommands} from './fileCommands.ts'

const el=(id:string)=>document.getElementById(id)!
const field=(id:string)=>el(id) as HTMLInputElement
const button=(id:string)=>el(id) as HTMLButtonElement
const paper=el('paper') as HTMLCanvasElement,ctx=paper.getContext('2d')!
const desk=el('desk'),book=new History()
let saved:Project|undefined=book.current.project
let tool:ToolId='brush'
const onion:OnionRange={enabled:true,before:1,after:1}
let playing=false,space=false
let flip=1
let zoom=1,angle=0,dx=0,dy=0,scale=1
let line:Stroke|undefined,pointer=-1,drag=false
const status=(text:string)=>el('status').textContent=text

const toolbox = setupToolbox(platform.preferences,setTool,selectionModeChanged)
const timeline = setupTimeline({
  onion,
  setRange(side,count) {
    if(pointer!==-1||playing)return
    onion[side]=count
    paint()
  },
  selectFrame: select,
  selectLayer(index) {
    stop()
    book.current = {...book.current, layer:index}
    refresh()
  },
  editLayer(op,index) {
    if(op==='delete'&&protectedLayer())return
    commit(editLayer({...book.current,layer:index},op))
  }
})
const colors = setupColors(platform.preferences,()=>{if(!['bucket','text','shapes','stamp','magicStamp'].includes(tool))setTool('brush')})
setupMenus()
el('openFile').onclick=()=>button('open').click()
const actions=document.createElement('section')
actions.id='selectionActions'
for(const id of ['transformArea','copyArt','pasteArt','deleteArea','clearBox'])actions.append(el(id))
el('menus').append(actions)
for(const id of ['audio','scenes','shot','layerSettings'])el(id).addEventListener('click',stop)
const scenes=setupScenes(()=>book.current,commit,select,platform.preferences)
const rig=setupRig(paper)
const stagePanel=setupStagePanel(()=>book.current,commit,paint,previewRig,view)
function previewRig(s:State){
  previewStage(ctx,s,raster(s.project,s.frame),true)
  rig.show(s,stagePanel.mode())
}
for(const id of ['openStage','stageTrack','stageObjects','stageDoll','stageCamera','stageEnvironment']){
  el(id).addEventListener('click',()=>{
    stop()
    if(id==='stageTrack'&&stagePanel.active())return
    clearSelection()
    if(shot.inCamera())button('myView').click()
    setTool('brush')
  },true)
}
const sound=setupAudio(()=>book.current,commit,status)
const shot=setupShot(()=>book.current,commit,paint)
const guides=setupGuides(platform.preferences)
el('commands-Studio').addEventListener('click',stop,true)
setupReplay(()=>book.current,commit)
setupSoundboard(()=>book.current,commit)
setupBoards(()=>book.current,commit,select,status)
setupStickers(()=>book.current,commit,captureRegion,patch=>{
  if(shot.inCamera())button('myView').click()
  setTool('select')
  const s=book.current,base=s.project.frames[s.frame].cels[s.layer]
  showPlaced(changeCel(s,()=>base.concat(patch)),patch,undefined,{base,ops:[patch],preview:patch})
},()=>!!box)
setupReferences(()=>book.current,commit,status)
setupPrism(()=>book.current,commit,(style,size,opacity,color)=>{
  setTool('brush')
  document.querySelector<HTMLButtonElement>('#brushStyles button[value='+style+']')!.click()
  colors.applyInk(color)
  for(const id of ['size','opacity']){
    const input=field(id)
    input.value=String(id==='size'?size:opacity)
    input.dispatchEvent(new Event('input'))
    input.dispatchEvent(new Event('change'))
  }
},()=>({style:toolbox.brush(),size:+field('size').value,opacity:+field('opacity').value,color:colors.value}))
const studio=setupStudio(()=>book.current,commit,platform.preferences)
const art=setupArtTools(el('artOptions'),platform.preferences,{
  current:()=>book.current,commit:commitArt,selection:currentArea,color:()=>colors.value,status,applyInk:colors.applyInk
})
const fx=setupFxTools(el('fxOptions'),platform.preferences,onion)
const reshape=setupReshape(el('reshapeOptions'),()=>book.current,currentArea,commit,cutArt,s=>{
  ctx.clearRect(0,0,paper.width,paper.height)
  ctx.drawImage(raster(s.project,s.frame),0,0)
})
// Each tool owns a disposable preview. Only its completed gesture may enter history.
let session:typeof art|typeof fx|typeof reshape|undefined
const reference=el('referenceLayer') as HTMLSelectElement
const fxMode=()=>tool==='erase'&&toolbox.soft()?'soft':tool
const usingFx=()=>['blend','soft'].includes(fxMode())
const prefs=penPreferences(platform.preferences)
const initialProject=saved
const recovery=setupRecovery(platform.openDrafts,(state,name)=>{
  if(saved!==book.current.project&&!confirm('Replace unsaved work with this recovery copy?'))return
  ;(el('recovery') as HTMLDialogElement).close()
  replaceProject(state,name,true)
},()=>book.current.project===initialProject&&pointer===-1&&!document.querySelector('dialog[open]'))
function checkpoint(){
  recovery.schedule(book.current,el('documentName').textContent||'Untitled',saved!==book.current.project)
}
function replaceProject(state:State,name:string,recovered=false){
  stop()
  recovery.newProject()
  transform=undefined
  const {width,height}=state.project
  if(paper.width!==width||paper.height!==height){
    clip=undefined
    paper.width=width;paper.height=height
    el('resolution').textContent=width+' \u00d7 '+height+' px'
  }
  book.current=state
  book.past=[];book.future=[]
  saved=recovered?undefined:state.project
  el('documentName').textContent=name
  button('fit').click()
  refresh()
  if(recovered)status('Recovered locally. Download a project to keep your edits.')
}

// Keep the cursor outside the artwork and its export buffers.
const tip=document.createElement('div')
tip.id='tip'
tip.setAttribute('aria-hidden','true')
desk.append(tip)
let hover:PointerEvent|undefined
function activeTip(e:PointerEvent){
  const style=tool==='brush'?toolbox.brush():'round'
  // Freeze the nib in canvas coordinates at contact. Replay and object
  // erasing then agree even if the pen or view rotates during the stroke.
  const tilt=style!=='round'&&prefs.tilt()?penAngle(e,angle):undefined
  const direction=tilt===undefined?undefined:flip*tilt
  return brushTip(style,+field('size').value,direction)
}
function updateTip(){
  if(stagePanel.mode()){
    paper.style.cursor=rig.active()?'grabbing':'grab'
    tip.hidden=true
    return
  }
  const panning=tool==='pan'||space||(pointer!==-1&&drag)
  const crosshair=['bucket','shapes','text','stamp','magicStamp','dropper','zoom'].includes(tool)||(tool==='erase'&&toolbox.whole())
  paper.style.cursor=panning?'grab':crosshair?'crosshair':tool==='select'?(box&&hover&&insideSelection(coords(hover))?'move':'crosshair'):'none'
  if(!hover||panning||crosshair||tool==='select'){tip.hidden=true;return}
  const {clientX,clientY}=hover
  if(document.elementFromPoint(clientX,clientY)!==paper){tip.hidden=true;return}
  const pressure=line?.points.at(-1)?.pressure??1
  const {size,nib}=usingFx()?{size:fx.diameter(),nib:undefined}:line??activeTip(hover)
  const diameter=tipDiameter(size,pressure)*scale
  const bounds=desk.getBoundingClientRect()
  tip.style.left=(clientX-bounds.left)+'px'
  tip.style.top=(clientY-bounds.top)+'px'
  tip.style.width=diameter+'px'
  tip.style.height=diameter*(nib?.aspect??1)+'px'
  tip.style.transform='translate(-50%,-50%) rotate('+(nib&&diameter>=6?flip*nib.angle+angle:0)+'rad)'
  tip.classList.toggle('fine',diameter<6)
  tip.hidden=false
}
desk.onpointerleave=()=>{hover=undefined;updateTip();el('coordinates').textContent=''}
function setTool(name:ToolId){
  stagePanel.draw()
  if(stagePanel.active()&&!['brush','erase','dropper','zoom','pan'].includes(name)){
    button('closeStage').click()
    status('Returned to 2D. Open 3D Set to see your changes.')
  }
  if(tool!==name){gesture=undefined;combine='new'}
  tool=name
  toolbox.show(name)
  studio.show(name)
  art.show(name)
  fx.show(fxMode())
  document.querySelector('.tool-options')!.scrollLeft=0
  outline()
  settings()
}

function settings(){
  updateTip()
  el('px').textContent=field('size').value+' px'
  el('pct').textContent=field('opacity').value+'%'
}
for(const id of ['size','opacity'])el(id).oninput=settings

let box:Rect|undefined,clip:Lift|undefined,placed:Lift|undefined
let shape:Lasso|undefined,clipShape:Lasso|undefined
let combine:'new'|'add'|'subtract'='new'
let transform:{pose:Pose,preview:Patch,drag?:{start:Pose,point:Point,handle:string}}|undefined
let prior:Area|undefined
let stencil:Rect[]|undefined
function currentArea():Area|undefined{return box?{box,shape}:undefined}
function setArea(area?:Area){
  box=area?.box;shape=area?.shape
  stencil=area?strips(area):undefined
  placed=undefined
  if(shape)setContour(shape.path,shape.bounds.w,shape.bounds.h)
  if(!box)combine='new'
  outline();updateTip()
}
function selectionModeChanged(){
  toolbox.show(tool)
  if(combine==='new')clearSelection()
}
function selectionControls(){
  const active=!!box&&!transform
  for(const id of ['rectangle','lasso'])button(id).hidden=!!transform
  for(const id of ['addArea','subtractArea','invertArea'])button(id).hidden=!active
  button('pasteArt').hidden=!clip||tool!=='select'||!!transform
  for(const id of ['transformArea','deleteArea','copyArt'])button(id).hidden=!active||tool!=='select'
  button('addArea').setAttribute('aria-pressed',String(combine==='add'))
  button('subtractArea').setAttribute('aria-pressed',String(combine==='subtract'))
  reshape.show(transform?'transform':tool)
  el('selectionTools').classList.toggle('editing',!!box)
  el('selectionTools').classList.toggle('transforming',!!transform)
  for(const id of ['flipX','flipY','applyArea','cancelArea'])button(id).hidden=!transform
}
for(const mode of ['add','subtract'] as const){
  button(mode+'Area').onclick=()=>{
    combine=combine===mode?'new':mode
    selectionControls()
    el('hint').textContent=combine==='new'?'Drag inside to move':'Trace an area to '+mode+'. Tap the highlighted mode again to move.'
  }
}
button('invertArea').onclick=()=>{if(box)setArea(combineArea({box,shape},undefined,false,paper))}
function protectedLayer(){
  const s=book.current
  if(!s.project.layers[s.layer].locked)return false
  status('Unlock this layer in Layers to edit it')
  return true
}
function lockedAlpha(){
  if(protectedLayer())return true
  const {project,layer}=book.current
  if(!project.layers[layer].alphaLock)return false
  status('Unlock transparency in Layers to change the outline')
  return true
}
function deleteArea(){
  if(lockedAlpha())return
  if(!box||!book.current.project.layers[book.current.layer].visible)return
  const cuts=selectionCuts(box,shape)
  commit(changeCel(book.current,cel=>cel.concat(cuts)))
}
button('deleteArea').onclick=deleteArea
let gesture:{x:number,y:number,original?:Rect,patch?:Patch,points?:Point[]}|undefined
function insideSelection(p:Point){
  return box&&containsPoint(box,p.x,p.y,shape)
}
const contour=document.querySelector('#region svg')!
function setContour(path:string,w:number,h:number){
  contour.setAttribute('viewBox','0 0 '+w+' '+h)
  for(const line of contour.children)line.setAttribute('d',path)
}
const region=el('region')
function outline(){
  if(!gesture&&!transform?.drag)selectionControls()
  region.classList.toggle('tracing',!!gesture?.points)
  region.classList.toggle('freehand',!!shape||!!gesture?.points)
  region.hidden=!box
  button('copyArt').disabled=!box
  button('pasteArt').disabled=!clip
  button('deleteArea').disabled=button('clearBox').disabled=!box
  button('clearBox').hidden=!box||!!transform
  region.classList.toggle('transforming',!!transform)
  if(!box)return
  if(!shape&&!gesture?.points)setContour('M0 0H'+box.w+'V'+box.h+'H0Z',box.w,box.h)
  const pose=transform?.pose??initialPose(box)
  const x=(pose.x-paper.width/2)*scale*flip,y=(pose.y-paper.height/2)*scale
  region.style.width=box.w*scale*pose.k+'px';region.style.height=box.h*scale*pose.k+'px'
  ;(contour as SVGElement).style.transform='scale('+pose.fx+','+pose.fy+')'
  region.style.left='calc(50% + '+(dx+x*Math.cos(angle)-y*Math.sin(angle))+'px)'
  region.style.top='calc(50% + '+(dy+y*Math.cos(angle)+x*Math.sin(angle))+'px)'
  region.style.transform='translate(-50%,-50%) rotate('+(angle+pose.turn*flip)+'rad) scaleX('+flip+')'
}
function clearSelection(){
  document.getElementById('priorRegion')?.remove()
  shape=prior=stencil=undefined
  combine='new'
  box=placed=gesture=undefined
  toolbox.show(tool)
  outline();updateTip()
}
function captureRegion(){
  const {project:p,frame,layer}=book.current
  return placed?.preview??(box?copyRegion(p.frames[frame].cels[layer],box,shape):undefined)
}
function cutArt(){
  if(lockedAlpha())return
  if(!box)return
  const next=cutSelection(book.current,{box,shape},copyArt)
  if(next!==book.current)commit(next)
}
function copyArt(){
  const patch=captureRegion()
  if(!patch){el('hint').textContent='Select artwork on this layer first';return false}
  const {project,frame,layer}=book.current
  const {ops}=placed??lift(project.frames[frame].cels[layer],{box:box!,shape},patch,paper)
  clip={preview:patch,base:[],ops}
  clipShape=shape;outline()
  el('hint').textContent='Copied · paste here or on another frame'
  return true
}
function showPlaced(s:State,r:Rect,selection:Lasso|undefined,item:Lift){
  commit(s)
  setArea({box:r,shape:selection})
  placed=item
  el('hint').textContent='Drag to position · Esc to deselect'
  outline();updateTip()
}
function pasteArt(){
  if(!clip||lockedAlpha())return
  stop();setTool('select')
  const s=book.current
  if(!s.project.layers[s.layer].visible)return status('Show the layer before pasting')
  const delta=box?32:0
  const r=shiftRect(clip.preview,delta,delta,paper)
  const item=translateLift(clip,r)
  item.base=s.project.frames[s.frame].cels[s.layer]
  showPlaced(changeCel(s,()=>item.base.concat(item.ops)),r,clipShape,item)
}
el('copyArt').onclick=copyArt
el('pasteArt').onclick=pasteArt
el('clearBox').onclick=clearSelection

function drawTransform(){
  if(!transform||!box)return
  previewMove(ctx,box,poseMatrix(transform.pose,box))
  outline()
}
function transformMode(enabled:boolean){
  for(const node of document.querySelectorAll<HTMLElement>('#menus,aside,.history-rail,.project-actions,#timeline,#colors')){
    node.inert=enabled
  }
  if(!enabled){transform=undefined;toolbox.show(tool);paint()}
  outline()
}
button('transformArea').onclick=()=>{
  if(lockedAlpha())return
  if(!box)return
  const {project,frame,layer}=book.current
  if(!project.layers[layer].visible)return status('Show the layer before transforming')
  const preview=captureRegion()
  if(!preview)return status('Select artwork to transform')
  prepareMove(project,frame,layer,onion,preview,placed?.base,shape)
  transform={pose:initialPose(box),preview}
  transformMode(true)
  el('hint').textContent='Drag corners to resize, round handle to rotate. Enter applies, Esc cancels.'
  button('applyArea').focus()
}
for(const key of ['fx','fy'] as const)button(key==='fx'?'flipX':'flipY').onclick=()=>{
  if(!transform)return
  transform.pose[key]*=-1
  drawTransform()
}
button('cancelArea').onclick=()=>transformMode(false)
button('applyArea').onclick=()=>{
  if(!box||!transform)return
  const {project,frame,layer}=book.current
  const {preview,pose}=transform
  const start=initialPose(box)
  if(pose.k===1&&!pose.turn&&pose.fx===1&&pose.fy===1&&pose.x===start.x&&pose.y===start.y)return transformMode(false)
  const item=placed??lift(project.frames[frame].cels[layer],{box,shape},preview,paper)
  const result=warp(item,{box,shape},pose,paper)
  if(!result)return status('Move the selection back inside the canvas')
  const patch=copyRegion(result.ops,result.area.box,result.area.shape)
  if(!patch)return status('Resize or move the artwork into view')
  transformMode(false)
  showPlaced(changeCel(book.current,()=>item.base.concat(result.ops)),result.area.box,result.area.shape,
    {base:item.base,ops:result.ops,preview:patch})
}
function startSelection(e:PointerEvent){
  const {x,y}=coords(e)
  if(combine==='new'&&box&&insideSelection({x,y})){
    const patch=captureRegion()
    if(patch){
      const {project,frame,layer}=book.current
      prepareMove(project,frame,layer,onion,patch,placed?.base,shape)
      gesture={x,y,original:box,patch};return
    }
  }
  prior=currentArea()
  if(box&&combine!=='new'){
    const guide=region.cloneNode(true) as HTMLElement
    guide.id='priorRegion'
    region.before(guide)
  }
  shape=undefined
  gesture={x,y}
  if(toolbox.freehand()){
    const {width,height}=book.current.project
    gesture.points=[{x:Math.max(0,Math.min(width,x)),y:Math.max(0,Math.min(height,y))}]
  }
}
function moveSelection(e:PointerEvent){
  if(!gesture)return
  const a=gesture,b=coords(e)
  if(a.original&&a.patch){
    box=shiftRect(a.original,b.x-a.x,b.y-a.y,paper)
    previewMove(ctx,box)
  }else if(a.points){
    // Sample in canvas coordinates. Keep the live path in one coordinate
    // system until release, then translate it to local selection coordinates.
    const {width,height}=book.current.project
    for(const event of strokeEvents(e)){
      const p=coords(event),last=a.points.at(-1)!
      const x=Math.max(0,Math.min(width,p.x)),y=Math.max(0,Math.min(height,p.y))
      if(Math.hypot(x-last.x,y-last.y)*scale>=1||event.type==='pointerup')a.points.push({x,y})
    }
    box={x:0,y:0,w:width,h:height}
    if(e.type!=='pointerup'&&!previewRequest)previewRequest=requestAnimationFrame(()=>{
      previewRequest=0
      if(gesture===a&&a.points)setContour('M'+a.points.map(p=>p.x+','+p.y).join(' '),width,height)
    })
  }else{
    const x=Math.max(0,Math.floor(Math.min(a.x,b.x))),y=Math.max(0,Math.floor(Math.min(a.y,b.y)))
    const w=Math.min(paper.width,Math.ceil(Math.max(a.x,b.x)))-x,h=Math.min(paper.height,Math.ceil(Math.max(a.y,b.y)))-y
    box=w>1&&h>1?{x,y,w,h}:undefined
  }
  outline()
}
function endSelection(e:PointerEvent){
  if(!gesture)return
  const {original,patch,points}=gesture
  if(e.type!=='pointerup'){clearSelection();paint();return}
  moveSelection(e);gesture=undefined
  if(points){
    shape=makeLasso(points)
    box=shape?.bounds
    if(shape)setContour(shape.path,shape.bounds.w,shape.bounds.h)
    outline()
  }
  document.getElementById('priorRegion')?.remove()
  const before=prior
  prior=undefined
  if(!original){
    const next=currentArea()
    if(before&&combine!=='new')setArea(next?combineArea(before,next,combine==='subtract',paper):before)
    else setArea(next)
  }
  if(original&&patch&&box&&(original.x!==box.x||original.y!==box.y)){
    const {project,frame,layer}=book.current
    const item=translateLift(placed??lift(project.frames[frame].cels[layer],{box:original,shape},patch,paper),box)
    showPlaced(changeCel(book.current,()=>item.base.concat(item.ops)),box,shape,item)
  }else{
    paint()
    el('hint').textContent=box?'Drag to move · Copy to reuse':'Drag around artwork on this layer'
  }
}
function view(){
  scale=Math.max(.01,Math.min((desk.clientWidth-26)/paper.width,(desk.clientHeight-26)/paper.height))*zoom
  paper.style.transform='translate(-50%,-50%) translate('+dx+'px,'+dy+'px) rotate('+angle+'rad) scale('+scale*flip+','+scale+')'
  rig.show(book.current,playing||shot.inCamera()?undefined:stagePanel.mode(),{zoom:scale,angle,flip,dx,dy,width:desk.clientWidth,height:desk.clientHeight})
  guides.view(scale)
  shot.view(playing)
  outline()
  field('zoomRange').value=String(Math.round(100*zoom))
  el('fit').textContent=Math.round(100*zoom)+'%'
  el('zoomStatus').textContent='Zoom '+Math.round(100*zoom)+'%'
  updateTip()
}
new ResizeObserver(view).observe(desk)
function magnify(factor:number){zoom=stepZoom(zoom,factor);view()}
field('zoomRange').oninput=()=>{zoom=+field('zoomRange').value/100;view()}
el('less').onclick=()=>magnify(.8)
el('more').onclick=()=>magnify(1.25)
el('fit').onclick=()=>{zoom=flip=1;angle=dx=dy=0;view()}
el('flipView').onclick=()=>{flip*=-1;view()}
el('rotate').onclick=()=>{angle+=Math.PI/12;view()}
desk.onwheel=e=>{e.preventDefault();if(pointer<0)magnify(e.deltaY<0?1.12:1/1.12)}
function paint(){
  const {project:p,frame:i}=book.current
  ctx.clearRect(0,0,p.width,p.height)
  stagePanel.refresh()
  const camera=playing||shot.inCamera()
  shot.view(playing)
  if(camera)ctx.drawImage(shotRaster(p,i,undefined,playing?'playback':true),0,0)
  else{
    const offset=shot.ghostOffset()
    Object.assign(onion,{offsetX:offset.x,offsetY:offset.y})
    const hasGhosts=onion.enabled&&ghost(ctx,p,i,onion)
    const source=raster(p,i)
    if(hasGhosts||!stagePanel.active())ctx.drawImage(source,0,0)
    if(stagePanel.active())previewStage(ctx,book.current,hasGhosts?paper:source)
  }
  rig.show(book.current,camera?undefined:stagePanel.mode())
  if(!playing)updateTip()
  scenes.position(book.current)
  timeline.position(book.current,playing)
}

let listedLayers:State['project']['layers']|undefined
function updateLayers(){
  const {layers}=book.current.project
  if(layers===listedLayers)return
  listedLayers=layers
  const value=reference.value
  reference.replaceChildren(new Option('Active layer',''))
  for(const l of layers)reference.add(new Option(l.name,l.name))
  reference.value=layers.some(l=>l.name===value)?value:''
  reference.hidden=layers.length<=1
}
reference.onchange=()=>{
  if(reference.value&&toolbox.bucket.visible)button('visible').click()
}
button('visible').addEventListener('click',()=>{if(toolbox.bucket.visible)reference.value=''})
function refresh(keep=false){
  updateLayers()
  if(!keep)clearSelection()
  else{placed=undefined;outline()}
  timeline.refresh(book.current)
  button('undo').disabled=!book.past.length
  button('redo').disabled=!book.future.length
  status(saved===book.current.project?'':'Unsaved changes')
  paint()
}
function commitArt(s:State,keep=false){
  if(protectedLayer()){paint();return}
  const result=alphaEdit(book.current,s)
  if(result===book.current){
    paint()
    status('Unlock transparency in Layers to edit this area')
    return
  }
  commit(result,keep)
}
function commit(s:State,keep=false){stop();book.commit(s);checkpoint();refresh(keep)}
function select(i:number){
  stop()
  if(book.current.project.frames[i])book.current={...book.current,frame:i}
  refresh()
}
for(const op of ['blank','copy','delete','left','right'] as const)
  el(op==='delete'?'remove':op).onclick=()=>commit(editFrame(book.current,op))
for(const op of ['undo','redo'] as const)el(op).onclick=()=>{stop();book[op]();checkpoint();refresh()}
el('onion').onclick=()=>{onion.enabled=!onion.enabled;paint()}
function number(id:string){const input=field(id);return Math.max(1,Math.min(Number(input.max),Math.round(+input.value)))}
field('fps').onchange=()=>commit({...book.current,project:{...book.current.project,fps:number('fps')}})
field('hold').onchange=()=>commit(editFrame(book.current,'hold',number('hold')))
let raf=0
function stop(){
  if(!playing)return
  playing=false;sound.stop();cancelAnimationFrame(raf);refresh()
}
el('play').onclick=()=>{
  if(playing)return stop()
  clearSelection();playing=true
  const start=performance.now(),p=book.current.project
  const offset=p.frames.slice(0,book.current.frame).reduce((t,f)=>t+f.hold,0)*1000/p.fps
  const duration=p.frames.reduce((n,f)=>n+f.hold,0)*1000/p.fps
  const loop=scenes.loop()
  sound.play(offset,loop)
  paint()
  function tick(){
    const elapsed=performance.now()-start+offset
    if(!loop&&elapsed>=duration){
      book.current={...book.current,frame:p.frames.length-1}
      return stop()
    }
    const frame=frameAt(p,elapsed)
    if(frame!==book.current.frame){book.current={...book.current,frame};paint()}
    raf=requestAnimationFrame(tick)
  }
  raf=requestAnimationFrame(tick)
}

const force=trackForce(desk)
let lastRaw:Sample|undefined
function coords(e:PointerEvent){
  const r=desk.getBoundingClientRect()
  const x=(e.clientX-r.left-r.width/2-dx)/scale,y=(e.clientY-r.top-r.height/2-dy)/scale
  return {x:paper.width/2+flip*(x*Math.cos(angle)+y*Math.sin(angle)),y:paper.height/2+y*Math.cos(angle)-x*Math.sin(angle),
    pressure:prefs.pressure(e.pointerType,force(e).value),tiltX:e.tiltX??0,tiltY:e.tiltY??0,time:e.timeStamp}
}
function liveInk(stroke:Stroke){
  preview(ctx,stroke)
  if(stagePanel.active())previewStage(ctx,book.current,paper,true)
}
function sample(e:PointerEvent){
  if(!line)return
  const raw=coords(e)
  const pos=stagePanel.active()?planeContact(raw,book.current):raw
  if(!pos)return
  lastRaw={...raw,...pos}
  const b=steadyPoint(line.points.at(-1),lastRaw,scale,prefs.strength())
  segment(line.points.at(-1)??b,b,line)
  line.points.push(b)
}
// Wait for release so a second finger or pointer cancellation can abort a tap.
let fillPoint:{x:number,y:number}|undefined
function fillAt(point:{x:number,y:number}){
  const {project:p,frame,layer}=book.current
  const options=toolbox.bucket
  const target=bucketReference(p,layer,reference.value)
  const source=fillSource(p,frame,target,options.visible)
  const patch=bucketPatch(source,p.width,p.height,point.x,point.y,colors.value,target===layer?options:{...options,visible:true},box?maskBytes({box,shape},paper):undefined)
  if(patch)commitArt(changeCel(book.current,cel=>[...cel,patch]),true)
  else status(options.gaps?'No fill. Try turning off Close gaps.':'No change')
}

let sweep:ReturnType<typeof objectSweep>|undefined
function removeObjects(e:PointerEvent){
  if(!sweep)return
  let changed=false
  for(const point of strokeEvents(e))if(sweep.visit(coords(point)))changed=true
  if(changed&&!previewRequest)previewRequest=requestAnimationFrame(()=>{
    previewRequest=0
    if(sweep)previewObjects(ctx,sweep.result())
  })
}
let previewRequest=0
function startInput(e:PointerEvent,pan:boolean){
  stop()
  const mode=stagePanel.mode()
  drag=pan||(!mode&&tool==='pan')||space||e.button===1
  if(!drag&&mode&&!shot.inCamera()){
    if(!rig.begin(book.current,mode,coords(e),e.target as HTMLElement)){
      status(mode==='doll'?'Drag the body or a joint to pose. Choose Brush to draw.':'Drag the object or a label. Choose Brush to draw.')
      return false
    }
  }else if(!drag){
    if(e.target!==paper&&!transform)return false
    const {project:p,layer,frame}=book.current
    if(tool==='zoom'){magnify(e.shiftKey ? .8 : 1.25);return false}
    if(tool==='dropper'){pickInk(e);return false}
    if(shot.inCamera()){status('Switch to My View to draw');return false}
    if(stagePanel.active()){
      if(tool!=='brush'&&!(tool==='erase'&&!toolbox.soft()&&!toolbox.whole())){
        status('Use Brush or Pixel eraser here. Close 3D Set for other tools.')
        return false
      }
      if(!planeContact(coords(e),book.current)){status('Start inside the drawing plane');return false}
    }
    if(protectedLayer())return false
    if((tool==='erase'||tool==='select'||tool==='blend')&&lockedAlpha())return false
    if(!p.layers[layer].visible){status('Show the selected layer to draw');return false}
    if(transform)transform.drag={point:coords(e),handle:(e.target as HTMLElement).dataset.handle??'',start:transform.pose}
    else if(tool==='bucket')fillPoint=coords(e)
    else if(usingFx()){
      if(!fx.begin(fxMode(),coords(e),book.current,box?maskBytes({box,shape},paper):undefined))return false
      session=fx
    }else if(['text','shapes','stamp','magicStamp'].includes(tool)){
      if(!art.begin(tool,coords(e),book.current,colors.value))return false
      session=art
    }else if(tool==='select'){
      if(reshape.begin(tool,coords(e),book.current,colors.value))session=reshape
      else startSelection(e)
    }
    else{
      prepare(p,frame,layer,onion)
      if(tool==='erase'&&toolbox.whole()){
        const mask=box?maskBytes({box,shape},paper):undefined
        sweep=objectSweep(p.frames[frame].cels[layer],mask,mask?line=>clipped(line,mask,true,paper):undefined,paper)
        removeObjects(e)
      }else{
        // Freeze the preset for the entire gesture, including its final sample.
        const strokeStyle=tool==='brush'?toolbox.brush():'round'
        const opacity=+field('opacity').value/100
        line={...(tool==='brush'&&studio.behind()?{behind:true}:{}),...(stencil?{clip:stencil}:{}),points:[],color:colors.value,...activeTip(e),
          opacity:strokeStyle==='marker'?opacity*.4:opacity,erase:tool==='erase'}
        sample(e);liveInk(line)
      }
    }
  }
  pointer=e.pointerId
  hover=e;updateTip()
  return true
}
function moveInput(e:PointerEvent,deltaX:number,deltaY:number){
  const {x,y}=coords(e)
  el('coordinates').textContent=x>=0&&x<paper.width&&y>=0&&y<paper.height
    ? Math.floor(x)+', '+Math.floor(y)+' px' : ''
  if(pointer===-1){hover=e;updateTip();return}
  if(pointer!==e.pointerId)return
  hover=e
  if(drag){dx+=deltaX;dy+=deltaY;view()}
  else if(rig.active()){
    // One render per display refresh, regardless of stylus sample rate.
    if(!previewRequest)previewRequest=requestAnimationFrame(()=>{
      previewRequest=0
      const draft=hover&&rig.change(book.current,coords(hover))
      if(draft)previewRig(draft)
    })
  }
  else if(transform?.drag){
    const {start,point,handle}=transform.drag
    transform.pose=dragPose(start,point,{x,y},handle)
    drawTransform()
  }
  else if(session)session.move(coords(e))
  else if(sweep)removeObjects(e)
  else if(gesture)moveSelection(e)
  else if(line){
    for(const pen of strokeEvents(e))sample(pen)
    if(!previewRequest)previewRequest=requestAnimationFrame(()=>{
      previewRequest=0
      if(line)liveInk(line)
      updateTip()
    })
  }
}
function endInput(e:PointerEvent){
  cancelAnimationFrame(previewRequest)
  previewRequest=0
  if(e.pointerId!==pointer)return
  pointer=-1
  if(rig.active()){
    const next=rig.change(book.current,coords(e))
    rig.cancel()
    if(next&&next!==book.current)commit(next)
    else paint()
    return
  }
  if(transform?.drag){
    const {start,point,handle}=transform.drag
    transform.pose=dragPose(start,point,coords(e),handle)
    transform.drag=undefined
    drawTransform()
    return
  }
  if(session){
    const active=session
    session=undefined
    const result=active.end(coords(e))
    if(result&&result!==book.current)commitArt(result,active===reshape||active===fx&&result.frame===book.current.frame)
    else paint()
    return
  }
  if(fillPoint){
    const point=fillPoint
    fillPoint=undefined
    fillAt(point)
    return
  }
  if(sweep){
    const {project,frame,layer}=book.current
    // A cancelled drag never reaches here. One completed sweep is one undo.
    const result=sweep.result()
    sweep=undefined
    if(result!==project.frames[frame].cels[layer])commit(changeCel(book.current,()=>result),true)
    return
  }
  endSelection(e)
  // Flush the distance still held by the smoothing filter. Pointer-up has
  // zero pressure on many devices, so use the last contact pressure.
  if(line&&lastRaw){
    const last=line.points.at(-1)!
    if(last.x!==lastRaw.x||last.y!==lastRaw.y){
      segment(last,lastRaw,line)
      line.points.push(lastRaw)
    }
  }
  lastRaw=undefined
  const stroke=line;line=undefined
  hover=e.type==='pointerup'&&e.pointerType!=='touch'?e:undefined
  updateTip()
  if(stroke&&stencil&&!clipped(stroke,maskBytes({box:box!,shape},paper),false,paper)){
    paint()
    return
  }
  if(stroke)commitArt(changeCel(book.current,cel=>{
    const copies=tool==='brush'?guides.mirrors(stroke):[]
    const next=[...cel,stroke,...copies]
    if(!copies.length&&!book.current.project.layers[book.current.layer].alphaLock)finishStroke(cel,next,stroke)
    return next
  }),true)
}
const interacting=setupInput(desk,{
  begin:startInput,move:moveInput,end:endInput,
  cancel(){
    cancelAnimationFrame(previewRequest)
    previewRequest=0
    pointer=-1
    rig.cancel()
    sweep=undefined
    session?.cancel()
    session=undefined
    fillPoint=undefined
    line=hover=lastRaw=undefined
    if(transform){
      if(transform.drag)transform.pose=transform.drag.start
      transform.drag=undefined
      drawTransform()
      return
    }
    if(gesture){
      document.getElementById('priorRegion')?.remove()
      const previous=gesture.original?{box:gesture.original,shape}:prior
      gesture=prior=undefined
      setArea(previous)
    }
    updateTip()
    paint()
  },
  read:()=>({zoom,angle,dx,dy}),
  transform(state){zoom=state.zoom;angle=state.angle;dx=state.dx;dy=state.dy;view()},
  penOnly:prefs.penOnly,
  history(redo){if(!transform)button(redo?'redo':'undo').click()},
  canPick:()=>tool==='brush'&&!drag&&!stagePanel.mode(),
  pick:pickInk
})
function pickInk(e:PointerEvent){
    const point=stagePanel.active()?planeContact(coords(e),book.current):coords(e)
    if(!point)return
    const {x,y}=point
    if(x<0||y<0||x>=paper.width||y>=paper.height)return
    const {project,frame}=book.current
    const pixel=raster(project,frame).getContext('2d')!.getImageData(Math.floor(x),Math.floor(y),1,1).data
    const color=sampleInk(pixel)
    if(!color)return status('No color here')
    colors.applyInk(color)
    status('Picked '+colors.value)
}
setupPanels(platform.preferences,interacting)
document.addEventListener('click',e=>{if(interacting())e.stopPropagation()},true)
document.onkeydown=e=>{
  if(e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLInputElement&&e.target.type==='text')return
  if(e.target instanceof HTMLSelectElement||interacting()||document.querySelector('dialog[open]')||(e.target instanceof HTMLInputElement&&e.target.type==='number'))return
  if(transform){
    if(e.key==='Escape')button('cancelArea').click()
    else if(['[',']','+','=','-'].includes(e.key)&&!e.ctrlKey&&!e.metaKey){
      e.preventDefault()
      const p=transform.pose
      if(e.key==='['||e.key===']')p.turn+=(e.key==='['?-1:1)*Math.PI/36
      else p.k=Math.max(.02,Math.min(32,p.k*(e.key==='-'?1/1.1:1.1)))
      drawTransform()
    }
    else if(e.key==='Enter'&&!(e.target instanceof HTMLButtonElement))button('applyArea').click()
    else if(e.key.startsWith('Arrow')){
      e.preventDefault()
      const p=transform.pose,step=e.shiftKey?10:1
      if(e.key==='ArrowLeft')p.x-=step
      if(e.key==='ArrowRight')p.x+=step
      if(e.key==='ArrowUp')p.y-=step
      if(e.key==='ArrowDown')p.y+=step
      drawTransform()
    }
    return
  }
  if(e.key==='F1'||e.key==='?'){e.preventDefault();button('help').click();return}
  if(e.ctrlKey||e.metaKey){
    if(e.key.toLowerCase()==='x'&&box){e.preventDefault();cutArt();return}
    if(e.key.toLowerCase()==='c'&&box){e.preventDefault();copyArt();return}
    if(e.key.toLowerCase()==='v'&&clip){e.preventDefault();pasteArt();return}
    const id=({o:'open',s:'save',z:e.shiftKey?'redo':'undo',y:'redo'} as Record<string,string>)[e.key.toLowerCase()]
    if(id){e.preventDefault();button(id).click()}
    return
  }
  if(e.target instanceof HTMLInputElement&&e.target.type==='range'&&e.key.startsWith('Arrow'))return
  // Pan over the drawing even if a mouse click left a toolbar button focused.
  if(e.code==='Space'&&(hover||!(e.target instanceof HTMLButtonElement))){
    e.preventDefault();space=true;updateTip()
  }
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')select(book.current.frame+(e.key==='ArrowLeft'?-1:1))
  if((e.key==='Delete'||e.key==='Backspace')&&box){e.preventDefault();deleteArea()}
  if(e.key==='Escape')clearSelection()
  if(e.key==='+'||e.key==='=')magnify(1.25)
  if(e.key==='-')magnify(.8)
  if(!e.altKey)toolbox.shortcut(e.key)
}
document.onkeyup=e=>{if(e.code==='Space'){space=false;updateTip()}}
window.onblur=()=>{space=false;hover=undefined;updateTip()}
setupFileCommands(platform,{
  current:()=>book.current,
  dirty:()=>saved!==book.current.project,
  stop,status,replaceProject,
  markSaved(project){
    saved=project
    checkpoint()
    recovery.flush()
  }
})
window.onbeforeunload=e=>{recovery.flush();if(saved!==book.current.project){e.preventDefault();e.returnValue=true}}
setTool(tool);view();refresh()
