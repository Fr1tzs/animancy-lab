import {archiveProject,restoreArchive,type Asset} from './storage.ts'
import type {State} from './project.ts'
import type {Snapshot,DraftStore,Platform} from './platform.ts'

function newSession(){
  return {id:crypto.getRandomValues(new Uint32Array(4)).join('-'),ids:new WeakMap<Asset,number>(),serial:0}
}

export function setupRecovery(openDrafts:Platform['openDrafts'],restore:(state:State,name:string)=>void,canPrompt:()=>boolean){
  let session=newSession()
  let timer=0,firstEdit=0
  let pending:{state:State,name:string,dirty:boolean,session:ReturnType<typeof newSession>}|undefined
  let store:DraftStore|undefined
  const menu=document.getElementById('recover') as HTMLButtonElement
  const panel=document.getElementById('recovery') as HTMLDialogElement
  const list=document.getElementById('draftList')!
  const warning=document.getElementById('storageWarning')!
  function failed(){
    warning.hidden=false
    warning.textContent='Recovery unavailable. Download an editable project now.'
  }

  function flush(){
    if(!pending||!store)return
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
      store.write(owner.id,latest,assets).then(()=>{warning.hidden=true},failed)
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
      const assets=await store!.assets(id,record.keys)
      const project=restoreArchive(record.index,assets)
      if(!project.frames[record.frame]||!project.layers[record.layer])throw Error()
      restore({project,frame:record.frame,layer:record.layer},record.name)
    }catch{
      window.alert('This recovery copy could not be opened. Try the previous revision or a downloaded file.')
    }
  }
  async function show(startup=false){
    if(!store)return
    try{
      const records=await store.list()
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
            await store!.remove(id)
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
  openDrafts(()=>{store=undefined;menu.disabled=true;failed()}).then(connection=>{
    store=connection
    menu.disabled=false
    if(pending)flush()
    else void show(true)
  },failed)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
  window.addEventListener('pagehide',flush)
  return {schedule,flush,newProject(){flush();session=newSession();pending=undefined;firstEdit=0}}
}
