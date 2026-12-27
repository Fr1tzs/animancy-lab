import {archiveProject,encodeArchive} from './storage.ts'
import type {Project} from './project.ts'

export async function encodeProject(project:Project):Promise<Blob>{
  const snapshot=archiveProject(project)
  // Avoid worker startup for small sketches. Never transfer buffers owned
  // by a cel, since undo history and the live drawing can share those bytes.
  if(snapshot.assets.length<128&&!snapshot.assets.some(op=>'kind' in op?op.rgba||op.runs?.length:op.points.length>512))
    return encodeArchive(snapshot)
  let worker:Worker|undefined
  try{
    const job=worker=new Worker(new URL('./projectWorker.ts',import.meta.url),{type:'module'})
    return await new Promise<Blob>((resolve,reject)=>{
      let offset=0
      function send(){
        if(offset>=snapshot.assets.length)return job.postMessage(snapshot.index)
        const end=Math.min(offset+512,snapshot.assets.length)
        job.postMessage(snapshot.assets.slice(offset,end))
        offset=end
      }
      job.onerror=event=>{event.preventDefault();reject(Error('Worker unavailable'))}
      job.onmessageerror=()=>reject(Error('Unreadable worker result'))
      job.onmessage=({data})=>{
        if(data instanceof Blob)return resolve(data)
        try{send()}catch(e){reject(e)}
      }
      send()
    })
  }catch{
    // Sandboxed browsers may disallow worker scripts. Preserve editable saves.
    return encodeArchive(snapshot)
  }finally{worker?.terminate()}
}
