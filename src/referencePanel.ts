import type {State,Patch} from './project.ts'
import {referenceRect,referencePatch,referenceTimes,keyReference,placeReferences} from './references.ts'

// A source belongs to this tab. Only a placed frame crosses into the
// project, as a normal pixel patch independent of local URLs and codecs.
export function setupReferences(current:()=>State,commit:(s:State)=>void,status:(s:string)=>void){
  const panel=document.createElement('section')
  panel.id='referencePanel'
  panel.hidden=true
  panel.setAttribute('aria-label','Reference board')
  panel.innerHTML=`
    <div><strong>References</strong><button id="referenceDock">Dock left</button><button id="referenceClose">Done</button></div>
    <input type="file" id="referenceFiles" hidden multiple accept="image/png,image/jpeg,image/webp,video/*">
    <div><button id="referenceAdd">Add files</button><select id="referenceList" aria-label="Source" hidden></select>
      <button id="referenceRemove" hidden>Remove</button></div>
    <fieldset id="referenceTools" hidden>
      <canvas id="referencePreview" width="320" height="180" aria-label="Reference preview"></canvas>
      <section id="referenceVideo" hidden>
        <div><button id="referencePlay">Play</button>
          <input aria-label="Source time" type="range" min="0" max="1" step=".001" value="0" id="referenceTime">
          <output id="referenceSeconds"></output></div>
        <div><button id="referenceBack" aria-label="Previous video frame">−1</button>
          <button id="referenceNext" aria-label="Next video frame">+1</button>
          <label>Drawings <input id="referenceCount" type="number" min="1" max="24" value="1"></label></div>
      </section>
      <label>Opacity <input id="referenceOpacity" type="range" min="1" max="100" value="55"><output id="referencePercent"></output></label>
      <label><input id="referenceGreen" type="checkbox"> Green screen</label>
      <label hidden>Threshold <input id="referenceThreshold" type="range" min="0" max="200" value="40"></label>
      <button id="referencePlace">Place for tracing</button>
    </fieldset>
    <small role="status">Add local images or videos. The board lasts until this tab reloads.</small>`
  document.body.append(panel)
  const get=(id:string)=>panel.querySelector<HTMLElement>('#reference'+id)!
  const input=(id:string)=>get(id) as HTMLInputElement
  const file=input('Files'),list=get('List') as HTMLSelectElement
  const tools=get('Tools') as HTMLFieldSetElement
  const message=panel.querySelector('small')!
  const preview=get('Preview') as HTMLCanvasElement
  const surface=preview.getContext('2d',{willReadFrequently:true})!
  const opacity=input('Opacity'),green=input('Green'),threshold=input('Threshold')
  const time=input('Time'),count=input('Count')
  const sources:File[]=[]
  let media:HTMLVideoElement|HTMLImageElement|undefined
  let url='',animate=0,task:AbortController|undefined
  function sourceRect(target:{width:number,height:number}){
    if(media instanceof HTMLVideoElement)return referenceRect(media.videoWidth,media.videoHeight,target)
    return referenceRect(media?.naturalWidth??0,media?.naturalHeight??0,target)
  }
  function draw(ctx:CanvasRenderingContext2D,target:{x:number,y:number,w:number,h:number}){
    const {x,y,w,h}=target
    ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
    ctx.drawImage(media!,x,y,w,h)
    const pixels=ctx.getImageData(x,y,w,h)
    keyReference(pixels.data,+opacity.value,green.checked,+threshold.value)
    return pixels
  }
  function update(){
    cancelAnimationFrame(animate)
    if(!media||panel.hidden||tools.hidden||media instanceof HTMLVideoElement&&media.readyState<2)return
    const rect=sourceRect(preview)
    surface.putImageData(draw(surface,rect),rect.x,rect.y)
    get('Percent').textContent=opacity.value+'%'
    threshold.parentElement!.hidden=!green.checked
    if(media instanceof HTMLVideoElement){
      time.value=String(media.currentTime)
      get('Seconds').textContent=media.currentTime.toFixed(2)+' s'
      get('Play').textContent=media.paused?'Play':'Pause'
      if(!media.paused)animate=requestAnimationFrame(update)
    }
  }
  function release(){
    cancelAnimationFrame(animate)
    if(media instanceof HTMLVideoElement){
      media.pause()
      media.removeAttribute('src')
      media.load()
    }
    media=undefined
    if(url)URL.revokeObjectURL(url)
    url=''
    tools.hidden=true
  }
  function openSource(){
    release()
    const source=sources[list.selectedIndex]
    list.hidden=get('Remove').hidden=!source
    if(!source){
      message.textContent='Add local images or videos. The board lasts until this tab reloads.'
      return
    }
    message.textContent='Loading…'
    const video=source.type.startsWith('video/')
    const asset=video?document.createElement('video'):new Image()
    media=asset
    get('Video').hidden=!video
    function ready(){
      if(media!==asset)return
      if(asset instanceof HTMLVideoElement){
        if(!(asset.duration>0&&Number.isFinite(asset.duration))){
          message.textContent='Choose a video with a known duration.'
          return
        }
        time.max=String(asset.duration)
      }
      tools.hidden=false
      update()
      message.textContent='Place a locked layer under the ink. Hide its eye before export for clean artwork.'
    }
    asset.onerror=()=>{
      if(media===asset)message.textContent='This browser cannot read the file. Try PNG or MP4.'
    }
    if(asset instanceof HTMLVideoElement){
      asset.muted=true
      asset.playsInline=true
      asset.preload='auto'
      asset.onloadeddata=ready
      asset.onseeked=asset.onplay=asset.onpause=()=>{if(media===asset)update()}
    }else asset.onload=ready
    asset.src=url=URL.createObjectURL(source)
  }
  get('Add').onclick=()=>file.click()
  file.onchange=()=>{
    const added=Array.from(file.files??[])
    file.value=''
    if(!added.length)return
    if(sources.length+added.length>12){
      message.textContent='The board holds up to 12 images or videos.'
      return
    }
    const index=sources.length
    for(const source of added){
      list.add(new Option(source.name,String(sources.length)))
      sources.push(source)
    }
    list.selectedIndex=index
    openSource()
  }
  list.onchange=openSource
  get('Remove').onclick=()=>{
    const i=list.selectedIndex
    sources.splice(i,1)
    list.remove(i)
    list.selectedIndex=Math.min(i,sources.length-1)
    openSource()
  }
  opacity.oninput=green.onchange=threshold.oninput=update
  get('Play').onclick=()=>{
    if(!(media instanceof HTMLVideoElement))return
    if(media.paused)void media.play().catch(()=>{message.textContent='Video could not play.'})
    else media.pause()
  }
  function seek(seconds:number){
    if(!(media instanceof HTMLVideoElement))return
    media.pause()
    media.currentTime=Math.max(0,Math.min(media.duration-.001,seconds))
  }
  time.oninput=()=>seek(+time.value)
  get('Back').onclick=()=>seek(+time.value-1/current().project.fps)
  get('Next').onclick=()=>seek(+time.value+1/current().project.fps)

  // Source decoding can finish after cancellation or another edit. Reject
  // the entire batch instead of committing a partial or stale timeline.
  function waitForFrame(video:HTMLVideoElement,seconds:number,signal:AbortSignal){
    if(!video.seeking&&video.readyState>=2&&Math.abs(video.currentTime-seconds)<.0005)return
    return new Promise<void>((resolve,reject)=>{
      const timeout=setTimeout(fail,6000)
      function clear(){
        clearTimeout(timeout)
        video.removeEventListener('seeked',done)
        video.removeEventListener('error',fail)
        signal.removeEventListener('abort',fail)
      }
      function done(){clear();resolve()}
      function fail(){clear();reject(Error('Could not read the video frame.'))}
      video.addEventListener('seeked',done)
      video.addEventListener('error',fail)
      signal.addEventListener('abort',fail)
      video.currentTime=seconds
    })
  }
  get('Place').onclick=async()=>{
    if(!media||task)return
    const source=media
    const state=current()
    const video=source instanceof HTMLVideoElement?source:undefined
    video?.pause()
    const work=task=new AbortController()
    tools.disabled=list.disabled=file.disabled=true
    const add=get('Add') as HTMLButtonElement,remove=get('Remove') as HTMLButtonElement
    add.disabled=remove.disabled=true
    try{
      const rect=sourceRect(state.project)
      const times=video?referenceTimes(state,video.currentTime,video.duration,+count.value):[0]
      if(!times.length)throw Error('Move the video back before its last frame.')
      const maximum=Math.floor(64*1024*1024/(rect.w*rect.h*4))
      if(times.length>maximum)throw Error('Place up to '+maximum+' drawings at once for this resolution.')
      const canvas=document.createElement('canvas')
      canvas.width=rect.w
      canvas.height=rect.h
      const ctx=canvas.getContext('2d',{willReadFrequently:true})!
      const patches:Patch[]=[]
      for(const t of times){
        message.textContent='Reading drawing '+(patches.length+1)+' of '+times.length
        if(video)await waitForFrame(video,t,work.signal)
        work.signal.throwIfAborted()
        const pixels=draw(ctx,{...rect,x:0,y:0})
        patches.push(referencePatch(rect,pixels.data))
      }
      if(state!==current())throw Error('The drawing changed. Try placing again.')
      const result=placeReferences(state,patches,sources[list.selectedIndex].name)
      commit(result)
      close()
      status('Trace on the selected layer. Hide the reference eye for a clean export.')
    }catch(error){
      if(!work.signal.aborted)message.textContent=error instanceof Error?error.message:'Could not place the reference.'
    }finally{
      task=undefined
      tools.disabled=list.disabled=file.disabled=add.disabled=remove.disabled=false
    }
  }
  function close(){
    task?.abort()
    if(media instanceof HTMLVideoElement)media.pause()
    cancelAnimationFrame(animate)
    panel.hidden=true
  }
  get('Close').onclick=close
  get('Dock').onclick=()=>{
    const left=panel.classList.toggle('dockLeft')
    get('Dock').textContent=left?'Dock right':'Dock left'
  }
  panel.onkeydown=e=>{
    if(e.key==='Escape')close()
    e.stopPropagation()
  }
  document.getElementById('references')!.onclick=()=>{
    panel.hidden=false
    if(media&&!tools.hidden)message.textContent='Place a locked layer under the ink. Hide its eye before export for clean artwork.'
    update()
  }
}
