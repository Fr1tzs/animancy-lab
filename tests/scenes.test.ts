import {test} from 'vitest'
import assert from 'node:assert/strict'
import {sceneRanges,newScene,splitDrawing} from '../src/scenes.ts'
import {fresh,editFrame} from '../src/project.ts'
test('new projects start on ones at 24 fps and added drawings stay in the active scene',()=>{
  const s=fresh()
  assert.equal(s.project.fps,24)
  assert.equal(s.project.frames[0].hold,1)
  const next=editFrame(newScene(s),'blank')
  assert.deepEqual(sceneRanges(next.project),[{start:0,end:0,name:'Scene 1'},{start:1,end:2,name:'Scene 2'}])
  assert.equal(s.project.frames.length,1)
})
test('splitting a held exposure keeps total time and the same immutable artwork',()=>{
  const s=editFrame(fresh(),'hold',5)
  const {project:p}=splitDrawing(s)
  assert.deepEqual(p.frames.map(f=>f.hold),[2,3])
  assert.equal(p.frames[1].cels,s.project.frames[0].cels)
  assert.equal(s.project.frames[0].hold,5)
})

import {projectBlob,readProject} from '../src/storage.ts'
import {updateLayer} from '../src/studio.ts'
import {defaultShot} from '../src/keyframes.ts'
test('folder, lock, scene, tag and camera survive archive editing',async()=>{
  const s=updateLayer(newScene(fresh()),{folder:'Character',locked:true})
  const p=s.project
  p.frames[1].tag='Landing'
  p.frames[1].key={...defaultShot,x:40}
  p.fps=12
  assert.deepEqual(await readProject(projectBlob(p)),p)
})
