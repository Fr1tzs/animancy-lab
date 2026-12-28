import type {Patch,State} from './project.ts'
import {unpackPixels,pixelPayload} from './selection.ts'

export function stickerPixels(art:Patch){
  if(art.rgba)return art.rgba
  const out=new Uint8ClampedArray(art.w*art.h*4)
  unpackPixels(art.runs!,out)
  return out
}

// Trim empty margins so saving a small mark never stores a page of blank pixels.
export function cutSticker(art:Patch){
  const bytes=stickerPixels(art)
  let left=art.w,top=art.h,right=-1,bottom=-1
  for(let y=0;y<art.h;y++)for(let x=0;x<art.w;x++){
    if(!bytes[4*(y*art.w+x)+3])continue
    left=Math.min(left,x)
    right=Math.max(right,x)
    top=Math.min(top,y)
    bottom=Math.max(bottom,y)
  }
  if(right<left)throw Error('Select some artwork on the current layer first.')
  const w=right-left+1,h=bottom-top+1
  const data=new Uint8ClampedArray(w*h*4)
  for(let i=0;i<h;i++){
    const start=((top+i)*art.w+left)*4
    data.set(bytes.subarray(start,start+w*4),i*w*4)
  }
  const result:Patch={kind:'patch',x:0,y:0,w,h,...pixelPayload(data)}
  return result
}
export function saveSticker(s:State,art:Patch){
  const stickers=[...s.project.stickers??[],cutSticker(art)]
  if(stickers.length>12)throw Error('Remove a sticker first. Each book holds 12.')
  if(stickers.reduce((n,item)=>n+item.w*item.h,0)>4194304)throw Error('Select a smaller area or remove a large sticker first.')
  return {...s,project:{...s.project,formatVersion:2 as const,stickers}}
}
export function placeSticker(s:State,art:Patch):Patch{
  const {project:p,layer}=s
  const target=p.layers[layer]
  if(!target.visible||target.locked||target.alphaLock)throw Error('Choose a visible, unlocked layer first.')
  return {...art,x:Math.floor((p.width-art.w)/2),y:Math.floor((p.height-art.h)/2)}
}
