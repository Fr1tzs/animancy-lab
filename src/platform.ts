import type {Project} from './project.ts'
import type {Archive,Asset} from './storage.ts'

export type Snapshot={index:Archive,keys:number[],time:number,frame:number,layer:number,name:string,dirty:boolean}
export type Draft={id:string,latest:Snapshot,previous?:Snapshot}

export interface DraftStore {
  // Commit the revision and its assets together. Reads must see earlier queued writes.
  write(id:string,latest:Snapshot,assets:Asset[]):Promise<void>
  list():Promise<Draft[]>
  assets(id:string,keys:number[]):Promise<Asset[]>
  remove(id:string):Promise<void>
}

export interface Preferences {
  get(key:string):string|null
  set(key:string,value:string):void
}

// Blob is a portable byte container. No file paths, DOM elements or database handles cross here.
export interface Platform {
  preferences:Preferences
  openDrafts(onDisconnect:()=>void):Promise<DraftStore>
  pickProject(accept:(name:string,data:Blob)=>void):void
  // False means the user cancelled. Reject on failure.
  save(data:Blob,name:string):Promise<boolean>
  encodeProject(project:Project):Promise<Blob>
  png(project:Project,frame:number):Promise<Blob>
  animation(project:Project,format:'gif'|'mp4',progress:(n:number)=>void,signal:AbortSignal):Promise<Blob>
}
