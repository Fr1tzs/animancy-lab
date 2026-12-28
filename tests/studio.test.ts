import {test} from 'vitest'
import assert from 'node:assert/strict'
import {matchCommand,updateLayer} from '../src/studio.ts'
import {fresh,editLayer} from '../src/project.ts'
import {projectBlob,readProject} from '../src/storage.ts'
test('search matches hints and shortcuts regardless of word order',()=>{
  assert.equal(matchCommand(' sketch blue ','Blue pencil (P) — sketch below ink'),true)
  assert.equal(matchCommand('ink','Shapes'),false)
})
test('layer options persist without affecting adjacent layers',async()=>{
  const s=editLayer(fresh(),'add')
  const p=updateLayer(s,{blend:'screen',alphaLock:true,clipBelow:true}).project
  assert.equal(p.layers[0],s.project.layers[0])
  assert.equal(s.project.layers[1].blend,undefined)
  assert.deepEqual((await readProject(projectBlob(p))).layers,p.layers)
})
