import {encodeArchive,type Asset,type Archive} from './storage.ts'

// A dedicated worker owns exactly one snapshot. Acknowledge batches so
// the editor never queues the entire structured clone in one event.
const assets:Asset[]=[]
self.onmessage=({data}:MessageEvent<Asset[]|Archive>)=>{
  if(Array.isArray(data)){
    assets.push(...data)
    self.postMessage(null)
  }else self.postMessage(encodeArchive({index:data,assets}))
}
