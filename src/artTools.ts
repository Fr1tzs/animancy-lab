import type {Preferences} from './platform.ts'
import {changeCel,type State,type Patch} from './project.ts'
import {copyRegion,raster} from './render.ts'
import {readProject} from './storage.ts'
import {unpackPixels,pixelPayload,type Point} from './selection.ts'
import type {Area} from './mask.ts'
import {stampSequence,stampBounds,inkBox,dragBounds,polygonPoints,captionFonts,captionAt,setCaption,type Caption,type CaptionPatch} from './artGeometry.ts'

type ArtEditor={
  current():State
  commit(state:State):void
  color():string
  applyInk(color:string):void
  status(message:string):void
  selection():Area|undefined
}

function artSurface(width:number,height:number){
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  return canvas.getContext('2d',{willReadFrequently:true})!
}

// Keep only the touched bounds, even when a gesture ends outside the page.
function artPixels(surface:CanvasRenderingContext2D,x:number,y:number,width:number,height:number):Patch|undefined{
  const left=Math.max(0,Math.floor(x)),top=Math.max(0,Math.floor(y))
  const w=Math.min(surface.canvas.width,Math.ceil(x+width))-left
  const h=Math.min(surface.canvas.height,Math.ceil(y+height))-top
  if(w<1||h<1)return
  const {data}=surface.getImageData(left,top,w,h)
  if(data.some((value,i)=>i%4===3&&value))return {kind:'patch',x:left,y:top,w,h,...pixelPayload(data)}
}

function paintCaption(surface:CanvasRenderingContext2D,point:Point,c:Caption){
  const {words,font,size,color,balloon}=c
  surface.save()
  surface.font=size+'px '+font
  surface.textBaseline='middle'
  const pad=balloon?size*.55:size*.15
  const margin=Math.ceil(size*.15)
  const width=Math.min(surface.canvas.width-2*(pad+margin),surface.measureText(words).width)
  const w=width+pad*2,h=size*1.25+pad*2,tail=balloon?size*.48:0
  // A tap near the edge should leave the entire caption available to edit.
  const x=Math.max(margin,Math.min(point.x-pad,surface.canvas.width-w-margin))
  const y=Math.max(margin,Math.min(point.y-pad,surface.canvas.height-h-tail-margin))
  if(balloon){
    surface.beginPath()
    surface.roundRect(x,y,w,h,Math.min(size,w/3))
    surface.fillStyle='white'
    surface.fill()
    surface.strokeStyle=color
    surface.lineWidth=Math.max(1,size/18)
    surface.stroke()
    surface.beginPath()
    surface.moveTo(x+w*.38,y+h-1)
    surface.lineTo(x+w*.28,y+h+tail)
    surface.lineTo(x+w*.57,y+h-1)
    surface.fill()
    surface.stroke()
  }
  surface.fillStyle=color
  surface.fillText(words,x+pad,y+pad+size*.625,width)
  surface.restore()
  return {x:x-margin,y:y-margin,w:w+2*margin,h:h+tail+2*margin,anchor:{x:x+pad,y:y+pad}}
}

export function setupArtTools(host:HTMLElement,preferences:Preferences,editor:ArtEditor){
  const paper=document.getElementById('paper') as HTMLCanvasElement
  // The overlay shares the paper's transform. Its pixels never enter an
  // export or a recovery snapshot, including when a second touch cancels.
  const surface=artSurface(1,1)
  const preview=surface.canvas
  preview.setAttribute('aria-hidden','true')
  Object.assign(preview.style,{position:'absolute',left:'50%',top:'50%',pointerEvents:'none'})
  function resetSurface(){
    if(preview.width!==paper.width)preview.width=paper.width
    if(preview.height!==paper.height)preview.height=paper.height
    surface.clearRect(0,0,preview.width,preview.height)
    preview.style.transform=paper.style.transform
  }
  function group(tool:string,template:string){
    const container=document.createElement('div')
    container.style.display='contents'
    container.hidden=true
    container.dataset.art=tool
    container.innerHTML=template
    host.append(container)
    return container
  }
  function numberValue(control:HTMLInputElement){
    return Math.max(+control.min,Math.min(+control.max,Math.round(control.valueAsNumber||+control.defaultValue)))
  }
  function remember(container:HTMLElement){
    for(const input of container.querySelectorAll<HTMLInputElement|HTMLSelectElement>('input,select')){
      if(input.type==='text'||input.type==='file')continue
      const key='animancy-art-'+input.id
      const saved=preferences.get(key)
      if(input instanceof HTMLSelectElement){
        if(saved!==null&&Array.from(input.options).some(o=>o.value===saved))input.value=saved
      }else if(input.type==='checkbox')input.checked=saved==='true'
      else if(saved!==null&&Number.isFinite(+saved)&&+saved>=+input.min&&+saved<=+input.max)input.value=saved
      input.addEventListener('change',()=>{
        if(input instanceof HTMLInputElement&&input.type==='number')input.value=String(numberValue(input))
        preferences.set(key,input instanceof HTMLInputElement&&input.type==='checkbox'?String(input.checked):input.value)
      })
    }
  }

  const textBar=group('text',`
    <input type="text" id="captionText" aria-label="Caption text" placeholder="Type here" maxlength="500" size="12">
    <select id="captionFont" aria-label="Font"><option value="sans-serif">Sans</option><option value="serif">Serif</option><option value="monospace">Mono</option><option value="cursive">Script</option></select>
    <label>Size <input type="number" id="captionSize" min="8" max="256" value="64"></label>
    <label><input type="checkbox" id="captionBalloon"> Balloon</label>
    <button id="captionApply" hidden>Apply</button>`)
  const words=textBar.querySelector<HTMLInputElement>('#captionText')!
  const font=textBar.querySelector('select')!
  const fontSize=textBar.querySelector<HTMLInputElement>('#captionSize')!
  const balloon=textBar.querySelector<HTMLInputElement>('#captionBalloon')!
  const apply=textBar.querySelector('button')!
  remember(textBar)
  let editing:{state:State,patch:CaptionPatch}|undefined
  function clearEditor(){
    editing=undefined
    apply.hidden=true
  }
  function captionSettings(color:string):Caption{
    return {words:words.value.trim(),font:captionFonts[font.selectedIndex],size:numberValue(fontSize),
      color,balloon:balloon.checked,left:0,top:0}
  }
  function textEdit(state:State,point:Point,color:string,prior?:CaptionPatch){
    if(!words.value.trim()){
      editor.status('Type a caption in the toolbar first.')
      words.focus()
      return
    }
    const c=captionSettings(color)
    const {x,y,w,h,anchor}=paintCaption(surface,point,c)
    const pixels=artPixels(surface,x,y,w,h)
    if(!pixels)return
    c.left=anchor.x-pixels.x
    c.top=anchor.y-pixels.y
    return setCaption(state,{...pixels,caption:c},prior)
  }
  function loadCaption(state:State,patch:CaptionPatch){
    const c=patch.caption
    editor.applyInk(c.color)
    words.value=c.words
    font.value=c.font
    fontSize.value=String(c.size)
    balloon.checked=c.balloon
    editing={state,patch}
    apply.hidden=false
    words.focus()
    words.select()
  }
  apply.onclick=()=>{
    if(!editing)return
    const {state,patch}=editing
    const current=editor.current()
    if(current.project!==state.project||current.layer!==state.layer||current.frame!==state.frame){
      clearEditor()
      editor.status('Tap the caption again to edit it.')
      return
    }
    resetSurface()
    const anchor={x:patch.x+patch.caption.left,y:patch.y+patch.caption.top}
    const result=textEdit(current,anchor,editor.color(),patch)
    if(result){
      clearEditor()
      editor.commit(result)
    }
  }
  words.onkeydown=e=>{
    e.stopPropagation()
    if(e.key==='Enter'&&editing)apply.click()
    if(e.key==='Escape'){clearEditor();words.blur()}
  }


  const shapeBar=group('shapes',`
    <select id="shapeKind" aria-label="Shape">
      <option>Line</option><option>Rectangle</option><option>Ellipse</option><option>Polygon</option>
    </select>
    <label hidden>Sides <input type="number" id="shapeSides" min="3" max="16" value="5"></label>
    <label>Width <input type="number" id="shapeWidth" min="1" max="128" value="8"></label>
    <select id="shapePaint" aria-label="Shape paint"><option>Outline</option><option>Fill</option><option>Both</option></select>
    <label hidden>Fill <input id="shapeFill" type="color" value="#ffffff"></label>`)
  remember(shapeBar)
  const kind=shapeBar.querySelector<HTMLSelectElement>('#shapeKind')!
  const sides=shapeBar.querySelector<HTMLInputElement>('#shapeSides')!
  const weight=shapeBar.querySelector<HTMLInputElement>('#shapeWidth')!
  const paintMode=shapeBar.querySelector<HTMLSelectElement>('#shapePaint')!
  const secondary=shapeBar.querySelector<HTMLInputElement>('#shapeFill')!
  const savedFill=preferences.get('animancy-art-shapeFill')
  if(savedFill&&/^#[0-9a-f]{6}$/i.test(savedFill))secondary.value=savedFill
  function shapeControls(){
    sides.parentElement!.hidden=kind.value!=='Polygon'
    paintMode.hidden=kind.value==='Line'
    weight.parentElement!.hidden=!paintMode.hidden&&paintMode.value==='Fill'
    secondary.parentElement!.hidden=paintMode.hidden||paintMode.value!=='Both'
  }
  kind.onchange=paintMode.onchange=shapeControls
  shapeControls()
  function paintShape(start:Point,end:Point,color:string){
    const {x,y,w,h}=dragBounds(start,end)
    const line=kind.value==='Line'
    const thickness=numberValue(weight)
    surface.save()
    surface.beginPath()
    if(line){
      surface.moveTo(start.x,start.y)
      surface.lineTo(end.x,end.y)
    }else if(kind.value==='Rectangle')surface.rect(x,y,w,h)
    else if(kind.value==='Ellipse')surface.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,2*Math.PI)
    else{
      for(const p of polygonPoints(start,end,numberValue(sides)))surface.lineTo(p.x,p.y)
      surface.closePath()
    }
    if(!line&&paintMode.value!=='Outline'){
      surface.fillStyle=paintMode.value==='Both'?secondary.value:color
      surface.fill()
    }
    if(line||paintMode.value!=='Fill'){
      surface.strokeStyle=color
      surface.lineCap='round'
      surface.lineJoin='round'
      surface.lineWidth=thickness
      surface.stroke()
    }
    surface.restore()
    return dragBounds(start,end,thickness/2+2)
  }


  function stampControls(id:string,presets:string,more:string){
    const bar=group(id,`
      <select id="${id}Style" aria-label="Stamp design">${presets}</select>
      <label>Size <input id="${id}Size" type="number" min="8" max="512" value="160"></label>
      <label>Turn ° <input id="${id}Turn" type="number" min="-360" max="360" value="0"></label>
      ${more}`)
    remember(bar)
    return {bar,style:bar.querySelector('select')!,size:bar.querySelector<HTMLInputElement>('#'+id+'Size')!,
      turn:bar.querySelector<HTMLInputElement>('#'+id+'Turn')!}
  }
  const stamp=stampControls('stamp','<option>Star</option><option>Heart</option><option>Flower</option>',
    '<button id="stampCapture" title="Use the selected area or active layer as a stamp">Capture</button>')
  let captured:HTMLCanvasElement|undefined
  stamp.bar.querySelector('button')!.onclick=()=>{
    const {project,frame,layer}=editor.current()
    const area=editor.selection()
    const bounds=area?.box??{x:0,y:0,w:project.width,h:project.height}
    const patch=copyRegion(project.frames[frame].cels[layer],bounds,area?.shape)
    if(!patch)return editor.status('Select marks on this layer first.')
    const bytes=patch.rgba??new Uint8ClampedArray(patch.w*patch.h*4)
    if(patch.runs)unpackPixels(patch.runs,bytes)
    const ink=inkBox(bytes,patch.w)
    if(!ink)return
    const crop=artSurface(ink.w,ink.h)
    crop.putImageData(new ImageData(new Uint8ClampedArray(bytes),patch.w,patch.h),-ink.x,-ink.y)
    captured=crop.canvas
    if(stamp.style.options.length===3)stamp.style.add(new Option('Captured'))
    stamp.style.value='Captured'
    editor.status('Tap the canvas to stamp your drawing.')
  }

  function stampDesign(design:string,color:string){
    surface.fillStyle=color
    surface.beginPath()
    if(design==='Heart'){
      surface.moveTo(0,.46)
      surface.bezierCurveTo(-1,-.2,-.22,-.7,0,-.29)
      surface.bezierCurveTo(.22,-.7,1,-.2,0,.46)
    }else if(design==='Flower'){
      for(let i=0;i<6;i++){
        surface.moveTo(.17,.27)
        surface.arc(0,.27,.17,0,2*Math.PI)
        surface.rotate(Math.PI/3)
      }
      surface.moveTo(.14,0)
      surface.arc(0,0,.14,0,2*Math.PI)
    }else for(let i=0;i<10;i++){
      const radius=i%2 ? .22 : .5
      surface.lineTo(radius*Math.sin(i*Math.PI/5),-radius*Math.cos(i*Math.PI/5))
    }
    surface.fill()
  }
  function drawStamp(tool:typeof stamp,point:Point,color:string,image?:HTMLCanvasElement,phase=0){
    const size=numberValue(tool.size),turn=numberValue(tool.turn)*Math.PI/180
    const fit=image?size/Math.max(image.width,image.height):1
    const w=image?image.width*fit:size,h=image?image.height*fit:size
    surface.save()
    surface.translate(point.x,point.y)
    surface.rotate(turn)
    if(image)surface.drawImage(image,-w/2,-h/2,w,h)
    else{
      const zoom=tool.style.value==='Pulse' ? .72+.28*Math.cos(phase*2*Math.PI) : 1
      if(tool.style.value==='Spin')surface.rotate(phase*2*Math.PI)
      surface.scale(size*zoom,size*zoom)
      stampDesign(tool.style.value==='Pulse'?'Heart':tool.style.value,color)
    }
    surface.restore()
    return stampBounds(point,w,h,turn)
  }


  const magic=stampControls('magicStamp','<option>Spin</option><option>Pulse</option>',`
    <select id="magicSpeed" aria-label="Speed"><option value="0.5">½×</option><option value="1" selected>1×</option><option value="2">2×</option></select>
    <label><input id="magicLoop" type="checkbox"> Loop</label>
    <button id="stampImport" title="Open an Animancy file or image sequence">Import</button>
    <input hidden type="file" accept=".animancy,image/png,image/jpeg,image/webp" multiple>`)
  const speed=magic.bar.querySelector<HTMLSelectElement>('#magicSpeed')!
  const loop=magic.bar.querySelector<HTMLInputElement>('#magicLoop')!
  const picker=magic.bar.querySelector<HTMLInputElement>('input[type=file]')!
  const importButton=magic.bar.querySelector('button')!
  let imported:{images:HTMLCanvasElement[],holds:number[],fps:number}|undefined
  importButton.onclick=()=>picker.click()
  picker.onchange=async()=>{
    const files=Array.from(picker.files??[])
    if(!files.length)return
    picker.value=''
    importButton.disabled=true
    try{
      if(files.reduce((sum,f)=>sum+f.size,0)>32*1024*1024)throw Error('Choose up to 32 MB of artwork.')
      const images:HTMLCanvasElement[]=[]
      const capture=(source:HTMLCanvasElement|ImageBitmap)=>{
        const k=Math.min(1,384/Math.max(source.width,source.height))
        const image=artSurface(Math.max(1,Math.round(k*source.width)),Math.max(1,Math.round(k*source.height)))
        image.drawImage(source,0,0,image.canvas.width,image.canvas.height)
        images.push(image.canvas)
      }
      let fps=12,holds=files.map(()=>1)
      if(files.length===1&&/\.animancy$/i.test(files[0].name)){
        const project=await readProject(files[0])
        if(project.frames.length>48)throw Error('Choose an animation of up to 48 drawings.')
        fps=project.fps
        holds=project.frames.map(f=>f.hold)
        // Finish a synchronous render pass before yielding control back to
        // the editor. The shared rasterizer recycles its three canvases.
        const active=editor.current()
        try{project.frames.forEach((_,i)=>capture(raster(project,i)))}
        finally{raster(active.project,active.frame)}
      }else{
        if(files.length>48)throw Error('Choose up to 48 images.')
        for(const file of files){
          if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose images or one Animancy file.')
          const image=await createImageBitmap(file)
          try{capture(image)}finally{image.close()}
        }
      }
      imported={images,holds,fps}
      if(magic.style.options.length===2)magic.style.add(new Option('Imported'))
      magic.style.value='Imported'
      editor.status('Tap the page to place this sequence.')
    }catch(error){editor.status(error instanceof Error?error.message:'Could not open the stamp.')}
    finally{importButton.disabled=false}
  }
  function animatedStamp(state:State,point:Point,color:string){
    const custom=magic.style.value==='Imported'?imported:undefined
    const holds=custom?.holds??Array<number>(12).fill(1)
    const patches=holds.map((_,i)=>{
      resetSurface()
      const {x,y,w,h}=drawStamp(magic,point,color,custom?.images[i],i/holds.length)
      return artPixels(surface,x,y,w,h)
    })
    const result=stampSequence(state,patches,holds,custom?.fps??12,+speed.value,loop.checked)
    if(!result)editor.status('Check the placement, or use a shorter stamp to fit 1,000 drawings.')
    return result
  }

  type Contact={state:State,tool:string,start:Point,color:string}
  let gesture:Contact|undefined
  let activeTool=''
  function cancel(){
    gesture=undefined
    preview.remove()
  }
  function show(tool:string){
    if(tool!==activeTool){
      clearEditor()
      cancel()
      activeTool=tool
    }
    let visible=false
    for(const child of host.querySelectorAll<HTMLElement>('[data-art]')){
      child.hidden=child.dataset.art!==tool
      if(!child.hidden)visible=true
    }
    host.hidden=!visible
  }
  function renderArt(action:Contact,point:Point){
    resetSurface()
    const {tool,start,color}=action
    if(tool==='shapes')return paintShape(start,point,color)
    if(tool==='text')return paintCaption(surface,point,captionSettings(color))
    if(tool==='stamp')return drawStamp(stamp,point,color,stamp.style.value==='Captured'?captured:undefined)
    return drawStamp(magic,point,color,magic.style.value==='Imported'?imported?.images[0]:undefined)
  }
  function move(point:Point){
    if(gesture)renderArt(gesture,point)
  }
  function begin(tool:string,start:Point,state:State,color:string){
    if(!['text','shapes','stamp','magicStamp'].includes(tool))return false
    gesture={state,tool,start,color}
    paper.after(preview)
    move(start)
    return true
  }
  function end(point:Point){
    if(!gesture)return
    const action=gesture
    const {state,tool,color,start}=action
    cancel()
    if(editor.current()!==state)return
    if(tool==='text'){
      clearEditor()
      const prior=captionAt(state,start)
      if(prior&&Math.hypot(point.x-start.x,point.y-start.y)<10){
        loadCaption(state,prior)
        return
      }
      resetSurface()
      return textEdit(state,point,color)
    }
    if(tool==='magicStamp')return animatedStamp(state,point,color)
    const {x,y,w,h}=renderArt(action,point)
    const patch=artPixels(surface,x,y,w,h)
    if(patch)return changeCel(state,cel=>[...cel,patch])
  }
  return {show,begin,move,end,cancel}
}
