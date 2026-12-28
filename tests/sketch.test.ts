import {test} from 'vitest'
import assert from 'node:assert/strict'
import {fresh,changeCel} from '../src/project.ts'
import {parseProject,readProject,projectBlob} from '../src/storage.ts'

test('legacy sketches become ordinary layers without losing ink or revealing hidden marks',async()=>{
  const ink=changeCel(fresh(),()=>[{color:'#2467dc',opacity:.5,erase:false,size:6,
    points:[{x:5,y:7,time:0,pressure:.6,tiltX:12,tiltY:0}]}])
  for(const visible of [true,false]){
    const layer={name:'Blue pencil',visible,locked:true}
    const previous={...ink.project,layers:[{...layer,sketch:true}]}
    for(const project of [parseProject(JSON.stringify(previous)),await readProject(projectBlob(previous))]){
      assert.deepEqual(project.layers,[layer])
      assert.deepEqual(project.frames,previous.frames)
      assert.deepEqual(await readProject(projectBlob(project)),project)
    }
  }
})
