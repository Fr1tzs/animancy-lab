import type {Project} from './project.ts'
import {raster} from './render.ts'
import {gifWriter} from './gif.ts'
import {mp4Writer} from './mp4.ts'

export async function exportLoop(p:Project,format:'gif'|'mp4',progress:(n:number)=>void,signal:AbortSignal){
  const canvas=document.createElement('canvas')
  canvas.width=p.width;canvas.height=p.height
  const context=canvas.getContext('2d',{alpha:false,willReadFrequently:format==='gif'})!
  const video=format==='mp4'?mp4Writer(p.width,p.height,p.fps):undefined
  const writer=video??gifWriter(p.width,p.height,p.fps)
  try{
    await video?.init()
    for(const [i,frame] of p.frames.entries()){
      progress(i+1)
      await new Promise(resolve=>setTimeout(resolve,0))
      signal.throwIfAborted()
      context.fillStyle='#ffffff';context.fillRect(0,0,p.width,p.height)
      context.drawImage(raster(p,i),0,0)
      await writer.add(canvas,frame.hold)
    }
    return await writer.finish()
  }finally{video?.close()}
}
