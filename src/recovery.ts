import {archiveProject,restoreArchive,type Archive,type Asset} from './storage.ts'
import type {State} from './project.ts'

type Snapshot={index:Archive,keys:number[],time:number,frame:number,layer:number,name:string,dirty:boolean}
type Draft={id:string,latest:Snapshot,previous?:Snapshot}

function openDrafts(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('animancy-foundation',1)
    request.onupgradeneeded=()=>{
      request.result.createObjectStore('drafts',{keyPath:'id'})
      request.result.createObjectStore('assets')
    }
    request.onerror=request.onblocked=()=>reject(Error('Recovery storage unavailable'))
    request.onsuccess=()=>resolve(request.result)
  })
}
function requestValue<T>(request:IDBRequest<T>){
  return new Promise<T>((resolve,reject)=>{
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}
function completeWrite(tx:IDBTransaction){
  return new Promise<void>((resolve,reject)=>{
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error)
  })
}
function newSession(){
  return {id:crypto.getRandomValues(new Uint32Array(4)).join('-'),ids:new WeakMap<Asset,number>(),serial:0}
}

export function setupRecovery(restore:(state:State,name:string)=>void,canPrompt:()=>boolean){
  let session=newSession()
  let timer=0,firstEdit=0
  let pending:{state:State,name:string,dirty:boolean,session:ReturnType<typeof newSession>}|undefined
  let db:IDBDatabase|undefined
  const menu=document.getElementById('recover') as HTMLButtonElement
  const panel=document.getElementById('recovery') as HTMLDialogElement
  const list=document.getElementById('draftList')!
  const warning=document.getElementById('storageWarning')!
  function failed(){
    warning.hidden=false
    warning.textContent='Recovery unavailable. Download an editable project now.'
  }

  // Read the last committed revision inside the write transaction. Concurrent
  // flushes are serialized by IndexedDB, even when a tab is being hidden.
  function flush(){
    if(!pending||!db)return
    clearTimeout(timer)
    firstEdit=0
    const job=pending
    pending=undefined
    try{
      const {index,assets}=archiveProject(job.state.project)
      const owner=job.session
      const keys=assets.map(asset=>{
        if(!owner.ids.has(asset))owner.ids.set(asset,++owner.serial)
        return owner.ids.get(asset)!
      })
      const latest:Snapshot={index,keys,time:Date.now(),name:job.name,dirty:job.dirty,
        frame:job.state.frame,layer:job.state.layer}
      const tx=db.transaction(['drafts','assets'],'readwrite')
      const drafts=tx.objectStore('drafts'),pool=tx.objectStore('assets')
      const last=drafts.get(owner.id)
      last.onsuccess=()=>{
        try{
          const old:Draft|undefined=last.result
          const prior=new Set(old?.latest.keys)
          const keep=new Set([...prior,...keys])
          keys.forEach((id,i)=>{
            if(!prior.has(id))pool.put(assets[i],[owner.id,id])
          })
          for(const id of old?.previous?.keys??[])if(!keep.has(id))pool.delete([owner.id,id])
          drafts.put({id:owner.id,latest,previous:old?.latest})
        }catch{tx.abort()}
      }
      completeWrite(tx).then(()=>{warning.hidden=true},failed)
    }catch{failed()}
  }
  function schedule(state:State,name:string,dirty:boolean){
    pending={state,name,dirty,session}
    const now=Date.now()
    firstEdit ||= now
    clearTimeout(timer)
    timer=window.setTimeout(flush,Math.max(0,Math.min(750,firstEdit+5000-now)))
  }
  async function load(id:string,record:Snapshot){
    try{
      const pool=db!.transaction('assets').objectStore('assets')
      const assets=await Promise.all(record.keys.map(k=>requestValue<Asset>(pool.get([id,k]))))
      const project=restoreArchive(record.index,assets)
      if(!project.frames[record.frame]||!project.layers[record.layer])throw Error()
      restore({project,frame:record.frame,layer:record.layer},record.name)
    }catch{
      window.alert('This recovery copy could not be opened. Try the previous revision or a downloaded file.')
    }
  }
  async function show(startup=false){
    if(!db)return
    try{
      const records:Draft[]=await requestValue(db.transaction('drafts').objectStore('drafts').getAll())
      records.sort((a,b)=>b.latest.time-a.latest.time)
      if(startup&&(!records[0]?.latest.dirty||!canPrompt()))return
      list.replaceChildren()
      if(!records.length)list.textContent='No recovery copies on this device.'
      for(const {id,latest,previous} of records){
        for(const record of [latest,previous]){
          if(!record)continue
          const open=document.createElement('button')
          const revision=record===latest?'Latest':'Previous'
          open.textContent=revision+' · '+record.name+' · '+new Date(record.time).toLocaleString()+
            ' · '+record.index.frames.length+' drawings'
          open.onclick=()=>void load(id,record)
          list.append(open)
        }
        const remove=document.createElement('button')
        remove.textContent='Remove these recovery copies'
        remove.disabled=id===session.id
        remove.onclick=async()=>{
          if(!confirm('Permanently remove both local revisions of '+latest.name+'?'))return
          try{
            const tx=db!.transaction(['drafts','assets'],'readwrite')
            tx.objectStore('drafts').delete(id)
            tx.objectStore('assets').delete(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]))
            await completeWrite(tx)
            await show()
          }catch{failed()}
        }
        list.append(remove)
      }
      if(!panel.open)panel.showModal()
    }catch{failed()}
  }
  menu.disabled=true
  menu.onclick=()=>{flush();void show()}
  openDrafts().then(connection=>{
    db=connection
    connection.onversionchange=()=>{connection.close();db=undefined;menu.disabled=true;failed()}
    menu.disabled=false
    if(pending)flush()
    else void show(true)
  },failed)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
  window.addEventListener('pagehide',flush)
  return {schedule,flush,newProject(){flush();session=newSession();pending=undefined;firstEdit=0}}
}
