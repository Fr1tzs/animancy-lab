import {setupPanels} from './panels.ts'
import {initialPose,dragPose,poseMatrix,warp,type Pose} from './transform.ts'
import {lift,translateLift,clipped,type Lift} from './lift.ts'
import {combineArea,maskBytes,strips,type Area} from './mask.ts'
import {bucketPatch} from './bucket.ts'
import {objectSweep} from './objects.ts'
import {brushTip,steadyPoint,trackForce,strokeEvents} from './strokes.ts'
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
import {readProject,projectBlob} from './storage.ts'

const el=(id:string)=>document.getElementById(id)!
const field=(id:string)=>el(id) as HTMLInputElement
const button=(id:string)=>el(id) as HTMLButtonElement
const paper=el('paper') as HTMLCanvasElement,ctx=paper.getContext('2d')!
const desk=el('desk'),book=new History()
let saved:Project|undefined=book.current.project
let tool:ToolId='brush'
const onion:OnionRange={enabled:true,before:1,after:1}
let playing=false,space=false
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
    commit(editLayer({...book.current,layer:index},op))
  }
})
const colors = setupColors(platform.preferences,()=>{if(tool!=='bucket')setTool('brush')})
setupMenus()
const actions=document.createElement('section')
actions.id='selectionActions'
for(const id of ['transformArea','copyArt','pasteArt','deleteArea','clearBox'])actions.append(el(id))
el('menus').append(actions)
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
function updateTip(){
  const panning=tool==='pan'||space||(pointer!==-1&&drag)
  const crosshair=tool==='bucket'||(tool==='erase'&&toolbox.whole())
  paper.style.cursor=panning?'grab':crosshair?'crosshair':tool==='select'?(box&&hover&&insideSelection(coords(hover))?'move':'crosshair'):'none'
  if(!hover||panning||crosshair||tool==='select'){tip.hidden=true;return}
  const {clientX,clientY}=hover
  if(document.elementFromPoint(clientX,clientY)!==paper){tip.hidden=true;return}
  const pressure=line?.points.at(-1)?.pressure??1
  const {size,nib}=line??brushTip(tool==='brush'?toolbox.brush():'round',+field('size').value)
  const diameter=tipDiameter(size,pressure)*scale
  const bounds=desk.getBoundingClientRect()
  tip.style.left=(clientX-bounds.left)+'px'
  tip.style.top=(clientY-bounds.top)+'px'
  tip.style.width=diameter+'px'
  tip.style.height=diameter*(nib?.aspect??1)+'px'
  tip.style.transform='translate(-50%,-50%) rotate('+(nib&&diameter>=6?nib.angle+angle:0)+'rad)'
  tip.classList.toggle('fine',diameter<6)
  tip.hidden=false
}
desk.onpointerleave=()=>{hover=undefined;updateTip();el('coordinates').textContent=''}
function setTool(name:ToolId){
  if(tool!==name){gesture=undefined;combine='new'}
  tool=name
  toolbox.show(name)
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
button('invertArea').onclick=()=>{if(box)setArea(combineArea({box,shape}))}
function deleteArea(){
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
  const x=(pose.x-960)*scale,y=(pose.y-540)*scale
  region.style.width=box.w*scale*pose.k+'px';region.style.height=box.h*scale*pose.k+'px'
  ;(contour as SVGElement).style.transform='scale('+pose.fx+','+pose.fy+')'
  region.style.left='calc(50% + '+(dx+x*Math.cos(angle)-y*Math.sin(angle))+'px)'
  region.style.top='calc(50% + '+(dy+y*Math.cos(angle)+x*Math.sin(angle))+'px)'
  region.style.transform='translate(-50%,-50%) rotate('+(angle+pose.turn)+'rad)'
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
function copyArt(){
  const patch=captureRegion()
  if(!patch){el('hint').textContent='Select artwork on this layer first';return}
  const {project,frame,layer}=book.current
  const {ops}=placed??lift(project.frames[frame].cels[layer],{box:box!,shape},patch)
  clip={preview:patch,base:[],ops}
  clipShape=shape;outline()
  el('hint').textContent='Copied · paste here or on another frame'
}
function showPlaced(s:State,r:Rect,selection:Lasso|undefined,item:Lift){
  commit(s)
  setArea({box:r,shape:selection})
  placed=item
  el('hint').textContent='Drag to position · Esc to deselect'
  outline();updateTip()
}
function pasteArt(){
  if(!clip)return
  stop();setTool('select')
  const s=book.current
  if(!s.project.layers[s.layer].visible)return status('Show the layer before pasting')
  const delta=box?32:0
  const r=shiftRect(clip.preview,delta,delta)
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
  for(const node of document.querySelectorAll<HTMLElement>('#menus,aside,.project-actions,#timeline,#colors')){
    node.inert=enabled
  }
  if(!enabled){transform=undefined;toolbox.show(tool);paint()}
  outline()
}
button('transformArea').onclick=()=>{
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
  const item=placed??lift(project.frames[frame].cels[layer],{box,shape},preview)
  const result=warp(item,{box,shape},pose)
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
    box=shiftRect(a.original,b.x-a.x,b.y-a.y)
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
    const w=Math.min(1920,Math.ceil(Math.max(a.x,b.x)))-x,h=Math.min(1080,Math.ceil(Math.max(a.y,b.y)))-y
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
    if(before&&combine!=='new')setArea(next?combineArea(before,next,combine==='subtract'):before)
    else setArea(next)
  }
  if(original&&patch&&box&&(original.x!==box.x||original.y!==box.y)){
    const {project,frame,layer}=book.current
    const item=translateLift(placed??lift(project.frames[frame].cels[layer],{box:original,shape},patch),box)
    showPlaced(changeCel(book.current,()=>item.base.concat(item.ops)),box,shape,item)
  }else{
    paint()
    el('hint').textContent=box?'Drag to move · Copy to reuse':'Drag around artwork on this layer'
  }
}
function view(){
  scale=Math.max(.01,Math.min((desk.clientWidth-26)/1920,(desk.clientHeight-26)/1080))*zoom
  paper.style.transform='translate(-50%,-50%) translate('+dx+'px,'+dy+'px) rotate('+angle+'rad) scale('+scale+')'
  outline()
  el('zoomStatus').textContent='Zoom '+Math.round(100*zoom)+'%'
  updateTip()
}
new ResizeObserver(view).observe(desk)
function magnify(factor:number){zoom=Math.min(10,Math.max(.25,zoom*factor));view()}
el('less').onclick=()=>magnify(.8)
el('more').onclick=()=>magnify(1.25)
el('fit').onclick=()=>{zoom=1;angle=dx=dy=0;view()}
el('rotate').onclick=()=>{angle+=Math.PI/12;view()}
desk.onwheel=e=>{e.preventDefault();if(pointer<0)magnify(e.deltaY<0?1.12:1/1.12)}
function paint(){
  const {project:p,frame:i}=book.current
  ctx.clearRect(0,0,p.width,p.height)
  if(onion.enabled&&!playing)ghost(ctx,p,i,onion)
  ctx.drawImage(raster(p,i),0,0)
  timeline.position(book.current,playing)
}

function refresh(keep=false){
  if(!keep)clearSelection()
  else{placed=undefined;outline()}
  timeline.refresh(book.current)
  button('undo').disabled=!book.past.length
  button('redo').disabled=!book.future.length
  status(saved===book.current.project?'':'Unsaved changes')
  paint()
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
  playing=false;cancelAnimationFrame(raf);refresh()
}
el('play').onclick=()=>{
  if(playing)return stop()
  clearSelection();playing=true
  const start=performance.now(),p=book.current.project
  const offset=p.frames.slice(0,book.current.frame).reduce((t,f)=>t+f.hold,0)*1000/p.fps
  paint()
  function tick(){
    const frame=frameAt(p,performance.now()-start+offset)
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
  return {x:960+x*Math.cos(angle)+y*Math.sin(angle),y:540+y*Math.cos(angle)-x*Math.sin(angle),
    pressure:prefs.pressure(e.pointerType,force(e).value),tiltX:e.tiltX,tiltY:e.tiltY,time:e.timeStamp}
}
function sample(e:PointerEvent){
  if(!line)return
  lastRaw=coords(e)
  const b=steadyPoint(line.points.at(-1),lastRaw,scale,prefs.strength())
  segment(line.points.at(-1)??b,b,line)
  line.points.push(b)
}
// Wait for release so a second finger or pointer cancellation can abort a tap.
let fillPoint:{x:number,y:number}|undefined
function fillAt(point:{x:number,y:number}){
  const {project:p,frame,layer}=book.current
  const options=toolbox.bucket
  const source=fillSource(p,frame,layer,options.visible)
  const patch=bucketPatch(source,p.width,p.height,point.x,point.y,colors.value,options,box?maskBytes({box,shape}):undefined)
  if(patch)commit(changeCel(book.current,cel=>[...cel,patch]),true)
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
  drag=pan||tool==='pan'||space||e.button===1
  if(!drag){
    if(e.target!==paper&&!transform)return false
    const {project:p,layer,frame}=book.current
    if(!p.layers[layer].visible){status('Show the selected layer to draw');return false}
    if(transform)transform.drag={point:coords(e),handle:(e.target as HTMLElement).dataset.handle??'',start:transform.pose}
    else if(tool==='bucket')fillPoint=coords(e)
    else if(tool==='select')startSelection(e)
    else{
      prepare(p,frame,layer,onion)
      if(tool==='erase'&&toolbox.whole()){
        const mask=box?maskBytes({box,shape}):undefined
        sweep=objectSweep(p.frames[frame].cels[layer],mask,mask?line=>clipped(line,mask,true):undefined)
        removeObjects(e)
      }else{
        // Freeze the preset for the entire gesture, including its final sample.
        const strokeStyle=tool==='erase'?'round':toolbox.brush()
        const opacity=+field('opacity').value/100
        line={...(stencil?{clip:stencil}:{}),points:[],color:colors.value,...brushTip(strokeStyle,+field('size').value),
          opacity:strokeStyle==='marker'?opacity*.4:opacity,erase:tool==='erase'}
        sample(e);preview(ctx,line)
      }
    }
  }
  pointer=e.pointerId
  hover=e;updateTip()
  return true
}
function moveInput(e:PointerEvent,deltaX:number,deltaY:number){
  const {x,y}=coords(e)
  el('coordinates').textContent=x>=0&&x<1920&&y>=0&&y<1080
    ? Math.floor(x)+', '+Math.floor(y)+' px' : ''
  if(pointer===-1){hover=e;updateTip();return}
  if(pointer!==e.pointerId)return
  hover=e
  if(drag){dx+=deltaX;dy+=deltaY;view()}
  else if(transform?.drag){
    const {start,point,handle}=transform.drag
    transform.pose=dragPose(start,point,{x,y},handle)
    drawTransform()
  }
  else if(sweep)removeObjects(e)
  else if(gesture)moveSelection(e)
  else if(line){
    for(const pen of strokeEvents(e))sample(pen)
    if(!previewRequest)previewRequest=requestAnimationFrame(()=>{
      previewRequest=0
      if(line)preview(ctx,line)
      updateTip()
    })
  }
}
function endInput(e:PointerEvent){
  cancelAnimationFrame(previewRequest)
  previewRequest=0
  if(e.pointerId!==pointer)return
  pointer=-1
  if(transform?.drag){
    const {start,point,handle}=transform.drag
    transform.pose=dragPose(start,point,coords(e),handle)
    transform.drag=undefined
    drawTransform()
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
  if(stroke&&stencil&&!clipped(stroke,maskBytes({box:box!,shape}))){
    paint()
    return
  }
  if(stroke)commit(changeCel(book.current,cel=>{
    const next=[...cel,stroke]
    finishStroke(cel,next,stroke)
    return next
  }),true)
}
const interacting=setupInput(desk,{
  begin:startInput,move:moveInput,end:endInput,
  cancel(){
    cancelAnimationFrame(previewRequest)
    previewRequest=0
    pointer=-1
    sweep=undefined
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
  canPick:()=>tool==='brush'&&!drag,
  pick(e){
    const {x,y}=coords(e)
    if(x<0||y<0||x>=1920||y>=1080)return
    const {project,frame}=book.current
    const pixel=raster(project,frame).getContext('2d')!.getImageData(Math.floor(x),Math.floor(y),1,1).data
    if(!pixel[3])return status('No color here')
    colors.applyInk('#'+Array.from(pixel.slice(0,3),v=>v.toString(16).padStart(2,'0')).join(''))
    status('Picked '+colors.value)
  }
})
setupPanels(platform.preferences,interacting)
document.addEventListener('click',e=>{if(interacting())e.stopPropagation()},true)
document.onkeydown=e=>{
  if(interacting()||document.querySelector('dialog[open]')||(e.target instanceof HTMLInputElement&&e.target.type==='number'))return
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
  if(e.ctrlKey||e.metaKey){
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
  if(!e.altKey)toolbox.shortcut(e.key)
}
document.onkeyup=e=>{if(e.code==='Space'){space=false;updateTip()}}
window.onblur=()=>{space=false;hover=undefined;updateTip()}
const saveMenu=el('saveMenu') as HTMLDialogElement
let exporting:AbortController|undefined
el('save').onclick=()=>{
  stop()
  const p=book.current.project
  const seconds=p.frames.reduce((n,f)=>n+f.hold,0)/p.fps
  el('summary').textContent='1920 × 1080 · '+p.fps+' FPS · '+seconds.toFixed(2)+' seconds'
  el('exportInfo').textContent='Videos and GIFs use a white background. Save an editable copy to keep your layers.'
  saveMenu.showModal()
}
el('cancelSave').onclick=()=>{exporting?.abort();saveMenu.close()}
saveMenu.oncancel=()=>{exporting?.abort()}
async function saveAnimation(format:'gif'|'mp4'){
  if(exporting)return
  const task=exporting=new AbortController()
  const p=book.current.project,info=el('exportInfo')
  const options=['videoFile','gifFile','projectFile'].map(button)
  options.forEach(b=>b.disabled=true)
  try{
    info.textContent='Preparing '+format.toUpperCase()+'…'
    const blob=await platform.animation(p,format,n=>info.textContent='Rendering drawing '+n+' of '+p.frames.length+'…',task.signal)
    if(!task.signal.aborted){
      if(!await platform.save(blob,'Flipbook.'+format)||task.signal.aborted)return
      saveMenu.close()
      status(format.toUpperCase()+' exported · save project to keep edits')
    }
  }catch(err){
    if(!task.signal.aborted)info.textContent=err instanceof Error?err.message:'Could not export. Try another format.'
  }finally{
    options.forEach(b=>b.disabled=false)
    exporting=undefined
  }
}
el('videoFile').onclick=()=>saveAnimation('mp4')
el('gifFile').onclick=()=>saveAnimation('gif')
el('projectFile').onclick=async()=>{
  saveMenu.close()
  try{
    // A native save dialog may finish after the user edits or opens another project.
    const project=book.current.project
    if(!await platform.save(projectBlob(project),'Flipbook.animancy')||project!==book.current.project)return
    saved=project
    checkpoint();recovery.flush()
  }catch{return status('Download failed. Keep this tab open and retry.')}
  status('Download requested · check your files')
}
el('png').onclick=async()=>{
  const {project,frame}=book.current
  try{
    await platform.save(await platform.png(project,frame),'Drawing-'+(frame+1)+'.png')
  }catch{status('Could not export PNG. Please retry.')}
}
el('open').onclick=()=>{
  stop()
  platform.pickProject(openProject)
}
async function openProject(name:string,data:Blob){
  try{
    const p=await readProject(data)
    if(saved!==book.current.project&&!confirm('Replace unsaved work? Cancel to save a copy first.'))return
    replaceProject({project:p,frame:0,layer:0},name)
  }catch{status('Cannot open this file · check format and version')}
}
window.onbeforeunload=e=>{recovery.flush();if(saved!==book.current.project){e.preventDefault();e.returnValue=true}}
setTool(tool);view();refresh()
