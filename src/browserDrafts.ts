import type {Asset} from './storage.ts'
import type {Draft,DraftStore} from './platform.ts'

function openDatabase(){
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

export async function openDrafts(onDisconnect:()=>void):Promise<DraftStore>{
  const db=await openDatabase()
  db.onversionchange=()=>{db.close();onDisconnect()}
  return {
    list:()=>requestValue(db.transaction('drafts').objectStore('drafts').getAll()),
    assets(id,keys){
      const pool=db.transaction('assets').objectStore('assets')
      return Promise.all(keys.map(k=>requestValue<Asset>(pool.get([id,k]))))
    },
    async remove(id){
      const tx=db.transaction(['drafts','assets'],'readwrite')
      tx.objectStore('drafts').delete(id)
      tx.objectStore('assets').delete(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]))
      await completeWrite(tx)
    },
    // Read the prior revision in the same transaction so overlapping flushes serialize.
    async write(sessionId,latest,assets){
      const {keys}=latest
      const tx=db.transaction(['drafts','assets'],'readwrite')
      const drafts=tx.objectStore('drafts'),pool=tx.objectStore('assets')
      const last=drafts.get(sessionId)
      last.onsuccess=()=>{
        try{
          const old:Draft|undefined=last.result
          const prior=new Set(old?.latest.keys)
          const keep=new Set([...prior,...keys])
          keys.forEach((id,i)=>{
            if(!prior.has(id))pool.put(assets[i],[sessionId,id])
          })
          for(const id of old?.previous?.keys??[])if(!keep.has(id))pool.delete([sessionId,id])
          drafts.put({id:sessionId,latest,previous:old?.latest})
        }catch{tx.abort()}
      }
      await completeWrite(tx)
    }
  }
}
