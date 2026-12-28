import {test} from 'vitest'
import assert from 'node:assert/strict'
import {fresh,History,editLayer} from '../src/project.ts'
import {projectBlob,readProject} from '../src/storage.ts'
import {addSketch,sketchTarget,exportArtwork,fadeSketch} from '../src/sketch.ts'

test('a rough is separate, survives reopen and is optional only on export',async()=>{
  const history=new History()
  const s=fresh()
  const line={points:[{x:22,y:17,time:1,pressure:.5,tiltX:0,tiltY:0}],color:'#215cff',size:8,opacity:.5,erase:false}
  const next=addSketch(s,sketchTarget(s)!,line)
  history.commit(next)
  assert.equal(next.layer,1)
  assert.equal(next.project.frames[0].cels[1].length,0)
  const p=await readProject(projectBlob(next.project))
  assert.equal(exportArtwork(p,false).layers[0].visible,false)
  assert.equal(exportArtwork(p,true).layers[0].visible,true)
  assert.equal(p.layers[0].visible,true)
  assert.deepEqual(p.frames[0].cels[0],[line])
  const faded=fadeSketch(next,.2)
  assert.deepEqual(faded.project.frames[0].cels[0],[{...line,opacity:.2}])
  assert.equal(sketchTarget(editLayer({...next,layer:0},'toggle')),undefined)
  history.undo()
  assert.deepEqual(history.current,s)
})
