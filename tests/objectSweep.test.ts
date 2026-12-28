import {test} from 'vitest'
import assert from 'node:assert/strict'
import {objectSweep} from '../src/objects.ts'
import type {Cel,Patch,Stroke} from '../src/project.ts'

function point(x:number,y:number):Stroke{
  return {size:8,color:'#000000',erase:false,opacity:1,
    points:[{x,y,time:0,pressure:1,tiltX:0,tiltY:0}]}
}
test('a long object eraser drag keeps hidden ink intact across neighborhood boundaries',()=>{
  const marks=Array.from({length:40},(_,i)=>point(i*9,64))
  const cut:Patch={kind:'patch',x:60,y:60,w:8,h:8}
  const fill:Patch={...cut,x:252,runs:[64,255]}
  const back={...point(128,64),behind:true}
  const top=point(128,64)
  const untouched=point(192,74)
  const cel:Cel=[...marks,back,top,untouched,cut,fill]
  const sweep=objectSweep(cel)
  sweep.visit({x:-5,y:64})
  sweep.visit({x:360,y:64})
  sweep.visit({x:0,y:64})
  // Every original dot has an exposed edge. The second pass must never
  // drill through the top stroke to hit the Behind stroke.
  assert.deepEqual(sweep.result(),[back,untouched,cut,fill])
})
test('object sweep observes paint and clear patches that overlap the next tile',()=>{
  const marks=Array.from({length:32},(_,i)=>point(65+i*64,64))
  const blocks:Patch[]=marks.map((_,i)=>({kind:'patch',x:59+i*64,y:60,w:12,h:9,...(i%2?{runs:[108,255]}:{})}))
  const cel:Cel=[...marks,...blocks]
  const sweep=objectSweep(cel)
  sweep.visit({x:0,y:64})
  assert.equal(sweep.visit({x:1919,y:64}),false)
  assert.equal(sweep.result(),cel)
})
