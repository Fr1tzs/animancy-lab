import type {Patch} from './project.ts'
import {unpackPixels} from './selection.ts'

export type BucketOptions={tolerance:number,gaps:boolean,visible:boolean,under:boolean}

// A two-pixel square margin seals small gaps. Read the unmodified mask so
// the new margin cannot grow again on the next row. Coalesce nearby spans
// to keep noisy, antialiased edges from causing a fill call per pixel.
function expand(mask:Uint8Array,w:number,h:number,value:number,left=0,top=0,right=w-1,bottom=h-1){
  const original=mask.slice(top*w,(bottom+1)*w)
  for(let y=top;y<=bottom;y++){
    const rowStart=(y-top)*w
    let x=left
    while(x<=right){
      while(x<=right&&original[rowStart+x]!==value)x++
      if(x>right)break
      const start=Math.max(0,x-2)
      let last=x
      // Margins touch when the source pixels are at most five columns apart.
      x++
      while(x<=right&&x<=last+5){
        if(original[rowStart+x]===value)last=x
        x++
      }
      const end=Math.min(w,last+3)
      for(let row=Math.max(0,y-2);row<=Math.min(h-1,y+2);row++){
        mask.fill(value,row*w+start,row*w+end)
      }
    }
  }
}

// 0 = boundary, 1 = candidate, 2 = connected. Track the bounds while
// resolving spans so a small region does not need another full-page scan.
function flood(mask:Uint8Array,w:number,seed:number){
  const stack=[seed]
  let left=w,right=-1,top=mask.length,bottom=-1,count=0
  function enqueue(start:number,end:number){
    let x=start
    while(x<end){
      while(x<end&&mask[x]!==1)x++
      if(x===end)return
      stack.push(x)
      while(x<end&&mask[x]===1)x++
    }
  }
  while(stack.length){
    const i=stack.pop()!
    if(mask[i]!==1)continue
    const row=i-i%w
    let start=i,end=i+1
    while(start>row&&mask[start-1]===1)start--
    while(end<row+w&&mask[end]===1)end++
    mask.fill(2,start,end)
    count+=end-start
    left=Math.min(left,start-row)
    right=Math.max(right,end-1-row)
    top=Math.min(top,row/w)
    bottom=Math.max(bottom,row/w)
    if(row>0)enqueue(start-w,end-w)
    if(row+w<mask.length)enqueue(start+w,end+w)
  }
  return {left,right,top,bottom,count}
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
  if(!selection&&a===0){
    // With a transparent seed, alpha bounds every premultiplied channel.
    for(let i=0;i<mask.length;i++)mask[i]=Number(source[4*i+3]<=limit)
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
  const region=flood(mask,w,seed)
  let {left,right,top,bottom}=region
  const rectangle=region.count===(right-left+1)*(bottom-top+1)
  if(options.gaps){
    expand(mask,w,h,2,left,top,right,bottom)
    left=Math.max(0,left-2)
    right=Math.min(w-1,right+2)
    top=Math.max(0,top-2)
    bottom=Math.min(h-1,bottom+2)
    // The temporary margin only removed candidate pixels. Every restored
    // pixel is inside the original selection and matches the source color.
  }
  // Tuck color one pixel under antialiased edges without spreading through them.
  let tucked=false
  if(options.under&&a===0){
    const start=Math.max(0,left-1),end=Math.min(w-1,right+1)
    const first=Math.max(0,top-1),last=Math.min(h-1,bottom+1)
    const interior={left,right,top,bottom}
    for(let row=first;row<=last;row++){
      for(let col=start;col<=end;col++){
        // Interior pixels of a rectangle are already painted.
        if(rectangle&&row>=interior.top&&row<=interior.bottom&&col===interior.left){
          col=interior.right
          continue
        }
        const i=row*w+col
        const alpha=source[4*i+3]
        if(!alpha||alpha===255||mask[i]===2||selection&&!selection[i])continue
        if(mask[i-w]===2||mask[i+w]===2||col>0&&mask[i-1]===2||col<w-1&&mask[i+1]===2){
          mask[i]=3
          tucked=true
          left=Math.min(left,col);right=Math.max(right,col)
          top=Math.min(top,row);bottom=Math.max(bottom,row)
        }
      }
    }
  }
  const width=right-left+1,height=bottom-top+1
  // An opaque fill changes a translucent seed. A rectangular result is
  // already one complete run, even when filling only part of the page.
  if(rectangle&&!tucked&&(a<255||options.visible)){
    return {kind:'patch',x:left,y:top,w:width,h:height,runs:[width*height,packed],...behind}
  }
  // Emit spans directly. Switch once to raw pixels for noisy masks to
  // bound run storage, without scanning the full result a second time.
  const runs:number[]=[]
  let rgba:Uint8ClampedArray|undefined
  let changed=a<255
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
