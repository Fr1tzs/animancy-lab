import type {Project} from './project.ts'

// PNG is already compressed. ZIP method 0 stores those exact bytes, keeping
// transparency intact without a second encoder or a second compression pass.
const outputLimit=256*1024*1024
const pngCrcTable=Uint32Array.from({length:256},(_,i)=>{
  for(let bit=0;bit<8;bit++)i=(i&1)?0xedb88320^(i>>>1):i>>>1
  return i
})
function pngChecksum(bytes:Uint8Array){
  let sum=0xffffffff
  for(const byte of bytes)sum=pngCrcTable[(sum^byte)&255]^(sum>>>8)
  return (sum^0xffffffff)>>>0
}
function outputSize(bytes:number){
  if(bytes>outputLimit)throw Error('This export exceeds 256 MiB. Try a shorter animation.')
}

export function sequenceWriter(){
  const files:BlobPart[]=[],directory:BlobPart[]=[]
  let offset=0,index=0,centralSize=0
  const le16=(n:number)=>[n&255,(n>>>8)&255]
  const le32=(n:number)=>[...le16(n),...le16(n>>>16)]
  return {
    async add(png:Blob,hold:number){
      if(!Number.isInteger(hold)||hold<1||index+hold>10000)throw Error('A sequence can contain up to 10,000 PNGs.')
      outputSize(offset+png.size*hold)
      const crc=pngChecksum(new Uint8Array(await png.arrayBuffer()))
      // Reuse the Blob for each held tick. Image-sequence readers infer
      // timing from consecutive filenames and the project's frame rate.
      for(let i=0;i<hold;i++){
        const name=new TextEncoder().encode('Frame-'+String(++index).padStart(5,'0')+'.png')
        const info=[...le16(20),...le16(0),...le16(0),...le16(0),...le16(33),
          ...le32(crc),...le32(png.size),...le32(png.size),...le16(name.length),...le16(0)]
        const header=new Uint8Array([...le32(0x04034b50),...info,...name])
        const entry=new Uint8Array([...le32(0x02014b50),...le16(20),...info,
          ...le16(0),...le16(0),...le16(0),...le32(0),...le32(offset),...name])
        offset+=header.length+png.size
        centralSize+=entry.length
        outputSize(offset+centralSize+22)
        files.push(header,png)
        directory.push(entry)
      }
    },
    finish(){
      const end=new Uint8Array([...le32(0x06054b50),...le16(0),...le16(0),
        ...le16(index),...le16(index),...le32(centralSize),...le32(offset),...le16(0)])
      return new Blob([...files,...directory,end],{type:'application/zip'})
    }
  }
}

// One independently decodable 32-bit PNG per drawing in a QuickTime track.
// Hold counts are sample durations in the project's time base, so no frames
// are duplicated or rounded to milliseconds. PNG alpha is unpremultiplied.
export function transparentWriter(width:number,height:number,fps:number){
  const pngs:Blob[]=[],holds:number[]=[]
  let bytes=0
  const text=(s:string)=>Array.from(new TextEncoder().encode(s))
  const pad=(count:number)=>Array<number>(count).fill(0)
  const u16=(n:number)=>[n>>>8&255,n&255]
  const u32=(n:number)=>[...u16(n>>>16),...u16(n)]
  const atom=(type:string,...fields:number[][])=>{
    const body=fields.flat()
    return [...u32(8+body.length),...text(type),...body]
  }
  const full=(type:string,...fields:number[][])=>atom(type,u32(0),...fields)
  return {
    add(png:Blob,hold:number){
      if(!Number.isInteger(hold)||hold<1||hold>120||holds.length>=1000)throw Error('Invalid drawing timing.')
      outputSize(bytes+png.size)
      pngs.push(png)
      holds.push(hold)
      bytes+=png.size
    },
    finish(){
      const count=u32(pngs.length),duration=u32(holds.reduce((n,ticks)=>n+ticks,0))
      const matrix=[65536,0,0,0,65536,0,0,0,1073741824].flatMap(u32)
      const ftyp=atom('ftyp',text('qt  '),u32(0),text('qt  '))
      const mvhd=full('mvhd',pad(8),u32(fps),duration,u32(65536),u16(256),pad(10),matrix,pad(24),u32(2))
      const tkhd=atom('tkhd',u32(7),pad(8),u32(1),u32(0),duration,pad(16),matrix,u32(width*65536),u32(height*65536))
      const mdhd=full('mdhd',pad(8),u32(fps),duration,pad(4))
      const handler=full('hdlr',text('mhlrvide'),pad(12),[5],text('Video'))
      const dataHandler=full('hdlr',text('dhlralis'),pad(12),[4],text('Data'))
      const vmhd=atom('vmhd',u32(1),u16(256),pad(6))
      const dinf=atom('dinf',full('dref',u32(1),atom('alis',u32(1))))
      const description=atom('png ',pad(6),u16(1),pad(16),u16(width),u16(height),
        u32(72<<16),u32(72<<16),pad(4),u16(1),[3],text('PNG'),pad(28),u16(32),u16(65535))
      const sampleTable=atom('stbl',
        full('stsd',u32(1),description),
        full('stts',count,holds.flatMap(hold=>[...u32(1),...u32(hold)])),
        full('stsc',u32(1),u32(1),count,u32(1)),
        full('stsz',u32(0),count,pngs.flatMap(png=>u32(png.size))),
        full('stco',u32(1),u32(ftyp.length+8)))
      const media=atom('mdia',mdhd,handler,atom('minf',vmhd,dataHandler,dinf,sampleTable))
      const moov=atom('moov',mvhd,atom('trak',tkhd,media))
      outputSize(ftyp.length+8+bytes+moov.length)
      return new Blob([new Uint8Array([...ftyp,...u32(bytes+8),...text('mdat')]),...pngs,
        new Uint8Array(moov)],{type:'video/quicktime'})
    }
  }
}

export async function exportTransparent(project:Project,format:'zip'|'mov',
  png:(project:Project,index:number)=>Promise<Blob>,progress:(n:number)=>void,signal:AbortSignal){
  // Fail before any rasterization on long exposures that cannot fit the
  // archive. The per-write guard also protects other sequenceWriter users.
  if(format==='zip'&&project.frames.reduce((ticks,f)=>ticks+f.hold,0)>10000)
    throw Error('A sequence can contain up to 10,000 PNGs.')
  const writer=format==='zip'?sequenceWriter():transparentWriter(project.width,project.height,project.fps)
  for(const [index,frame] of project.frames.entries()){
    signal.throwIfAborted()
    progress(index+1)
    // Capture one borrowed canvas at a time. The async browser encoder gives
    // the Cancel button a chance to abort between expensive drawing renders.
    const bytes=await png(project,index)
    signal.throwIfAborted()
    await writer.add(bytes,frame.hold)
  }
  signal.throwIfAborted()
  return writer.finish()
}
