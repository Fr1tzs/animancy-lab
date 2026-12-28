import type {State,Stroke} from './project.ts'
import {brushTargets,editBrushPreset,swapBrush,type MadeBrush} from './brushMaker.ts'
import {prismEdit,prismAllowed,type PrismPreset} from './prism.ts'
import {brushTip,type BrushStyle} from './strokes.ts'
import {raster,segment} from './render.ts'

type BrushSettings=Omit<MadeBrush,'name'>
type RecallBrush=(style:BrushStyle,size:number,opacity:number,color:string)=>void

function prismDialog(title:string,content:string){
  const dialog=document.createElement('dialog')
  dialog.className='prismPanel'
  dialog.setAttribute('aria-label',title)
  dialog.innerHTML='<h2>'+title+'</h2>'+content
  document.body.append(dialog)
  dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick=()=>dialog.close()
  return dialog
}

export function setupPrism(current:()=>State,commit:(s:State)=>void,recall:RecallBrush,
  settings:()=>BrushSettings=()=>({size:12,opacity:100,style:'round',color:'#222222'})){
  const effects=prismDialog('Layer effects',`
    <canvas width="480" height="270" aria-label="Effect preview"></canvas>
    <div><label>Preset <select id="effectChoice">
      <option value="wobble">Line wobble</option><option value="warm">Warm film</option>
      <option value="mono">Grayscale</option><option value="prism">Prism · RGB shift</option></select></label>
      <label>Strength <input id="effectAmount" type="range" min="1" max="100" value="55"></label></div>
    <label><input id="effectAll" type="checkbox"> Apply to this layer in every drawing</label>
    <output></output>
    <div><button data-close>Cancel</button><button id="applyEffect">Apply effect</button></div>`)
  const maker=prismDialog('Brush maker',`
    <div><label>Preset <select id="madeBrush"></select></label>
      <button id="removeMade">Remove</button></div>
    <div><label>Name <input type="text" id="brushName" maxlength="40" placeholder="My brush"></label>
      <button id="saveMade">Save preset</button></div>
    <canvas width="480" height="80" id="madeSample" aria-label="Brush sample"></canvas>
    <div><label>Tip <select id="madeStyle">
      <option value="round">Round</option><option value="ink">Ink</option><option value="marker">Marker</option>
    </select></label><label>Color <input id="madeColor" type="color"></label>
      <label>Size <input id="madeSize" type="number" min="1" max="120"></label>
      <label>Opacity % <input id="madeOpacity" type="number" min="1" max="100"></label></div>
    <canvas width="480" height="270" id="swapPreview" aria-label="Live stroke preview"></canvas>
    <div><label>Preview on <select id="targetStroke"></select></label>
      <button id="swapBrush">Replace stroke</button></div>
    <output></output>
    <div><button data-close>Close</button><button id="recallMade">Use brush</button></div>`)
  const byId=(id:string)=>document.getElementById(id)!
  const field=(id:string)=>byId(id) as HTMLInputElement
  const select=(id:string)=>byId(id) as HTMLSelectElement
  const button=(id:string)=>byId(id) as HTMLButtonElement

  // Always preview a disposable copy of the current drawing. Long projects
  // are only processed when the artist explicitly applies an effect.
  function showDrawing(surface:HTMLCanvasElement,state:State){
    const ctx=surface.getContext('2d')!
    ctx.clearRect(0,0,surface.width,surface.height)
    ctx.drawImage(raster(state.project,state.frame),0,0,surface.width,surface.height)
  }
  function effectPreview(){
    const state=current(),preset=select('effectChoice').value as PrismPreset
    const copy=prismEdit(state,preset,field('effectAmount').valueAsNumber,false)
    showDrawing(effects.querySelector('canvas')!,copy)
    const allowed=prismAllowed(state)
    effects.querySelector('output')!.textContent=!allowed?'Show and unlock this layer, including transparency.':
      preset==='wobble'?'Moves editable ink only. Each drawing gets a different variation.':'Changes colors on the active layer. Erasers stay unchanged.'
    button('applyEffect').disabled=!allowed
  }
  byId('effects').onclick=()=>{
    field('effectAll').checked=false
    effectPreview()
    effects.showModal()
  }
  effects.oninput=effectPreview
  button('applyEffect').onclick=()=>{
    const state=current()
    const result=prismEdit(state,select('effectChoice').value as PrismPreset,field('effectAmount').valueAsNumber,field('effectAll').checked)
    if(result===state){effects.querySelector('output')!.textContent='No matching marks on this layer.';return}
    commit(result)
    effects.close()
  }

  const bank=select('madeBrush'),target=select('targetStroke')
  const name=field('brushName'),size=field('madeSize'),opacity=field('madeOpacity')
  const style=select('madeStyle'),color=field('madeColor')
  const message=maker.querySelector('output')!
  const preview=byId('swapPreview') as HTMLCanvasElement
  const sample=(byId('madeSample') as HTMLCanvasElement).getContext('2d')!
  function choices(selected=-1){
    bank.replaceChildren(new Option('New brush','-1'))
    current().project.brushes?.forEach((brush,i)=>bank.add(new Option(brush.name,String(i))))
    bank.value=String(selected)
    button('removeMade').disabled=selected<0
  }
  function read():MadeBrush{
    return {name:name.value.trim()||'Preview',style:style.value as BrushStyle,color:color.value,
      size:size.valueAsNumber,opacity:opacity.valueAsNumber}
  }
  function previewBrush(){
    const state=current(),brush=read()
    const valid=!!size.value&&!!opacity.value&&size.validity.valid&&opacity.validity.valid
    button('saveMade').disabled=button('recallMade').disabled=!valid
    const canSwap=prismAllowed(state)&&!!target.value
    button('swapBrush').disabled=!valid||!canSwap
    preview.hidden=!canSwap
    message.textContent=canSwap?'Replace stroke changes the previewed line only.':'Draw ink on an unlocked layer to replace a stroke.'
    if(!valid){message.textContent='Choose a size from 1 to 120 and opacity from 1 to 100.';return}
    // One opaque mask avoids dark joints on translucent samples.
    const line:Stroke={...brushTip(brush.style,brush.size),points:[],erase:false,color:brush.color,opacity:1}
    sample.clearRect(0,0,480,80)
    sample.canvas.style.opacity=String(brush.opacity/100*(brush.style==='marker'?.4:1))
    for(let x=34;x<=446;x+=2){
      const point={x,y:40+18*Math.sin(x/48),pressure:x/480,time:x,tiltX:0,tiltY:0}
      segment(line.points.at(-1)??point,point,line,sample)
      line.points.push(point)
    }
    if(canSwap)showDrawing(preview,swapBrush(state,+target.value,brush))
  }
  function loadBrush(){
    const saved=current().project.brushes?.[+bank.value]
    const brush=saved??settings()
    button('removeMade').disabled=!saved
    name.value=saved?.name??''
    size.valueAsNumber=brush.size
    opacity.valueAsNumber=brush.opacity
    color.value=brush.color
    style.value=brush.style
    previewBrush()
  }
  byId('brushMaker').onclick=()=>{
    choices()
    target.replaceChildren()
    brushTargets(current()).forEach((index,i)=>target.add(new Option('Stroke '+(i+1),String(index))))
    target.selectedIndex=target.options.length-1
    if(!target.options.length)target.add(new Option('No ink',''))
    target.disabled=target.options.length<=1
    loadBrush()
    maker.showModal()
  }
  bank.onchange=loadBrush
  for(const control of [style,size,opacity,target,color])control.oninput=previewBrush
  button('saveMade').onclick=()=>{
    const state=current()
    if(!name.value.trim()){message.textContent='Enter a name to save this brush.';name.focus();return}
    const index=+bank.value<0?(state.project.brushes?.length??0):+bank.value
    const result=editBrushPreset(state,index,read())
    if(result===state){message.textContent='Use a unique name. Each project can store 24 brushes.';return}
    commit(result)
    choices(index)
    message.textContent='Preset saved in this project.'
  }
  button('removeMade').onclick=()=>{
    commit(editBrushPreset(current(),+bank.value))
    choices()
    loadBrush()
  }
  button('recallMade').onclick=()=>{
    const b=read()
    maker.close()
    recall(b.style,b.size,b.opacity,b.color)
  }
  button('swapBrush').onclick=()=>{
    const before=current(),after=swapBrush(before,+target.value,read())
    if(before!==after)commit(after)
    maker.close()
  }
}
