import type {State} from './project.ts'
import {clipTime,mixAudio,soundRate,type SoundClip} from './audio.ts'
import {soundCues,keepSound,cueSound} from './soundboard.ts'

export function setupSoundboard(current:()=>State,commit:(s:State)=>void){
  const panel=document.createElement('dialog')
  panel.id='soundboardPanel'
  panel.className='studioExtra'
  panel.innerHTML=`<h2>Soundboard</h2>
    <p>Listen here or add a sound at the current drawing. To save your own sounds, import or record a track first.</p>
    <div id="soundChoices"></div><output role="status"></output>
    <footer><button id="manageTracks">Sound and recording</button><button id="closeBoard">Done</button></footer>`
  document.body.append(panel)
  const rows=panel.querySelector('#soundChoices')!
  const info=panel.querySelector('output')!
  let presets:SoundClip[]|undefined
  let player:AudioContext|undefined,preview:AudioBufferSourceNode|undefined
  async function play(clip:SoundClip){
    try{
      const ctx=player??=new AudioContext()
      preview?.stop()
      const samples=mixAudio([{...clip,start:0}],clipTime(clip.pcm))
      const buffer=ctx.createBuffer(1,samples.length,soundRate)
      buffer.getChannelData(0).set(samples)
      preview=ctx.createBufferSource()
      preview.buffer=buffer
      preview.connect(ctx.destination)
      preview.start()
      await ctx.resume()
    }catch{info.textContent='Could not play the sound in this browser.'}
  }
  function show(){
    const s=current(),p=s.project
    rows.replaceChildren()
    info.textContent='Drawing '+(s.frame+1)+' · '+(p.audio?.length??0)+' of 4 tracks in use'
    function row(clip:SoundClip){
      const line=document.createElement('div')
      line.className='soundChoice'
      const title=document.createElement('strong')
      title.textContent=clip.name
      line.append(title)
      rows.append(line)
      function action(label:string,run:()=>void){
        const button=document.createElement('button')
        button.textContent=label
        button.onclick=()=>{
          try{run()}
          catch(error){info.textContent=(error as Error).message}
        }
        line.append(button)
      }
      action('Listen',()=>void play(clip))
      return action
    }
    function pad(clip:SoundClip){
      const add=row(clip)
      add('Add here',()=>{
        commit(cueSound(s,clip))
        show()
        info.textContent=clip.name+' added to drawing '+(s.frame+1)+'. Sound stops at the end of your animation.'
      })
      return add
    }
    const builtIn=presets??=soundCues()
    builtIn.forEach(pad)
    p.sounds?.forEach((clip,i)=>pad(clip)('Remove',()=>{
      commit({...s,project:{...p,sounds:p.sounds!.filter((_,j)=>i!==j)}})
      show()
    }))
    const existing=[...builtIn,...p.sounds??[]]
    const unsaved=p.audio?.filter(clip=>!existing.some(c=>c.pcm===clip.pcm))??[]
    if(unsaved.length){
      const heading=document.createElement('h3')
      heading.textContent='From the timeline'
      rows.append(heading)
      for(const clip of unsaved)row(clip)('Save sound',()=>{commit(keepSound(s,clip));show()})
    }
  }
  document.getElementById('soundboard')!.onclick=()=>{show();panel.showModal()}
  document.getElementById('closeBoard')!.onclick=()=>panel.close()
  document.getElementById('manageTracks')!.onclick=()=>{panel.close();document.getElementById('audio')!.click()}
  panel.onclose=()=>{preview?.stop();rows.replaceChildren()}
  panel.onkeydown=e=>e.stopPropagation()
}
