import type {Patch} from './project.ts'
import {unpackPixels} from './selection.ts'

export type BucketOptions={tolerance:number,gaps:boolean,visible:boolean,under:boolean}

// Square radius two. Widen barriers before flooding, then restore the same
// margin inside the chosen region. No temporary bridges enter the artwork.
function expand(mask:Uint8Array,w:number,h:number,value:number){
  const rows=new Uint8Array(mask.length)
  for(let y=0;y<h;y++){
    const end=(y+1)*w
    let until=-1
    for(let i=y*w;i<end;i++){
      if(mask[i]===value)until=i+2
      if(i<=until||i+1<end&&mask[i+1]===value||i+2<end&&mask[i+2]===value)rows[i]=1
    }
  }
  for(let i=0;i<mask.length;i++){
    if(rows[i]||rows[i-w]||rows[i+w]||rows[i-2*w]||rows[i+2*w])mask[i]=value
  }
}

// 0 = boundary, 1 = candidate, 2 = connected. Scan horizontal spans instead
// of allocating a point per pixel or recursing across a 1080p canvas.
function flood(mask:Uint8Array,w:number,seed:number){
  const stack=[seed]
  while(stack.length){
    let i=stack.pop()!
    if(mask[i]!==1)continue
    const start=i-i%w
    while(i>start&&mask[i-1]===1)i--
    let up=false,down=false
    for(;i<start+w&&mask[i]===1;i++){
      mask[i]=2
      if(mask[i-w]===1){
        if(!up)stack.push(i-w)
        up=true
      }else up=false
      if(mask[i+w]===1){
        if(!down)stack.push(i+w)
        down=true
      }else down=false
    }
  }
}

export function bucketPatch(source:Uint8ClampedArray,w:number,h:number,x:number,y:number,
  color:string,options:BucketOptions,selection?:Uint8Array):Patch|undefined{
  x=Math.floor(x);y=Math.floor(y)
  if(x<0||x>=w||y<0||y>=h)return
  let seed=y*w+x
  if(selection&&!selection[seed])return
  const offset=seed*4,a=source[offset+3]
  const r=source[offset]*a,g=source[offset+1]*a,b=source[offset+2]*a
  const rgb=parseInt(color.slice(1),16),packed=((rgb<<8)|255)>>>0
  const behind=options.under?{behind:true}:{}
  // A uniform reference has no gaps or boundaries. Comparing native words
  // for equality is endian-independent, unlike decoding their channels.
  if(!selection&&source.byteOffset%4===0){
    const words=new Uint32Array(source.buffer,source.byteOffset,w*h)
    let i=1
    while(i<words.length&&words[i]===words[0])i++
    if(i===words.length){
      if(!options.visible&&a===255&&(options.under||rgb===(r/255<<16|g/255<<8|b/255)))return
      return {kind:'patch',x:0,y:0,w,h,runs:[w*h,packed],...behind}
    }
  }
  const limit=Math.round(options.tolerance*255/100)
  const mask=new Uint8Array(w*h)
  // Compare premultiplied channels to the original seed, so transparent
  // pixels match regardless of RGB and gradients cannot drift indefinitely.
  if(!selection&&a===0&&limit===0){
    // At zero tolerance every fully transparent pixel matches, regardless
    // of its stored RGB. This is the common case inside outlined artwork.
    for(let i=0;i<mask.length;i++)mask[i]=Number(source[4*i+3]===0)
  }else for(let i=0;i<mask.length;i++){
    const j=4*i,alpha=source[j+3]
    if(selection&&!selection[i])continue
    if(Math.abs(alpha-a)<=limit&&Math.abs(source[j]*alpha-r)<=limit*255&&
       Math.abs(source[j+1]*alpha-g)<=limit*255&&Math.abs(source[j+2]*alpha-b)<=limit*255)mask[i]=1
  }
  if(options.gaps){
    expand(mask,w,h,0)
    // Near an edge the seed may have been covered by the temporary margin.
    if(!mask[seed]){
      let best=Infinity
      for(let j=Math.max(0,y-2);j<=Math.min(h-1,y+2);j++){
        for(let i=Math.max(0,x-2);i<=Math.min(w-1,x+2);i++){
          const d=(i-x)**2+(j-y)**2
          if(mask[j*w+i]&&d<best){seed=j*w+i;best=d}
        }
      }
      if(!mask[seed])return
    }
  }
  flood(mask,w,seed)
  if(options.gaps){
    expand(mask,w,h,2)
    // Restoring the gap margin must never grow past the selection.
    if(selection)for(let i=0;i<mask.length;i++)if(!selection[i])mask[i]=0
  }
  // Tuck color one pixel under antialiased edges without spreading through them.
  if(options.under&&a===0){
    for(let i=0;i<mask.length;i++){
      const alpha=source[4*i+3]
      if((!selection||selection[i])&&mask[i]!==2&&alpha>0&&alpha<255&&(mask[i-w]===2||mask[i+w]===2||
        (i%w!==0&&mask[i-1]===2)||(i%w!==w-1&&mask[i+1]===2)))mask[i]=3
    }
  }
  let left=w,right=-1,top=h,bottom=-1
  for(let row=0;row<h;row++){
    const start=row*w
    let first=0,last=w-1
    while(first<w&&mask[start+first]<2)first++
    if(first===w)continue
    while(mask[start+last]<2)last--
    left=Math.min(left,first);right=Math.max(right,last)
    top=Math.min(top,row);bottom=row
  }
  const width=right-left+1,height=bottom-top+1
  // Emit spans directly. Switch once to raw pixels for noisy masks to
  // bound run storage, without scanning the full result a second time.
  const runs:number[]=[]
  let rgba:Uint8ClampedArray|undefined
  let changed=a<255&&!options.gaps
  const runLimit=Math.max(64,width*height/2)
  for(let row=top,k=0;row<=bottom;row++){
    for(let i=row*w+left;i<=row*w+right;i++,k+=4){
      const value=mask[i]>=2?packed:0
      if(!rgba&&runs.length>=runLimit){
        rgba=new Uint8ClampedArray(width*height*4)
        unpackPixels(runs,rgba)
      }
      if(!rgba){
        if(runs[runs.length-1]===value)runs[runs.length-2]++
        else runs.push(1,value)
      }else if(value){
        rgba[k]=rgb>>16;rgba[k+1]=(rgb>>8)&255;rgba[k+2]=rgb&255;rgba[k+3]=255
      }
      if(!value||changed)continue
      const j=i*4
      changed=source[j+3]!==255||!options.under&&rgb!==(source[j]<<16|source[j+1]<<8|source[j+2])
    }
  }
  // A composite reference can be opaque even when the target layer is empty.
  if(!changed&&!options.visible)return
  return {kind:'patch',x:left,y:top,w:width,h:height,...(rgba?{rgba}:{runs}),...behind}
}
