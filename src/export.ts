import type {Project} from './project.ts'
import {shotRaster} from './shot.ts'
import {audioDuration,mixAudio} from './audio.ts'
import {gifWriter} from './gif.ts'
import {mp4Writer,encodeSoundtrack} from './mp4.ts'

export async function exportLoop(p:Project,format:'gif'|'mp4',progress:(n:number)=>void,signal:AbortSignal){
  const canvas=document.createElement('canvas')
  canvas.width=p.width;canvas.height=p.height
  const context=canvas.getContext('2d',{alpha:false,willReadFrequently:format==='gif'})!
  const audio=format==='mp4'&&p.audio?.length
    ?await encodeSoundtrack(mixAudio(p.audio,audioDuration(p)),signal):undefined
  const video=format==='mp4'?mp4Writer(p.width,p.height,p.fps,audio):undefined
  const writer=video??gifWriter(p.width,p.height,p.fps)
  try{
    await video?.init()
    for(const [i,frame] of p.frames.entries()){
      progress(i+1)
      await new Promise(resolve=>setTimeout(resolve,0))
      signal.throwIfAborted()
      context.fillStyle='#ffffff';context.fillRect(0,0,p.width,p.height)
      context.drawImage(shotRaster(p,i),0,0)
      await writer.add(canvas,frame.hold)
    }
    return await writer.finish()
  }finally{video?.close()}
}
