import {canvasSizes,fresh,type Project,type Cel} from './project.ts'
import {pixelPayload} from './selection.ts'

// PSD v1, 8-bit RGB. All offsets and channel lengths in this format are
// big-endian. Subreaders cannot consume the next record on damaged input.
// https://www.adobe.com/devnet-apps/photoshop/fileformatashtml/
class PsdReader{
  private data:DataView
  private offset=0
  constructor(bytes:ArrayBuffer,from=0,length=bytes.byteLength){
    this.data=new DataView(bytes,from,length)
  }
  get left(){return this.data.byteLength-this.offset}
  take(count:number){
    if(count<0||count>this.left)throw Error('Incomplete PSD data.')
    this.offset+=count
    return new Uint8Array(this.data.buffer,this.data.byteOffset+this.offset-count,count)
  }
  block(count=this.u32()){
    const bytes=this.take(count)
    return new PsdReader(bytes.buffer as ArrayBuffer,bytes.byteOffset,count)
  }
  byte(){return this.data.getUint8(this.offset++)}
  u16(){const n=this.data.getUint16(this.offset);this.offset+=2;return n}
  i16(){const n=this.data.getInt16(this.offset);this.offset+=2;return n}
  u32(){const n=this.data.getUint32(this.offset);this.offset+=4;return n}
  i32(){const n=this.data.getInt32(this.offset);this.offset+=4;return n}
  tag(){return String.fromCharCode(...this.take(4))}
}

function psdRow(input:PsdReader,target:Uint8Array){
  let pos=0
  while(input.left){
    const code=input.byte()
    if(code===128)continue // PackBits no-op
    const length=code<128?code+1:257-code
    if(pos+length>target.length)throw Error('PSD scanline too wide.')
    if(code<128)target.set(input.take(length),pos)
    else target.fill(input.byte(),pos,pos+length)
    pos+=length
  }
  if(pos!==target.length)throw Error('PSD scanline too short.')
}

function psdPlane(input:PsdReader,width:number,height:number,rows?:PsdReader){
  if(!rows)return input.take(width*height)
  const data=new Uint8Array(width*height)
  for(let y=0;y<height;y++)psdRow(input.block(rows.u16()),data.subarray(y*width,(y+1)*width))
  return data
}

function psdRows(input:PsdReader,count:number){
  const mode=input.u16()
  if(mode===0)return
  if(mode===1)return input.block(count*2)
  throw Error('Use a PSD with an uncompressed or RLE composite.')
}

type PsdPlaneSet=Map<number,Uint8Array>
type PsdRect={x:number,y:number,w:number,h:number}

function psdLayerRecord(input:PsdReader,index:number){
  const y=input.i32(),x=input.i32(),h=input.i32()-y,w=input.i32()-x
  const count=input.u16()
  if(w<0||h<0||w>8192||h>8192||count>4)throw Error('Complex PSD layer')
  const channels=Array.from({length:count},()=>({id:input.i16(),length:input.u32()}))
  if(channels.some(c=>c.id< -1||c.id>2)||input.tag()!=='8BIM'||input.tag()!=='norm')throw Error('Complex PSD layer')
  const opacity=input.byte()
  if(input.byte())throw Error('Clipping mask')
  const visible=!(input.byte()&2)
  input.byte()
  const extra=input.block()
  if(extra.u32()!==0)throw Error('Layer mask')
  extra.block() // blending ranges
  const length=extra.byte()
  let name=String.fromCharCode(...extra.take(length))
  extra.take(3-length%4)
  while(extra.left>=12){
    const sig=extra.tag(),key=extra.tag(),data=extra.block()
    if(sig!=='8BIM'||['vmsk','vsms','lsct','lsdk','lfx2','lrFX','SoCo','GdFl','PtFl','curv','levl','brit','hue2','vibA','blwh'].includes(key))throw Error('Complex PSD image')
    if(key==='luni'){
      const chars=Math.min(data.u32(),64)
      name=new TextDecoder('utf-16be').decode(data.take(chars*2))
    }
    if(data.left%2&&extra.left)extra.byte()
  }
  name=name.replace(/[\x00-\x1f]/g,'').trim().slice(0,64)||'Layer '+(index+1)
  return {name,visible,opacity,channels,rect:{x,y,w,h}}
}

// PSD layers may extend outside the original canvas. Clip before allocation,
// then map pixel centers into the source without creating a full RGBA copy.
function psdCel(rect:PsdRect,planes:PsdPlaneSet,opacity:number,project:Project,page:PsdRect):Cel{
  const [red,green,blue,alpha]=[0,1,2,-1].map(id=>planes.get(id))
  if(!red||!green||!blue)throw Error('Incomplete RGB layer.')
  const scale=Math.min(1,project.width/page.w,project.height/page.h)
  const left=Math.floor((project.width-page.w*scale)/2),top=Math.floor((project.height-page.h*scale)/2)
  const x=left+Math.round(Math.max(0,rect.x)*scale),y=top+Math.round(Math.max(0,rect.y)*scale)
  const w=left+Math.round(Math.min(page.w,rect.x+rect.w)*scale)-x
  const h=top+Math.round(Math.min(page.h,rect.y+rect.h)*scale)-y
  if(w<=0||h<=0)return []
  const rgba=new Uint8ClampedArray(w*h*4)
  for(let j=0;j<h;j++){
    const row=Math.min(rect.h-1,Math.max(0,Math.floor((y+j-top+.5)/scale)-rect.y))
    for(let i=0;i<w;i++){
      const col=Math.min(rect.w-1,Math.max(0,Math.floor((x+i-left+.5)/scale)-rect.x))
      const source=row*rect.w+col,dest=(j*w+i)*4
      rgba[dest]=red[source]
      rgba[dest+1]=green[source]
      rgba[dest+2]=blue[source]
      rgba[dest+3]=(alpha?.[source]??255)*opacity/255
    }
  }
  return [{kind:'patch',x,y,w,h,...pixelPayload(rgba)}]
}

function psdProject(base:Project,layers:Project['layers'],cels:Cel[]):Project{
  return {...base,formatVersion:2,layers,frames:[{hold:1,cels}]}
}

export async function readPsd(file:Blob):Promise<Project>{
  if(file.size>64*1024*1024)throw Error('Choose a PSD under 64 MiB.')
  const bytes=await file.arrayBuffer()
  try{return decodePsd(new PsdReader(bytes))}
  catch(error){
    if(error instanceof RangeError)throw Error('Incomplete PSD data.')
    throw error
  }
}

function decodePsd(input:PsdReader):Project{
  if(input.tag()!=='8BPS'||input.u16()!==1)throw Error('Choose a standard PSD file.')
  input.take(6)
  const channels=input.u16(),h=input.u32(),w=input.u32()
  if(channels<3||channels>16||input.u16()!==8||input.u16()!==3)throw Error('Use an 8-bit RGB PSD.')
  if(!w||!h||w>8192||h>8192||w*h>16_000_000)throw Error('Choose a PSD up to 16 megapixels and 8192 px per side.')
  input.block() // color mode
  input.block() // image resources
  const section=input.block()
  const size=canvasSizes.filter(s=>s.width>=w&&s.height>=h).at(-1)??canvasSizes[0]
  const project=fresh(size).project
  const page={x:0,y:0,w,h}
  let transparent=false
  if(section.left){
    const info=section.block()
    if(info.left){
      const count=info.i16()
      transparent=count<0
      if(count&&Math.abs(count)<=24){
        try{
          const layers=Array.from({length:Math.abs(count)},(_,i)=>psdLayerRecord(info,i))
          let budget=16_000_000
          const cels=layers.map(({rect,channels,opacity}):Cel=>{
            budget-=rect.w*rect.h
            if(budget<0)throw Error('Layer budget exceeded')
            const planes:PsdPlaneSet=new Map()
            for(const {id,length} of channels){
              const data=info.block(length)
              if(rect.w&&rect.h)planes.set(id,psdPlane(data,rect.w,rect.h,psdRows(data,rect.h)))
            }
            return rect.w&&rect.h?psdCel(rect,planes,opacity,project,page):[]
          })
          return psdProject(project,layers.map(({name,visible})=>({name,visible})),cels)
        }catch{
          // The composite is independent. Never keep a half-imported stack
          // if one layer needs effects, masks, ZIP decoding or extra memory.
        }
      }
    }
  }
  const rows=psdRows(input,h*channels)
  const planes:PsdPlaneSet=new Map()
  for(let i=0;i<(transparent&&channels>3?4:3);i++)planes.set(i===3?-1:i,psdPlane(input,w,h,rows))
  return psdProject(project,[{name:'PSD composite',visible:true}],[psdCel(page,planes,255,project,page)])
}
