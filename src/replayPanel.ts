import {replayDrawing,appendReplay} from './replay.ts'
import type {State,Project} from './project.ts'
import {shotRaster} from './shot.ts'
import {platform} from './browser.ts'

export function setupReplay(current:()=>State,commit:(s:State)=>void){
  const panel=document.createElement('dialog')
  panel.id='replayPanel'
  panel.className='studioExtra'
  panel.innerHTML=`<h2>Process replay</h2>
    <p>Watch this drawing build up, layer by layer, from the bottom. Long drawings group marks into steps.</p>
    <canvas id="replayPaper" width="512" height="288"></canvas>
    <input type="range" id="replayPosition" min="0" aria-label="Replay step">
    <footer><button id="runReplay">Play</button>
      <label>Steps per second <select id="replayRate"><option>2</option><option selected>6</option><option>12</option></select></label>
      <label id="showRoughReplay"><input type="checkbox" id="roughReplay"> Include Blue pencil</label></footer>
    <output role="status"></output><footer>
      <button id="saveReplay">Save GIF</button><button id="addReplay">Add as new scene</button>
      <button id="closeReplay">Done</button></footer>`
  document.body.append(panel)
  const output=panel.querySelector('output')!
  const canvas=panel.querySelector('canvas')!
  const context=canvas.getContext('2d')!
  const button=(id:string)=>document.getElementById(id) as HTMLButtonElement
  const rate=panel.querySelector('select')!
  const rough=panel.querySelector<HTMLInputElement>('#roughReplay')!
  const position=panel.querySelector<HTMLInputElement>('#replayPosition')!
  const play=button('runReplay'),save=button('saveReplay'),add=button('addReplay')
  let sequence:Project|undefined,timeout=0,job:AbortController|undefined
  function pause(){
    clearTimeout(timeout)
    timeout=0
    play.textContent='Play'
  }
  function render(index:number){
    if(!sequence)return
    position.value=String(index)
    context.clearRect(0,0,canvas.width,canvas.height)
    context.drawImage(shotRaster(sequence,index),0,0,canvas.width,canvas.height)
    output.textContent='Step '+index+' of '+(sequence.frames.length-1)
  }
  function controls(){
    for(const item of [play,save,position,add])item.disabled=!!job||!sequence
    rough.disabled=rate.disabled=!!job
    button('closeReplay').textContent=job?'Cancel':'Done'
  }
  function reset(){
    pause()
    sequence=undefined
    context.clearRect(0,0,canvas.width,canvas.height)
    try{
      sequence=replayDrawing(current(),rough.checked,+rate.value)
      position.max=String(sequence.frames.length-1)
      render(+position.max)
    }catch(e){output.textContent=(e as Error).message}
    controls()
  }
  play.onclick=()=>{
    if(timeout)return pause()
    if(!sequence)return
    play.textContent='Pause'
    const start=+position.value===+position.max?0:+position.value
    function step(i:number){
      if(!sequence)return
      render(i)
      if(i===+position.max)return pause()
      timeout=window.setTimeout(()=>step(i+1),1000/sequence.fps)
    }
    step(start)
  }
  position.oninput=()=>{pause();render(+position.value)}
  rate.onchange=rough.onchange=reset
  add.onclick=()=>{
    if(!sequence)return
    try{commit(appendReplay(current(),sequence));panel.close()}
    catch(e){pause();output.textContent=(e as Error).message}
  }
  save.onclick=async()=>{
    if(!sequence||job)return
    pause()
    const task=job=new AbortController()
    controls()
    try{
      const gif=await platform.animation(sequence,'gif',n=>{output.textContent='Rendering drawing '+n},task.signal)
      if(!task.signal.aborted&&await platform.save(gif,'Process.gif'))output.textContent='GIF sent to downloads.'
    }catch(e){if(!task.signal.aborted)output.textContent=(e as Error).message}
    finally{if(job===task){job=undefined;controls()}}
  }
  panel.onkeydown=e=>e.stopPropagation()
  panel.onclose=()=>{job?.abort();job=undefined;pause();sequence=undefined}
  button('closeReplay').onclick=()=>panel.close()
  button('replay').onclick=()=>{
    rough.checked=false
    document.getElementById('showRoughReplay')!.hidden=!current().project.layers.some(l=>l.sketch)
    reset()
    panel.showModal()
  }
}
