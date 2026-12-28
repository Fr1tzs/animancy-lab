import {exportTransparent} from './outputs.ts'
import {exportArtwork} from './sketch.ts'
import {readPsd} from './psd.ts'
import {fresh,canvasSizes} from './project.ts'
import type {Platform} from './platform.ts'
import type {Project,State} from './project.ts'
import {readProject} from './storage.ts'

interface FileActions {
  current():State
  dirty():boolean
  stop():void
  status(text:string):void
  markSaved(project:Project):void
  replaceProject(state:State,name:string,recovered?:boolean):void
}

// Keep dialog lifetimes here. The editor owns history and the saved checkpoint.
export function setupFileCommands(platform:Platform,actions:FileActions){
  const {current,dirty,stop,status,markSaved,replaceProject}=actions
  const el=(id:string)=>document.getElementById(id)!
  const button=(id:string)=>el(id) as HTMLButtonElement
  const dialog=el('newCanvas') as HTMLDialogElement
  const sizes=el('canvasSize') as HTMLSelectElement
  for(const {width,height} of canvasSizes)sizes.add(new Option(width+' \u00d7 '+height+' px'))
  el('newProject').onclick=()=>{stop();dialog.showModal()}
  el('cancelNew').onclick=()=>dialog.close()
  dialog.querySelector('form')!.onsubmit=e=>{
    e.preventDefault()
    if(dirty()&&!confirm('Replace unsaved work? Cancel to save a copy first.'))return
    dialog.close()
    replaceProject(fresh(canvasSizes[sizes.selectedIndex]),'Untitled')
  }
  const includeSketch=el('includeSketch') as HTMLInputElement
  const saveMenu=el('saveMenu') as HTMLDialogElement
  let exporting:AbortController|undefined
  el('save').onclick=()=>{
    stop()
    const p=current().project
    el('sketchExport').hidden=!p.layers.some(l=>l.sketch)
    includeSketch.checked=false
    const seconds=p.frames.reduce((n,f)=>n+f.hold,0)/p.fps
    el('summary').textContent=p.width+' \u00d7 '+p.height+' · '+p.fps+' FPS · '+seconds.toFixed(2)+' seconds'
    el('exportInfo').textContent='PNG and MOV preserve transparency. MP4 and GIF use white. Save an editable copy to keep layers.'
    saveMenu.showModal()
  }
  el('cancelSave').onclick=()=>{exporting?.abort();saveMenu.close()}
  saveMenu.oncancel=()=>{exporting?.abort()}
  async function saveAnimation(format:'gif'|'mp4'|'zip'|'mov'){
    if(exporting)return
    const task=exporting=new AbortController()
    const p=exportArtwork(current().project,includeSketch.checked),info=el('exportInfo')
    const options=['videoFile','gifFile','savePng','projectFile','includeSketch','sequenceFile','transparentFile'].map(button)
    options.forEach(b=>b.disabled=true)
    try{
      info.textContent='Preparing '+format.toUpperCase()+'…'
      const progress=(n:number)=>{info.textContent='Rendering drawing '+n+' of '+p.frames.length+'.'}
      const blob=format==='mov'||format==='zip'
        ? await exportTransparent(p,format,(project,i)=>platform.png(project,i),progress,task.signal)
        : await platform.animation(p,format,progress,task.signal)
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
  el('sequenceFile').onclick=()=>saveAnimation('zip')
  el('transparentFile').onclick=()=>saveAnimation('mov')
  el('projectFile').onclick=async()=>{
    saveMenu.close()
    try{
      // A native save dialog may finish after the user edits or opens another project.
      const project=current().project
      if(!await platform.save(await platform.encodeProject(project),'Flipbook.animancy')||project!==current().project)return
      markSaved(project)
    }catch{return status('Download failed. Keep this tab open and retry.')}
    status('Download requested · check your files')
  }
  el('savePng').onclick=()=>{saveMenu.close();void savePng(includeSketch.checked)}
  el('png').onclick=()=>savePng(false)
  async function savePng(include:boolean){
    const {project,frame}=current()
    try{
      await platform.save(await platform.png(exportArtwork(project,include),frame),'Drawing-'+(frame+1)+'.png')
    }catch{status('Could not export PNG. Please retry.')}
  }
  const psd=el('psdFile') as HTMLInputElement
  el('importPsd').onclick=()=>{stop();psd.click()}
  psd.onchange=async()=>{
    const file=psd.files?.[0]
    psd.value=''
    if(!file)return
    try{
      const project=await readPsd(file)
      if(dirty()&&!confirm('Replace unsaved work with the imported drawing?'))return
      replaceProject({project,frame:0,layer:0},file.name,true)
      status(project.layers[0].name==='PSD composite'?'Imported a flattened Photoshop image':'Imported Photoshop layers')
    }catch(error){status(error instanceof Error?error.message:'Could not import PSD')}
  }
  el('open').onclick=()=>{
    stop()
    platform.pickProject(openProject)
  }
  async function openProject(name:string,data:Blob){
    try{
      const p=await readProject(data)
      if(dirty()&&!confirm('Replace unsaved work? Cancel to save a copy first.'))return
      replaceProject({project:p,frame:0,layer:0},name)
    }catch{status('Cannot open this file · check format and version')}
  }
}
