import {audioChange,audioDuration,encodeMono,soundRate,validAudio,type SoundClip} from './audio.ts'
import type {State} from './project.ts'

// Short original Foley cues. Generate once on opening Soundboard, never on the playback path.
export function soundCues(){
  return ['Click','Pop','Whoosh'].map((name,i)=>{
    const samples=new Float32Array([.06,.18,.45][i]*soundRate)
    let seed=72,filtered=0
    for(let j=0;j<samples.length;j++){
      const t=j/samples.length
      seed=(1664525*seed+1013904223)>>>0
      const noise=seed/2147483648-1
      filtered=.94*filtered+.06*noise
      if(i===0)samples[j]=noise*Math.exp(-12*t)
      if(i===1)samples[j]=Math.sin(2*Math.PI*(105*t-41*t*t))*Math.exp(-6*t)
      if(i===2)samples[j]=filtered*Math.sin(Math.PI*t)*2
    }
    return {name,start:0,fadeIn:0,fadeOut:0,level:.65,pcm:encodeMono([samples])}
  })
}

export function cueSound(s:State,clip:SoundClip){
  if(audioDuration(s.project)>120)throw Error('Audio supports animations up to two minutes long.')
  const next=audioChange(s,s.project.audio?.length??0,{...clip,start:audioDuration(s.project,s.frame)})
  if(next===s)throw Error('All four tracks are in use. Remove one in Sound and recording first.')
  return next
}

export function keepSound(s:State,clip:SoundClip):State{
  const library=s.project.sounds??[]
  if(library.some(c=>c.pcm===clip.pcm))throw Error('Already in the soundboard.')
  const sounds=[...library,{...clip,start:0}]
  if(!validAudio(sounds))throw Error('Remove a saved sound first. The board holds four of your clips.')
  return {...s,project:{...s.project,sounds}}
}
