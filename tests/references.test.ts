import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {fresh,History,changeCel,editFrame} from '../src/project.ts'
import {readProject,projectBlob} from '../src/storage.ts'
import {referenceRect,referencePatch,placeReferences} from '../src/references.ts'

const frame=referencePatch({x:3,y:4,w:2,h:1},new Uint8ClampedArray([20,40,60,255,20,40,60,127]))
test('references center without cropping and leave the drawing layer active',async()=>{
  const state=fresh()
  assert.deepEqual(referenceRect(200,300,state.project),{x:600,y:0,w:720,h:1080})
  assert.throws(()=>referenceRect(0,1,state.project))
  const result=placeReferences(state,[frame],'guide.png')
  assert.equal(result.layer,1)
  assert.equal(result.project.layers[0].locked,true)
  assert.deepEqual(result.project.frames[0].cels,[[frame],[]])
  const history=new History()
  history.commit(result)
  history.undo()
  assert.deepEqual(history.current,fresh())
  history.redo()
  assert.deepEqual(await readProject(projectBlob(history.current.project)),result.project)
})
test('ink on the selected layer gets a separate trace layer and original art survives',()=>{
  const state=changeCel(fresh(),()=>[frame])
  const added=placeReferences(state,[frame],'scene.png')
  assert.equal(added.layer,2)
  assert.deepEqual(added.project.frames[0].cels,[[frame],[frame],[]])
  assert.equal(added.project.frames[0].cels[1],state.project.frames[0].cels[0])
})

import {keyReference} from '../src/references.ts'
test('green screen removes saturated green, feathers edges and preserves neutral pixels',()=>{
  const pixels=new Uint8ClampedArray([0,255,0,255,60,112,50,200,200,200,200,120])
  assert.deepEqual([...keyReference(pixels.slice(),50,true,40)],[0,0,0,0,60,86,50,50,200,200,200,60])
  assert.deepEqual(keyReference(pixels.slice(),100,false,0),pixels)
})

import {referenceTimes} from '../src/references.ts'
test('rotoscoping respects holds, starts on the active drawing and stops at the end of video',()=>{
  const first=editFrame(fresh(),'hold',3)
  const times=referenceTimes(first,1,1.16,7)
  assert.deepEqual(times,[1,1+3/24])
  assert.throws(()=>referenceTimes(first,0,Infinity,25))
  const second=editFrame(first,'blank')
  const state=placeReferences(second,[frame,frame],'reference.webm')
  assert.equal(state.project.frames.length,3)
  assert.equal(state.project.frames[0].hold,3)
  assert.deepEqual(state.project.frames.map(f=>f.cels[0]),[[],[frame],[frame]])
  assert.deepEqual(state.project.frames[2].cels[1],[])
})
