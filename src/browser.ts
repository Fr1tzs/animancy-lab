import {encodeProject} from './projectJobs.ts'
import type {Platform} from './platform.ts'
import {openDrafts} from './browserDrafts.ts'
import {exportLoop} from './export.ts'
import {shotRaster} from './shot.ts'

export const platform:Platform={
  openDrafts,encodeProject,
  preferences:{
    get(key){
      try{return localStorage.getItem(key)}catch{return null}
    },
    set(key,value){
      try{localStorage.setItem(key,value)}catch{/* Controls retain session values in private browsing. */}
    }
  },
  pickProject(accept){
    const input=document.getElementById('file') as HTMLInputElement
    input.onchange=()=>{
      const file=input.files?.[0]
      input.value=''
      if(file)accept(file.name,file)
    }
    input.click()
  },
  async save(data,name){
    const link=document.createElement('a')
    link.href=URL.createObjectURL(data)
    link.download=name
    try{link.click()}finally{setTimeout(()=>URL.revokeObjectURL(link.href),60000)}
    // Browsers only confirm dispatch. The user still needs to check the download.
    return true
  },
  png(project,frame){
    return new Promise((resolve,reject)=>{
      shotRaster(project,frame).toBlob(blob=>blob?resolve(blob):reject(Error('PNG encoding failed')))
    })
  },
  animation:exportLoop
}
