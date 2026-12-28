import {test} from 'vitest'
import assert from 'node:assert/strict'
import {bucketPatch} from '../src/bucket.ts'
import {unpackPixels} from '../src/selection.ts'

const options={under:true,tolerance:12,visible:false,gaps:true}
test('a seed near a barrier restores a bounded rectangular fill in one run',()=>{
  const pixels=new Uint8ClampedArray(160*96*4)
  const selection=new Uint8Array(160*96)
  for(let row=33;row<77;row++)selection.fill(1,row*160+42,row*160+119)
  // Even at the selection corner the temporary margin must recover its seed.
  const result=bucketPatch(pixels,160,96,42,33,'#102030',options,selection)
  assert.deepEqual(result,{kind:'patch',x:42,y:33,w:77,h:44,behind:true,runs:[77*44,0x102030ff]})
})
test('near-transparent colors respect tolerance and underpaint reaches only the first edge',()=>{
  const pixels=new Uint8ClampedArray([0,0,0,0,255,120,80,31,0,0,0,32,0,0,0,32])
  const fill=(under:boolean)=>bucketPatch(pixels,4,1,0,0,'#222222',{...options,gaps:false,under})
  assert.equal(fill(false)!.w,2)
  assert.equal(fill(true)!.w,3)
})
test('a nonrectangular fill keeps its unpainted corner and never crosses a selection hole',()=>{
  const width=33,height=30
  const pixels=new Uint8ClampedArray(width*height*4)
  const mask=new Uint8Array(width*height).fill(1)
  for(let row=17;row<height;row++)mask.fill(0,row*width+21,(row+1)*width)
  const fill=bucketPatch(pixels,width,height,3,2,'#c0c0c0',options,mask)!
  const out=new Uint8ClampedArray(width*height*4)
  unpackPixels(fill.runs!,out)
  assert.ok(out.every((byte,i)=>i%4!==3||byte===255*mask[Math.floor(i/4)]))
})
test('opaque named reference pixels can still fill a separate empty target',()=>{
  const pixels=new Uint8ClampedArray(8*8*4).fill(255)
  pixels[0]=0
  const fill=bucketPatch(pixels,8,8,5,5,'#ffffff',{...options,visible:true})
  assert.equal(fill?.w,8)
  assert.equal(fill?.behind,true)
  assert.equal(bucketPatch(pixels,8,8,5,5,'#ffffff',options),undefined)
})
