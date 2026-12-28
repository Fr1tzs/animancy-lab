import {test} from 'vitest'
import assert from 'node:assert/strict'
import {History,changeCel,editLayer,type Patch} from '../src/project.ts'
import {replayDrawing,appendReplay} from '../src/replay.ts'
import {readProject,projectBlob} from '../src/storage.ts'

const dot:Patch={kind:'patch',x:0,y:0,w:1,h:1,runs:[1,12345]}
test('replay shares the original marks and appends a separate undoable scene',async()=>{
  const book=new History()
  const s=changeCel(book.current,()=>[dot,{...dot,x:40}])
  book.commit(s)
  const replay=replayDrawing(s,false,6)
  assert.equal(replay.frames.length,3)
  assert.deepEqual(replay.frames.map(f=>f.cels[0].length),[0,1,2])
  assert.equal(replay.frames[1].cels[0][0],dot)
  book.commit(appendReplay(s,replay))
  const saved=await readProject(projectBlob(book.current.project))
  assert.equal(saved.frames[2].hold,4)
  assert.equal(saved.frames[3].hold,24)
  assert.equal(saved.frames[3].scene,'Replay')
  book.undo()
  assert.equal(book.current,s)
})
test('empty, hidden, sketch and dense layers are handled explicitly',()=>{
  const s=new History().current
  assert.throws(()=>replayDrawing(s,false,6))
  const withArt=changeCel(editLayer(s,'add'),()=>Array(500).fill(dot))
  withArt.project.layers[1].sketch=true
  assert.throws(()=>replayDrawing(withArt,false,6))
  const replay=replayDrawing(withArt,true,6)
  assert.equal(replay.frames.length,121)
  assert.equal(replay.frames[120].cels[1].length,500)
  withArt.project.layers[1]={name:'hidden',visible:false}
  assert.throws(()=>replayDrawing(withArt,true,6))
})
