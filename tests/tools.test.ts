import {test} from 'vitest'
import assert from 'node:assert/strict'
import {fresh,editLayer} from '../src/project.ts'
import {sampleInk,bucketReference,stepZoom} from '../src/sketch.ts'

test('the eyedropper ignores transparent background and preserves exact channel values',()=>{
  assert.equal(sampleInk(new Uint8ClampedArray([1,2,3,0])),undefined)
  assert.equal(sampleInk(new Uint8ClampedArray([0,12,255,1])),'#000cff')
})
test('fill reference stays on the chosen ink after deleting a lower layer',()=>{
  const s=editLayer(editLayer(fresh(),'add'),'add')
  assert.equal(bucketReference(s.project,0,'Ink 3'),2)
  const next=editLayer({...s,layer:0},'delete')
  assert.equal(bucketReference(next.project,0,'Ink 3'),1)
  assert.equal(bucketReference(next.project,1,'Ink 1'),1)
})
test('zoom shortcuts reverse each other and cannot lose the page',()=>{
  assert.equal(stepZoom(stepZoom(1,1.25),.8),1)
  assert.equal(stepZoom(.25,.8),.25)
  assert.equal(stepZoom(10,1.25),10)
})
