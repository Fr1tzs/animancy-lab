// A silent AVC track. Each drawing is one independently decodable sample.
// The time base is the project FPS, so sample durations are exact frame holds.
export function mp4Writer(w:number,h:number,fps:number){
  const chunks:ArrayBuffer[]=[],holds:number[]=[]
  let config:Uint8Array|undefined, failure:Error|undefined, ticks=0
  if(typeof VideoEncoder==='undefined')throw Error('This browser lacks MP4 encoding. Try Chrome or choose GIF.')
  const encoder=new VideoEncoder({
    error(e){failure=e},
    output(chunk,meta){
      const desc=meta?.decoderConfig?.description
      if(desc&&!config){
        config=ArrayBuffer.isView(desc)?new Uint8Array(desc.buffer,desc.byteOffset,desc.byteLength).slice():new Uint8Array(desc).slice()
      }
      if(chunk.type!=='key')failure=Error('This encoder cannot produce independent frames. Try GIF.')
      const bytes=new ArrayBuffer(chunk.byteLength)
      chunk.copyTo(bytes);chunks.push(bytes)
    }
  })
  return {
    async init(){
      const cfg:VideoEncoderConfig={codec:'avc1.42002a',width:w,height:h,bitrate:12_000_000,framerate:fps,
        latencyMode:'realtime',avc:{format:'avc'}}
      if(!(await VideoEncoder.isConfigSupported(cfg)).supported)throw Error('MP4 encoding is unavailable. Try another browser or choose GIF.')
      encoder.configure(cfg)
    },
    async add(canvas:HTMLCanvasElement,hold:number){
      if(failure)throw failure
      const frame=new VideoFrame(canvas,{timestamp:Math.round(ticks*1e6/fps),duration:Math.round(hold*1e6/fps)})
      try{encoder.encode(frame,{keyFrame:true})}finally{frame.close()}
      holds.push(hold);ticks+=hold
      if(encoder.encodeQueueSize>=4)await encoder.flush()
    },
    async finish(){
      if(failure)throw failure
      await encoder.flush()
      if(failure)throw failure
      if(!config||chunks.length!==holds.length)throw Error('Incomplete MP4. Try another browser or choose GIF.')
      return muxAvc(w,h,fps,holds,config,chunks)
    },
    close(){if(encoder.state!=='closed')encoder.close()}
  }
}
function muxAvc(w:number,h:number,fps:number,holds:number[],config:Uint8Array,chunks:ArrayBuffer[]){
  const textBytes=(s:string)=>Array.from(new TextEncoder().encode(s))
  const zeros=(n:number):number[]=>new Array(n).fill(0)
  const u16=(n:number)=>[n>>>8&255,n&255]
  const u32=(n:number)=>[...u16(n>>>16),...u16(n)]
  const box=(name:string,...fields:number[][])=>{
    const data=fields.flat()
    return [...u32(8+data.length),...textBytes(name),...data]
  }
  const full=(name:string,...fields:number[][])=>box(name,u32(0),...fields)
  const size=chunks.reduce((n,a)=>n+a.byteLength,0)
  if(size>0xfffffff0)throw Error('This MP4 is too large. Export a shorter loop.')
  const duration=holds.reduce((a,b)=>a+b,0)
  const matrix=[65536,0,0,0,65536,0,0,0,1073741824].flatMap(u32)
  const ftyp=box('ftyp',textBytes('isom'),u32(512),textBytes('isomiso2avc1mp41'))
  const mvhd=full('mvhd',zeros(8),u32(fps),u32(duration),u32(65536),u16(256),zeros(10),matrix,zeros(24),u32(2))
  const tkhd=box('tkhd',u32(7),zeros(8),u32(1),u32(0),u32(duration),zeros(16),matrix,u32(w*65536),u32(h*65536))
  const mdhd=full('mdhd',zeros(8),u32(fps),u32(duration),u16(0x55c4),u16(0))
  const hdlr=full('hdlr',zeros(4),textBytes('vide'),zeros(12),textBytes('Video'),[0])
  const vmhd=box('vmhd',u32(1),zeros(8))
  const dinf=box('dinf',full('dref',u32(1),box('url ',u32(1))))
  const avc1=box('avc1',zeros(6),u16(1),zeros(16),u16(w),u16(h),u32(72<<16),u32(72<<16),u32(0),
    u16(1),zeros(32),u16(24),u16(65535),box('avcC',Array.from(config)))
  const count=u32(holds.length)
  const stbl=box('stbl',full('stsd',u32(1),avc1),
    full('stts',count,holds.flatMap(n=>[...u32(1),...u32(n)])),
    full('stsc',u32(1),u32(1),count,u32(1)),
    full('stsz',u32(0),count,chunks.flatMap(c=>u32(c.byteLength))),
    full('stco',u32(1),u32(ftyp.length+8)))
  const moov=box('moov',mvhd,box('trak',tkhd,box('mdia',mdhd,hdlr,box('minf',vmhd,dinf,stbl))))
  return new Blob([new Uint8Array([...ftyp,...u32(size+8),...textBytes('mdat')]),...chunks,new Uint8Array(moov)],{type:'video/mp4'})
}
