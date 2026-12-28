import {soundRate} from './audio.ts'
// An AVC track with an optional AAC soundtrack. Each drawing is one independently decodable sample.
// The time base is the project FPS, so sample durations are exact frame holds.
export function mp4Writer(w:number,h:number,fps:number,audio?:AudioTrack){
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
      return muxAvc(w,h,fps,holds,config,chunks,audio)
    },
    close(){if(encoder.state!=='closed')encoder.close()}
  }
}
export function muxAvc(w:number,h:number,fps:number,holds:number[],config:Uint8Array,chunks:ArrayBuffer[],audio?:AudioTrack){
  const textBytes=(s:string)=>Array.from(new TextEncoder().encode(s))
  const zeros=(n:number):number[]=>new Array(n).fill(0)
  const u16=(n:number)=>[n>>>8&255,n&255]
  const u32=(n:number)=>[...u16(n>>>16),...u16(n)]
  const box=(name:string,...fields:number[][])=>{
    const data=fields.flat()
    return [...u32(8+data.length),...textBytes(name),...data]
  }
  const full=(name:string,...fields:number[][])=>box(name,u32(0),...fields)
  const videoSize=chunks.reduce((n,a)=>n+a.byteLength,0)
  const size=videoSize+(audio?.chunks??[]).reduce((n,a)=>n+a.byteLength,0)
  if(size>0xfffffff0)throw Error('This MP4 is too large. Export a shorter loop.')
  const duration=holds.reduce((a,b)=>a+b,0)
  const matrix=[65536,0,0,0,65536,0,0,0,1073741824].flatMap(u32)
  const ftyp=box('ftyp',textBytes('isom'),u32(512),textBytes('isomiso2avc1mp41'))
  const mvhd=full('mvhd',zeros(8),u32(fps),u32(duration),u32(65536),u16(256),zeros(10),matrix,zeros(24),u32(audio?3:2))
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
  const videoTrack=box('trak',tkhd,box('mdia',mdhd,hdlr,box('minf',vmhd,dinf,stbl)))
  function soundtrack(track:AudioTrack){
    const header=box('tkhd',u32(7),zeros(8),u32(2),u32(0),u32(duration),zeros(12),u16(256),zeros(2),matrix,zeros(8))
    const mediaHeader=full('mdhd',zeros(8),u32(soundRate),u32(track.samples),u16(0x55c4),u16(0))
    const handler=full('hdlr',zeros(4),textBytes('soun'),zeros(12),textBytes('Sound'),[0])
    const descriptor=(tag:number,...items:number[][])=>{
      const bytes=items.flat()
      if(bytes.length>=128)throw Error('Unsupported AAC configuration.')
      return [tag,bytes.length,...bytes]
    }
    const decoder=descriptor(4,[0x40,0x15,0,6,0],u32(96000),u32(96000),descriptor(5,Array.from(track.config)))
    const esds=full('esds',descriptor(3,u16(2),[0],decoder,descriptor(6,[2])))
    const audioSample=box('mp4a',zeros(6),u16(1),zeros(8),u16(1),u16(16),zeros(4),u16(soundRate),u16(0),esds)
    const num=track.chunks.length
    const timing=full('stts',u32(1),u32(num),u32(1024))
    const table=box('stbl',full('stsd',u32(1),audioSample),timing,
      full('stsc',u32(1),u32(1),u32(num),u32(1)),
      full('stsz',u32(0),u32(num),track.chunks.flatMap(c=>u32(c.byteLength))),
      full('stco',u32(1),u32(ftyp.length+8+videoSize)))
    const minf=box('minf',full('smhd',zeros(4)),dinf,table)
    return box('trak',header,box('mdia',mediaHeader,handler,minf))
  }
  const moov=box('moov',mvhd,videoTrack,audio?soundtrack(audio):[])
  return new Blob([new Uint8Array([...ftyp,...u32(size+8),...textBytes('mdat')]),...chunks,
    ...(audio?.chunks??[]),new Uint8Array(moov)],{type:'video/mp4'})
}

type AudioTrack={config:Uint8Array,chunks:ArrayBuffer[],samples:number}

// Older DOM type libraries cover VideoEncoder but omit its audio peer.
// Keep the small WebCodecs adapter local to this exporter.
type AacConfig={codec:string,numberOfChannels:number,sampleRate:number,bitrate:number}
type SoundEncoderApi={
  AudioEncoder:{
    isConfigSupported(cfg:AacConfig):Promise<{supported?:boolean}>
    new(init:{
      error:(error:Error)=>void
      output:(chunk:{byteLength:number,copyTo:(dest:ArrayBuffer)=>void},
        meta?:{decoderConfig?:{description?:ArrayBuffer|ArrayBufferView}})=>void
    }):{
      configure(cfg:AacConfig):void
      encode(data:unknown):void
      encodeQueueSize:number
      flush():Promise<void>
      state:string
      close():void
    }
  }
  AudioData:new(options:{format:'f32',sampleRate:number,numberOfChannels:number,
    numberOfFrames:number,timestamp:number,data:Float32Array})=>{close():void}
}

// WebCodecs provides raw AAC packets. Keep a bounded encoder queue, pad only
// the last codec frame, and record the intended duration separately.
export async function encodeSoundtrack(pcm:Float32Array,signal:AbortSignal):Promise<AudioTrack>{
  const {AudioEncoder,AudioData}=globalThis as unknown as Partial<SoundEncoderApi>
  const unavailable='This browser cannot encode AAC audio. Try another browser or remove sound tracks to export a silent MP4.'
  if(typeof AudioEncoder==='undefined'||typeof AudioData==='undefined')throw Error(unavailable)
  const cfg={codec:'mp4a.40.2',numberOfChannels:1,sampleRate:soundRate,bitrate:96000}
  if(!(await AudioEncoder.isConfigSupported(cfg)).supported)throw Error(unavailable)
  const chunks:ArrayBuffer[]=[]
  // MPEG-4 AudioSpecificConfig fallback for AAC LC, mono at 48 kHz.
  let config:Uint8Array=new Uint8Array([0x11,0x88]),failure:Error|undefined
  const encoder=new AudioEncoder({
    error(error){failure=error},
    output(chunk,meta){
      const desc=meta?.decoderConfig?.description
      if(desc)config=ArrayBuffer.isView(desc)?new Uint8Array(desc.buffer,desc.byteOffset,desc.byteLength).slice():new Uint8Array(desc).slice()
      const bytes=new ArrayBuffer(chunk.byteLength)
      chunk.copyTo(bytes);chunks.push(bytes)
    }
  })
  try{
    encoder.configure(cfg)
    for(let i=0;i<pcm.length;i+=1024){
      signal.throwIfAborted()
      if(failure)throw failure
      const data=new Float32Array(1024)
      data.set(pcm.subarray(i,i+1024))
      const sample=new AudioData({format:'f32',sampleRate:soundRate,numberOfChannels:1,
        numberOfFrames:1024,timestamp:Math.round(i*1e6/soundRate),data})
      try{encoder.encode(sample)}finally{sample.close()}
      if(encoder.encodeQueueSize>=96)await encoder.flush()
    }
    await encoder.flush()
    if(failure)throw failure
    if(!chunks.length||chunks.length*1024<pcm.length)throw Error('Incomplete AAC audio. Try a different browser.')
    return {config,chunks,samples:pcm.length}
  }finally{if(encoder.state!=='closed')encoder.close()}
}
