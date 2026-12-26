import {positionPatch,shiftRect} from './selection.ts'
import type {Rect,Patch} from './project.ts'
import {copyRegion,prepareMove,previewMove} from './render.ts'
import {exportLoop} from './export.ts'
import {History,changeCel,editFrame,editLayer,frameAt} from './project.ts'
import type {State,Stroke,Project} from './project.ts'
import {raster,prepare,segment,preview,ghost,tipDiameter} from './render.ts'
import {parseProject} from './storage.ts'

const el=(id:string)=>document.getElementById(id)!
const field=(id:string)=>el(id) as HTMLInputElement
const button=(id:string)=>el(id) as HTMLButtonElement
const pressed=(b:Element,active:boolean)=>b.setAttribute('aria-pressed',String(active))
const paper=el('paper') as HTMLCanvasElement,ctx=paper.getContext('2d')!
const desk=el('desk'),book=new History()
let saved:Project=book.current.project
let tool='brush',onion=true,playing=false,space=false
let zoom=1,angle=0,dx=0,dy=0,scale=1
let line:Stroke|undefined,pointer=-1,drag=false
const status=(text:string)=>el('status').textContent=text
// Keep the cursor outside the artwork and its export buffers.
const tip=document.createElement('div')
tip.id='tip'
tip.setAttribute('aria-hidden','true')
desk.append(tip)
let hover:PointerEvent|undefined
function updateTip(){
  const panning=tool==='pan'||space||(pointer!==-1&&drag)
  paper.style.cursor=panning?'grab':tool==='select'?(box?'move':'crosshair'):'none'
  if(!hover||panning||tool==='select'){tip.hidden=true;return}
  const {clientX,clientY}=hover
  if(document.elementFromPoint(clientX,clientY)!==paper){tip.hidden=true;return}
  const pressure=line?.points.at(-1)?.pressure??1
  const diameter=tipDiameter(line?.size??+field('size').value,pressure)*scale
  const bounds=desk.getBoundingClientRect()
  tip.style.left=(clientX-bounds.left)+'px'
  tip.style.top=(clientY-bounds.top)+'px'
  tip.style.width=tip.style.height=diameter+'px'
  tip.classList.toggle('fine',diameter<6)
  tip.hidden=false
}
desk.onpointerleave=()=>{hover=undefined;updateTip()}
function setTool(name:string){
  if(tool!==name)clearSelection()
  tool=name
  el('selectionTools').hidden=tool!=='select'
  for(const id of ['brush','erase','pan','select'])pressed(button(id),tool===id)
  updateTip()
}
for(const id of ['brush','erase','pan','select'])el(id).onclick=()=>setTool(id)
for(const color of ['#302347','#ffffff','#7950df','#428bff','#ff526b','#fa8838','#1eb694','#ffce37']){
  const swatch=document.createElement('button')
  swatch.style.background=color
  swatch.title=color
  swatch.onclick=()=>{field('color').value=color;setTool('brush');settings()}
  el('palette').append(swatch)
}
function settings(){
  updateTip()
  el('px').textContent=field('size').value+' px'
  el('pct').textContent=field('opacity').value+'%'
  for(const b of el('palette').children)b.classList.toggle('picked',b.getAttribute('title')===field('color').value)
}
for(const id of ['size','opacity','color'])el(id).oninput=settings
let box:Rect|undefined,clip:Patch|undefined,placed:Patch|undefined
let gesture:{x:number,y:number,original?:Rect,patch?:Patch}|undefined
const region=el('region')
function outline(){
  region.hidden=!box
  button('copyArt').disabled=!box
  button('pasteArt').disabled=!clip
  button('clearBox').disabled=!box
  if(!box)return
  const x=(box.x+box.w/2-960)*scale,y=(box.y+box.h/2-540)*scale
  region.style.width=box.w*scale+'px';region.style.height=box.h*scale+'px'
  region.style.left='calc(50% + '+(dx+x*Math.cos(angle)-y*Math.sin(angle))+'px)'
  region.style.top='calc(50% + '+(dy+y*Math.cos(angle)+x*Math.sin(angle))+'px)'
  region.style.transform='translate(-50%,-50%) rotate('+angle+'rad)'
}
function clearSelection(){
  box=placed=gesture=undefined
  el('hint').textContent='Drag around artwork on this layer'
  outline();updateTip()
}
function captureRegion(){
  const {project:p,frame,layer}=book.current
  return placed??(box?copyRegion(p.frames[frame].cels[layer],box):undefined)
}
function copyArt(){
  const patch=captureRegion()
  if(!patch){el('hint').textContent='Select artwork on this layer first';return}
  clip=patch;outline()
  el('hint').textContent='Copied · paste here or on another frame'
}
function showPlaced(s:State,r:Rect){
  commit(s)
  box=r
  placed=s.project.frames[s.frame].cels[s.layer].at(-1) as Patch
  el('hint').textContent='Drag to position · Esc to deselect'
  outline();updateTip()
}
function pasteArt(){
  if(!clip)return
  stop();setTool('select')
  const s=book.current
  if(!s.project.layers[s.layer].visible)return status('Show the layer before pasting')
  const delta=box?32:0
  const r=shiftRect(clip,delta,delta)
  showPlaced(positionPatch(s,clip,r,'paste'),r)
}
el('copyArt').onclick=copyArt
el('pasteArt').onclick=pasteArt
el('clearBox').onclick=clearSelection

function startSelection(e:PointerEvent){
  const {x,y}=coords(e)
  if(box&&x>=box.x&&x<box.x+box.w&&y>=box.y&&y<box.y+box.h){
    const patch=captureRegion()
    if(patch){
      const {project,frame,layer}=book.current
      prepareMove(project,frame,layer,onion,patch,!!placed)
      gesture={x,y,original:box,patch};return
    }
  }
  clearSelection();gesture={x,y}
}
function moveSelection(e:PointerEvent){
  if(!gesture)return
  const a=gesture,b=coords(e)
  if(a.original&&a.patch){
    box=shiftRect(a.original,b.x-a.x,b.y-a.y)
    previewMove(ctx,box)
  }else{
    const x=Math.max(0,Math.floor(Math.min(a.x,b.x))),y=Math.max(0,Math.floor(Math.min(a.y,b.y)))
    const w=Math.min(1920,Math.ceil(Math.max(a.x,b.x)))-x,h=Math.min(1080,Math.ceil(Math.max(a.y,b.y)))-y
    box=w>1&&h>1?{x,y,w,h}:undefined
  }
  outline()
}
function endSelection(e:PointerEvent){
  if(!gesture)return
  const {original,patch}=gesture
  if(e.type!=='pointerup'){clearSelection();paint();return}
  moveSelection(e);gesture=undefined
  if(original&&patch&&box&&(original.x!==box.x||original.y!==box.y)){
    showPlaced(positionPatch(book.current,patch,box,placed?'reposition':'move'),box)
  }else{
    paint()
    el('hint').textContent=box?'Drag to move · Copy to reuse':'Drag around artwork on this layer'
  }
}
function view(){
  scale=Math.max(.01,Math.min((desk.clientWidth-44)/1920,(desk.clientHeight-44)/1080))*zoom
  paper.style.transform='translate(-50%,-50%) translate('+dx+'px,'+dy+'px) rotate('+angle+'rad) scale('+scale+')'
  outline()
  el('fit').textContent=zoom===1?'Fit':Math.round(100*zoom)+'%'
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
  if(onion&&!playing)ghost(ctx,p,i)
  ctx.drawImage(raster(p,i),0,0)
  el('position').textContent='Frame '+(i+1)+' / '+p.frames.length
  field('hold').value=String(p.frames[i].hold)
  const row=el('frames')
  for(const [j,b] of Array.from(row.children).entries())pressed(b,j===i)
  row.children[i]?.scrollIntoView({block:'nearest',inline:'nearest'})
}
const thumbs=new WeakMap<object,HTMLCanvasElement>()
let lastLayers:Project['layers']|undefined
function refresh(){
  clearSelection()
  const {project:p,layer,frame}=book.current
  el('layers').replaceChildren()
  function layerBtn(text:string,action:()=>void,title:string){
    const b=document.createElement('button')
    b.textContent=text;b.title=title;b.onclick=action;el('layers').append(b)
    return b
  }
  layerBtn('+ Layer',()=>commit(editLayer(book.current,'add')),'Add layer').disabled=p.layers.length>=24
  layerBtn('−',()=>commit(editLayer(book.current,'delete')),'Delete selected layer').disabled=p.layers.length===1
  el('layers').append(document.createElement('br'))
  p.layers.forEach((l,j)=>{
    const b=layerBtn(l.name,()=>{stop();book.current={...book.current,layer:j};refresh()},'Select layer')
    pressed(b,j===layer)
    layerBtn(l.visible?'◉':'○',()=>commit(editLayer({...book.current,layer:j},'toggle')),'Toggle visibility')
    el('layers').append(document.createElement('br'))
  })
  el('frames').replaceChildren()
  p.frames.forEach((f,j)=>{
    const b=document.createElement('button')
    const thumb=document.createElement('canvas')
    thumb.width=160;thumb.height=90
    const cached=lastLayers===p.layers?thumbs.get(f):undefined
    thumb.getContext('2d')!.drawImage(cached??raster(p,j),0,0,160,90)
    thumbs.set(f,thumb)
    b.append(thumb,String(j+1).padStart(2,'0')+'   ·   ×'+f.hold)
    b.onclick=()=>select(j)
    el('frames').append(b)
  })
  lastLayers=p.layers
  pressed(el('onion'),onion)
  field('fps').value=String(p.fps)
  button('undo').disabled=!book.past.length
  button('redo').disabled=!book.future.length
  button('left').disabled=frame===0
  button('right').disabled=frame===p.frames.length-1
  button('remove').disabled=p.frames.length===1
  button('blank').disabled=button('copy').disabled=p.frames.length>=1000
  status(saved===p?'Flipbook · 1920 × 1080':'Unsaved changes')
  paint()
}
function commit(s:State){stop();book.commit(s);refresh()}
function select(i:number){
  stop()
  if(book.current.project.frames[i])book.current={...book.current,frame:i}
  refresh()
}
for(const op of ['blank','copy','delete','left','right'] as const)
  el(op==='delete'?'remove':op).onclick=()=>commit(editFrame(book.current,op))
for(const op of ['undo','redo'] as const)el(op).onclick=()=>{stop();book[op]();refresh()}
el('onion').onclick=()=>{onion=!onion;refresh()}
function number(id:string){const input=field(id);return Math.max(1,Math.min(Number(input.max),Math.round(+input.value)))}
field('fps').onchange=()=>commit({...book.current,project:{...book.current.project,fps:number('fps')}})
field('hold').onchange=()=>commit(editFrame(book.current,'hold',number('hold')))
let raf=0
function stop(){
  if(!playing)return
  playing=false;cancelAnimationFrame(raf);el('play').textContent='▶ Play';refresh()
}
el('play').onclick=()=>{
  if(playing)return stop()
  clearSelection();playing=true;el('play').textContent='Ⅱ Stop'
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

function coords(e:PointerEvent){
  const r=desk.getBoundingClientRect()
  const x=(e.clientX-r.left-r.width/2-dx)/scale,y=(e.clientY-r.top-r.height/2-dy)/scale
  return {x:960+x*Math.cos(angle)+y*Math.sin(angle),y:540+y*Math.cos(angle)-x*Math.sin(angle),
    pressure:e.pointerType==='pen'?e.pressure:1,tiltX:e.tiltX,tiltY:e.tiltY,time:e.timeStamp}
}
function sample(e:PointerEvent){
  if(!line)return
  const b=coords(e)
  segment(line.points.at(-1)??b,b,line)
  line.points.push(b)
}
desk.onpointerdown=e=>{
  if(pointer!==-1||e.button>1)return
  stop()
  drag=tool==='pan'||space||e.button===1
  if(!drag){
    if(e.target!==paper)return
    const {project:p,layer,frame}=book.current
    if(!p.layers[layer].visible)return status('Show the selected layer to draw')
    if(tool==='select')startSelection(e)
    else{
    prepare(p,frame,layer,onion)
    line={points:[],color:field('color').value,size:+field('size').value,opacity:+field('opacity').value/100,erase:tool==='erase'}
    sample(e);preview(ctx,line)
    }
  }
  pointer=e.pointerId;desk.setPointerCapture(pointer)
  hover=e;updateTip()
}
desk.onpointermove=e=>{
  if(pointer===-1){hover=e;updateTip();return}
  if(pointer!==e.pointerId)return
  hover=e
  if(drag){dx+=e.movementX;dy+=e.movementY;view()}
  else if(gesture)moveSelection(e)
  else if(line){
    const samples=e.getCoalescedEvents?.()
    for(const pen of samples?.length?samples:[e])sample(pen)
    preview(ctx,line)
    updateTip()
  }
}
desk.onlostpointercapture=desk.onpointercancel=desk.onpointerup=e=>{
  if(e.pointerId!==pointer)return
  pointer=-1
  endSelection(e)
  const stroke=line;line=undefined
  hover=e.type==='pointerup'&&e.pointerType!=='touch'?e:undefined
  updateTip()
  if(stroke)commit(changeCel(book.current,cel=>[...cel,stroke]))
}
document.addEventListener('click',e=>{if(pointer>=0)e.stopPropagation()},true)
document.onkeydown=e=>{
  if(pointer>=0||saveMenu.open||(e.target instanceof HTMLInputElement&&e.target.type==='number'))return
  if(e.ctrlKey||e.metaKey){
    if(e.key.toLowerCase()==='c'&&box){e.preventDefault();copyArt();return}
    if(e.key.toLowerCase()==='v'&&clip){e.preventDefault();pasteArt();return}
    const id=({s:'save',z:e.shiftKey?'redo':'undo',y:'redo'} as Record<string,string>)[e.key.toLowerCase()]
    if(id){e.preventDefault();button(id).click()}
    return
  }
  if(e.code==='Space'){e.preventDefault();space=true;updateTip()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')select(book.current.frame+(e.key==='ArrowLeft'?-1:1))
  if(e.key==='Escape')clearSelection()
  if(e.key.toLowerCase()==='m')setTool('select')
  if(e.key==='b')setTool('brush')
  if(e.key==='e')setTool('erase')
  if(e.key==='h')setTool('pan')
}
document.onkeyup=e=>{if(e.code==='Space'){space=false;updateTip()}}
window.onblur=()=>{space=false;hover=undefined;updateTip()}
function download(blob:Blob,name:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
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
    const blob=await exportLoop(p,format,n=>info.textContent='Rendering drawing '+n+' of '+p.frames.length+'…',task.signal)
    if(!task.signal.aborted){
      download(blob,'Flipbook.'+format);saveMenu.close()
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
el('projectFile').onclick=()=>{
  saveMenu.close()
  saved=book.current.project
  download(new Blob([JSON.stringify(saved)],{type:'application/json'}),'Flipbook.animancy')
  status('Download requested · check your files')
}
el('png').onclick=()=>{
  const {project,frame}=book.current
  raster(project,frame).toBlob(blob=>{if(blob)download(blob,'Drawing-'+(frame+1)+'.png')})
}
el('open').onclick=()=>{stop();field('file').click()}
field('file').onchange=async()=>{
  const input=field('file'),file=input.files?.[0]
  if(!file)return
  input.value=''
  try{
    const p=parseProject(await file.text())
    if(saved!==book.current.project&&!confirm('Replace unsaved work? Cancel to save a copy first.'))return
    stop();book.current={project:p,frame:0,layer:0}
    book.past=[];book.future=[];saved=p;button('fit').click();refresh()
  }catch{status('Cannot open this file · check format and version')}
}
window.onbeforeunload=e=>{if(saved!==book.current.project){e.preventDefault();e.returnValue=true}}
setTool(tool);settings();view();refresh()
