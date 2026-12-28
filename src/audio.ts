import type {Project,State} from './project.ts'

// Store a bounded mono PCM stream, never a URL. A project can replay on
// another browser even if that browser lacks the original import codec.
export type SoundClip={name:string,start:number,fadeIn:number,fadeOut:number,level:number,pcm:string}
export const soundRate=48000
const soundSeconds=30,trackLimit=4,mixLimit=120
const pcmSamples=(pcm:string)=>(pcm.length*3/4-(pcm.endsWith('==')?2:pcm.endsWith('=')?1:0))/2
export const clipTime=(pcm:string)=>pcmSamples(pcm)/soundRate
export function validAudio(value:unknown):boolean{
  if(!Array.isArray(value)||value.length>trackLimit)return false
  return value.every((clip:SoundClip)=>{
    if(!clip||typeof clip.name!=='string'||clip.name.length>128||typeof clip.pcm!=='string')return false
    const pcm=clip.pcm
    if(!pcm.length||pcm.length%4||pcm.length>soundRate*soundSeconds*8/3||!/^[A-Za-z0-9+/]+={0,2}$/.test(pcm))return false
    if(!Number.isInteger(pcmSamples(pcm)))return false
    return [clip.start,clip.level,clip.fadeIn,clip.fadeOut].every(v=>Number.isFinite(v)&&v>=0)&&
      clip.start<=mixLimit&&clip.level<=1&&clip.fadeIn<=soundSeconds&&clip.fadeOut<=soundSeconds
  })
}

// Base64 chunks are joined after PCM conversion. Small batches avoid
// exceeding the browser's argument count limit on longer recordings.
export function encodeMono(channels:Float32Array[]){
  const length=channels[0].length
  if(!length||length>soundRate*soundSeconds)throw Error('Choose a clip up to 30 seconds long.')
  const bytes=new Uint8Array(length*2)
  const view=new DataView(bytes.buffer)
  for(let i=0;i<length;i++){
    let value=0
    for(const channel of channels)value+=channel[i]
    view.setInt16(2*i,Math.max(-32768,Math.min(32767,Math.round(value/channels.length*32768))),true)
  }
  let data=''
  for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(data)
}

export function audioChange(state:State,index:number,clip?:SoundClip):State{
  const audio=state.project.audio?.slice()??[]
  if(index<0||index>audio.length)return state
  if(clip)audio[index]=clip
  else audio.splice(index,1)
  if(!validAudio(audio))return state
  return {...state,project:{...state.project,audio}}
}

// Preview and export use this exact sample clock. Fade the part audible in
// the project, even if a clip is longer than the animation.
export function mixAudio(clips:SoundClip[],seconds:number){
  if(!(seconds>0&&seconds<=mixLimit))throw Error('Shorten this animation to two minutes for audio playback or export.')
  const output=new Float32Array(Math.round(seconds*soundRate))
  for(const clip of clips){
    const offset=Math.round(clip.start*soundRate)
    if(clip.level===0||offset>=output.length)continue
    const data=atob(clip.pcm)
    const length=Math.min(output.length-offset,data.length/2)
    const attack=clip.fadeIn*soundRate,release=clip.fadeOut*soundRate
    for(let i=0;i<length;i++){
      // Sign extend the little-endian PCM16 integer before normalizing.
      const value=(data.charCodeAt(2*i)|data.charCodeAt(2*i+1)<<8)<<16>>16
      const envelope=Math.min(attack?i/attack:1,release?(length-1-i)/release:1,1)
      output[offset+i]+=value/32768*clip.level*envelope
    }
  }
  for(let i=0;i<output.length;i++)output[i]=Math.max(-1,Math.min(1,output[i]))
  return output
}
export function audioDuration(project:Project,end=project.frames.length){
  return project.frames.slice(0,end).reduce((ticks,frame)=>ticks+frame.hold,0)/project.fps
}

export function setupAudio(current:()=>State,commit:(s:State)=>void,status:(m:string)=>void){
  const panel=document.createElement('dialog')
  panel.id='audioPanel'
  panel.innerHTML=`<h2>Sound tracks</h2>
    <p>Import up to four clips, each up to 30 seconds and 12 MB. Audio starts at the current drawing and ends with the animation.</p>
    <div id="soundRows"></div><output id="soundInfo" role="status"></output>
    <div><button id="importSound">Import audio</button> <button id="recordSound">Record voice</button>
    <button id="listenSound">Preview</button> <button id="soundDone">Done</button></div>
    <input hidden id="soundFile" type="file" accept="audio/*">`
  document.body.append(panel)
  const rows=panel.querySelector<HTMLElement>('#soundRows')!
  const info=panel.querySelector<HTMLElement>('#soundInfo')!
  const upload=panel.querySelector<HTMLInputElement>('#soundFile')!
  const add=panel.querySelector<HTMLButtonElement>('#importSound')!
  const record=panel.querySelector<HTMLButtonElement>('#recordSound')!
  const listen=panel.querySelector<HTMLButtonElement>('#listenSound')!
  const notify=(message:string)=>{
    if(panel.open)info.textContent=message
    else status(message)
  }
  let context:AudioContext|undefined,playing:AudioBufferSourceNode|undefined
  function stop(){
    playing?.stop()
    playing=undefined
    listen.textContent='Preview'
  }
  function play(offsetMs:number,loop:boolean){
    stop()
    const p=current().project
    if(!p.audio?.length)return
    try{
      const start=performance.now()
      context??=new AudioContext()
      void context.resume().catch(()=>notify('Audio output is unavailable.'))
      const data=mixAudio(p.audio,audioDuration(p))
      const buffer=context.createBuffer(1,data.length,soundRate)
      buffer.getChannelData(0).set(data)
      const source=playing=context.createBufferSource()
      source.buffer=buffer
      source.loop=loop
      source.connect(context.destination)
      source.onended=()=>{
        if(source===playing){playing=undefined;listen.textContent='Preview'}
        source.disconnect()
      }
      const offset=(offsetMs+performance.now()-start)/1000
      source.start(0,loop?offset%buffer.duration:offset)
      listen.textContent='Stop preview'
    }catch(error){notify(error instanceof Error?error.message:'Audio preview failed.')}
  }
  let busy=false,recorder:MediaRecorder|undefined,timer=0,session=0
  function controls(){
    const full=(current().project.audio?.length??0)>=trackLimit
    add.disabled=busy||full
    record.disabled=!recorder&&(busy||full)
    record.textContent=recorder?'Stop recording':'Record voice'
    listen.disabled=busy||!current().project.audio?.length
    rows.inert=busy
  }
  function refresh(){
    stop()
    rows.replaceChildren()
    for(const [index,clip] of (current().project.audio??[]).entries()){
      const row=document.createElement('fieldset')
      const title=document.createElement('legend')
      title.textContent=clip.name+' ('+clipTime(clip.pcm).toFixed(2)+' s)'
      row.append(title)
      for(const [id,label,max] of [['start','Start (s)',mixLimit],['level','Volume (%)',100],['fadeIn','Fade in (s)',30],['fadeOut','Fade out (s)',30]] as const){
        const field=document.createElement('label')
        const input=document.createElement('input')
        const scale=id==='level'?100:1
        input.type='number'
        input.min='0';input.max=String(max);input.step=id==='level'?'1':'0.01'
        input.value=String(+(clip[id]*scale).toFixed(3))
        input.style.width='6em'
        input.onchange=()=>{
          const value=Math.min(max,Math.max(0,input.valueAsNumber||0))
          input.value=String(value)
          const state=current()
          commit(audioChange(state,index,{...state.project.audio![index],[id]:value/scale}))
          stop()
        }
        field.append(label+' ',input)
        row.append(field)
      }
      const remove=document.createElement('button')
      remove.textContent='Remove'
      remove.onclick=()=>{commit(audioChange(current(),index));refresh()}
      row.append(remove)
      rows.append(row)
    }
    controls()
  }

  async function insert(file:Blob,name:string,id:number){
    const state=current()
    try{
      if(file.size>12_000_000)throw Error('Choose an audio file up to 12 MB.')
      notify('Reading audio…')
      const decoder=new OfflineAudioContext(1,1,soundRate)
      const buffer=await decoder.decodeAudioData(await file.arrayBuffer())
      if(id!==session||state.project!==current().project)return
      const pcm=encodeMono(Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)))
      const start=audioDuration(state.project,state.frame)
      if(audioDuration(state.project)>mixLimit)throw Error('Use a timeline up to two minutes long for sound.')
      const clip={pcm,name:name.slice(0,128),start,fadeIn:0,fadeOut:0,level:1}
      commit(audioChange(state,state.project.audio?.length??0,clip))
      notify('Added '+clip.name)
    }catch(error){
      if(id===session)notify(error instanceof Error?error.message:'Cannot decode this audio clip. Try a WAV file.')
    }finally{if(id===session){busy=false;refresh()}}
  }
  add.onclick=()=>{upload.value='';upload.click()}
  upload.onchange=()=>{
    const file=upload.files?.[0]
    if(!file||!panel.open||busy)return
    stop();busy=true;controls()
    void insert(file,file.name,session)
  }
  // Closing during the permission prompt must never start a recording
  // later. Closing mid-take discards it and immediately releases the mic.
  function finishRecording(){
    clearTimeout(timer)
    if(!recorder)return
    if(recorder.state!=='inactive')recorder.stop()
    recorder.stream.getTracks().forEach(track=>track.stop())
    recorder=undefined
    controls()
  }
  record.onclick=async()=>{
    if(recorder){finishRecording();return}
    const id=session
    stop();busy=true;controls()
    let stream:MediaStream|undefined
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true})
      if(id!==session){stream.getTracks().forEach(track=>track.stop());return}
      const take=new MediaRecorder(stream)
      const chunks:Blob[]=[]
      take.ondataavailable=e=>chunks.push(e.data)
      take.onstop=()=>{
        if(id!==session)return
        finishRecording()
        void insert(new Blob(chunks,{type:take.mimeType}),'Voice',id)
      }
      take.start()
      recorder=take
      controls()
      notify('Recording… Press Stop recording to keep this take. Closing discards it.')
      timer=window.setTimeout(finishRecording,29500)
    }catch{
      stream?.getTracks().forEach(track=>track.stop())
      if(id===session){
        busy=false;controls()
        notify('Voice recording unavailable. Check microphone permission or import a file.')
      }
    }
  }
  listen.onclick=()=>playing?stop():play(0,false)
  document.getElementById('audio')!.onclick=()=>{
    stop();info.textContent='';refresh()
    panel.showModal()
  }
  panel.querySelector<HTMLButtonElement>('#soundDone')!.onclick=()=>panel.close()
  panel.onclose=()=>{
    session++;stop();finishRecording();busy=false
  }
  window.addEventListener('pagehide',()=>{session++;finishRecording();stop();busy=false;controls()})
  return {play,stop}
}
