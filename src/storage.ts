import {validBrushes} from './brushMaker.ts'
import {validStage,validPose} from './stage.ts'
import {validAudio} from './audio.ts'
import {validKey} from './keyframes.ts'
import {canvasSizes} from './project.ts'
import type {Project,Cel,Patch} from './project.ts'

export function parseProject(json:string):Project {
  const data=JSON.parse(json)
  return data?.formatVersion===3 ? restoreArchive(data,data.assets) : validateProject(data)
}

function validateProject(p:Project,binary=false){
  const checked=new Set<Cel>()
  const validated=new Set<Asset>()
  function check(ok:boolean){if(!ok)throw Error('Invalid project data')}
  function range(x:number,min:number,max:number){return Number.isInteger(x)&&x>=min&&x<=max}
  if(p?.formatVersion!==1&&p?.formatVersion!==2)throw Error('Unsupported project version')
  check(canvasSizes.some(size=>size.width===p.width&&size.height===p.height)&&range(p.fps,1,60))
  const label=(value:unknown)=>value===undefined||typeof value==='string'&&value.length<=64
  if(p.stage!==undefined)check(validStage(p.stage))
  if(p.sounds!==undefined)check(validAudio(p.sounds))
  if(p.audio!==undefined)check(validAudio(p.audio))
  check(Array.isArray(p.layers)&&range(p.layers.length,1,24))
  for(const l of p.layers)check(label(l.folder)&&(l.reference===undefined||typeof l.reference==='boolean')&&(l.locked===undefined||typeof l.locked==='boolean')&&(l.blend===undefined||['normal','multiply','screen','overlay'].includes(l.blend))&&
    (l.clipBelow===undefined||typeof l.clipBelow==='boolean')&&(l.alphaLock===undefined||typeof l.alphaLock==='boolean')&&typeof l.visible==='boolean'&&typeof l.name==='string'&&l.name.length<=64)
  check(Array.isArray(p.frames)&&range(p.frames.length,1,1000))
  if(p.brushes!==undefined)check(validBrushes(p.brushes))
  if(p.stickers!==undefined){
    check(Array.isArray(p.stickers)&&p.stickers.length<=12)
    check(p.stickers.every(item=>item?.kind==='patch'&&!!(item.rgba||item.runs)&&!item.atop&&!item.behind))
    check(p.stickers.reduce((sum,item)=>sum+item.w*item.h,0)<=4194304)
  }
  for(const f of p.frames){
    if(f.note!==undefined)check(typeof f.note==='string'&&f.note.length<=180)
    if(f.stageKey!==undefined)check(!!p.stage&&validPose(f.stageKey))
    check(label(f.scene)&&label(f.tag)&&(f.key===undefined||validKey(f.key)))
    check(range(f.hold,1,120)&&Array.isArray(f.cels)&&f.cels.length===p.layers.length)
    // Stored stickers share the exact patch format and validation with pasted art.
    const cels=p.stickers&&f===p.frames[0]?[...f.cels,p.stickers]:f.cels
    for(const cel of cels){
      check(Array.isArray(cel))
      if(checked.has(cel))continue
      checked.add(cel)
      for(const s of cel){
        if(validated.has(s))continue
        validated.add(s)
        if(s.atop!==undefined)check(typeof s.atop==='boolean'&&('kind' in s?!!(s.runs||s.rgba):!s.erase))
        if(!('kind' in s)&&s.behind!==undefined)check(typeof s.behind==='boolean'&&!s.erase)
        if('kind' in s){
          check(p.formatVersion===2&&s.kind==='patch'&&range(s.w,1,p.width)&&range(s.h,1,p.height))
          check(range(s.x,0,p.width-s.w)&&range(s.y,0,p.height-s.h))
          if(s.behind!==undefined)check(typeof s.behind==='boolean'&&!!(s.rgba||s.runs))
          if(s.rgba!==undefined){
            check(binary&&s.rgba instanceof Uint8ClampedArray&&s.rgba.length===s.w*s.h*4&&s.runs===undefined)
          }
          if(s.runs!==undefined){
            check(Array.isArray(s.runs)&&s.runs.length%2===0)
            let count=0
            for(let i=0;i<s.runs.length;i+=2){
              check(range(s.runs[i],1,s.w*s.h)&&range(s.runs[i+1],0,0xffffffff))
              count+=s.runs[i]
            }
            check(count===s.w*s.h)
          }
          continue
        }
        check(typeof s.color==='string'&&/^#[0-9a-f]{6}$/i.test(s.color)&&typeof s.erase==='boolean')
        check(Number.isFinite(s.size)&&s.size>0&&s.size<=3840&&Number.isFinite(s.opacity)&&s.opacity>0&&s.opacity<=1)
        if(s.nib!==undefined)check(Number.isFinite(s.nib?.angle)&&Number.isFinite(s.nib.aspect)&&s.nib.aspect>=.05&&s.nib.aspect<=1)
        // Legacy strokes omit clip and replay across the entire canvas.
        if(s.clip!==undefined){
          check(Array.isArray(s.clip)&&range(s.clip.length,1,p.width*p.height))
          for(const r of s.clip)check(range(r.w,1,p.width)&&range(r.h,1,p.height)&&
            range(r.x,0,p.width-r.w)&&range(r.y,0,p.height-r.h))
        }
        check(Array.isArray(s.points)&&s.points.length>0)
        for(const a of s.points)check([a.x,a.y,a.pressure,a.time,a.tiltX,a.tiltY].every(Number.isFinite)&&a.pressure>=0&&a.pressure<=1)
      }
    }
  }
  // Legacy roughs become ordinary layers. Keep names, visibility and every mark.
  if(p.layers.some(layer=>'sketch' in layer)){
    const layers=p.layers.map(layer=>{
      const {sketch,...ordinary}=layer as typeof layer & {sketch?:boolean}
      return ordinary
    })
    return {...p,layers}
  }
  return p
}

// File and recovery use the same index. IDs are local to a snapshot.
export type Asset=Cel[number]
export type Archive={
  formatVersion:3,width:number,height:number,fps:number,layers:Project['layers'],
  sounds?:Project['sounds'],brushes?:Project['brushes'],stickers?:number[],stage?:Project['stage'],audio?:Project['audio'],
  frames:(Omit<Project['frames'][number],'cels'>&{cels:number[]})[],drawings:number[][]
}
export function archiveProject(p:Project){
  const drawings:number[][]=[],assets:Asset[]=[]
  const ids=new Map<Cel,number>(),operations=new Map<Asset,number>()
  function assetId(op:Asset){
    if(!operations.has(op))operations.set(op,assets.push(op)-1)
    return operations.get(op)!
  }
  function identify(cel:Cel){
    if(!ids.has(cel)){
      ids.set(cel,drawings.length)
      drawings.push(cel.map(assetId))
    }
    return ids.get(cel)!
  }
  const index:Archive={formatVersion:3,width:p.width,height:p.height,fps:p.fps,layers:p.layers,
    ...(p.sounds?{sounds:p.sounds}:{}),
    ...(p.brushes?{brushes:p.brushes}:{}),
    ...(p.stickers?{stickers:p.stickers.map(assetId)}:{}),
    ...(p.stage?{stage:p.stage}:{}),
    ...(p.audio?{audio:p.audio}:{}),
    frames:p.frames.map(({cels,...timing})=>({...timing,cels:cels.map(identify)})),drawings}
  return {index,assets}
}

export function restoreArchive(index:Archive,assets:Asset[]):Project{
  if(index.formatVersion!==3||!Array.isArray(assets)||!Array.isArray(index.drawings)||
    !Array.isArray(index.frames)||index.frames.length>1000)throw Error('Invalid archive')
  function entry<T>(items:T[],id:number){
    if(!Number.isInteger(id)||id<0||id>=items.length)throw Error('Broken drawing reference')
    return items[id]
  }
  const drawings=index.drawings.map(ids=>ids.map(id=>entry(assets,id)))
  const frames=index.frames.map(({cels,...timing})=>({...timing,cels:cels.map(id=>entry(drawings,id))}))
  return validateProject({formatVersion:assets.some(op=>'kind' in op)?2:1,
    ...(index.sounds!==undefined?{sounds:index.sounds}:{}),
    ...(index.brushes!==undefined?{brushes:index.brushes}:{}),
    ...(index.stickers!==undefined?{stickers:index.stickers.map(id=>entry(assets,id) as Patch)}:{}),
    ...(index.stage!==undefined?{stage:index.stage}:{}),
    ...(index.audio!==undefined?{audio:index.audio}:{}),
    width:index.width,height:index.height,fps:index.fps,layers:index.layers,frames
  },true)
}

// Ordinary projects stay readable JSON. Dense RGBA payloads follow a length-prefixed
// UTF-8 manifest so neither JSON nor base64 expands millions of pixel values.
export function projectBlob(project:Project){
  return encodeArchive(archiveProject(project))
}
export function encodeArchive({index,assets}:ReturnType<typeof archiveProject>){
  const chunks:Blob[]=[]
  const ids=new Map<Uint8ClampedArray,number>()
  // Only patches carry raw bytes. A JSON replacer visits every pen sample.
  const manifestAssets=assets.map(op=>{
    if(!('kind' in op)||!op.rgba)return op
    const value=op.rgba
    if(!ids.has(value))ids.set(value,chunks.push(new Blob([new Uint8Array(value)]))-1)
    return {...op,rgba:ids.get(value)}
  })
  const json=JSON.stringify({...index,assets:manifestAssets})
  if(!chunks.length)return new Blob([json],{type:'application/json'})
  const manifest=new Blob([json])
  return new Blob(['ANM3',String(manifest.size).padStart(12,'0'),manifest,...chunks],
    {type:'application/octet-stream'})
}
export async function readProject(file:Blob):Promise<Project>{
  const header=await file.slice(0,16).text()
  if(!header.startsWith('ANM3'))return parseProject(await file.text())
  if(!/^ANM3\d{12}$/.test(header))throw Error('Invalid archive header')
  let offset=16+Number(header.slice(4))
  if(offset>file.size)throw Error('Incomplete manifest')
  const index=JSON.parse(await file.slice(16,offset).text())
  const chunks:Uint8ClampedArray[]=[]
  for(const op of index.assets){
    if(op.rgba===undefined)continue
    const id=op.rgba,size=op.w*op.h*4
    if(!Number.isInteger(id)||id<0||id>chunks.length||!Number.isInteger(size)||
       size<4||size>1920*1080*4)throw Error('Invalid pixel chunk')
    if(id===chunks.length){
      if(offset+size>file.size)throw Error('Missing pixels')
      chunks.push(new Uint8ClampedArray(await file.slice(offset,offset+size).arrayBuffer()))
      offset+=size
    }
    op.rgba=chunks[id]
  }
  if(offset!==file.size)throw Error('Unexpected trailing data')
  return restoreArchive(index,index.assets)
}
