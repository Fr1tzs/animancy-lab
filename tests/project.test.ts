import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {fresh,History,editFrame,editLayer,frameAt,changeCel} from '../src/project.ts'
import {parseProject} from '../src/storage.ts'
const stroke={points:[{x:5,y:6,time:8,pressure:.4,tiltX:0,tiltY:0}],size:5,color:'#333333',opacity:.5,erase:false}
const ink=()=>changeCel(fresh(),()=>[stroke])
test('undo and redo include pressure',()=>{
  const h=new History()
  h.commit(ink());h.undo();assert.deepEqual(h.current,fresh());h.redo();assert.deepEqual(h.current,ink())
})
test('new edit invalidates redo',()=>{
  const h=new History();h.commit(ink());h.undo();h.commit(editFrame(h.current,'blank'));assert.equal(h.future.length,0)
})
test('editing a copy leaves original cel intact',()=>{
  const s=changeCel(editFrame(ink(),'copy'),()=>[])
  assert.deepEqual(s.project.frames.map(f=>f.cels[0].length),[1,0])
})
test('frame reorder moves drawing',()=>{
  const s=editFrame(editFrame(ink(),'blank'),'left')
  assert.deepEqual(s.project.frames[1].cels[0],[stroke])
})
test('layer deletion is reversible across all frames',()=>{
  const h=new History()
  h.commit(editLayer(editFrame(ink(),'copy'),'add'))
  const before=h.current
  h.commit(editLayer({...before,layer:0},'delete'));h.undo()
  assert.deepEqual(h.current.project,before.project)
})
test('last frame and layer remain',()=>{
  assert.deepEqual(editFrame(fresh(),'delete'),fresh());assert.deepEqual(editLayer(fresh(),'delete'),fresh())
})
test('holds and FPS determine playback without changing drawings',()=>{
  const p=editFrame(editFrame(ink(),'hold',2),'blank').project
  assert.equal(frameAt(p,100),0);assert.equal(frameAt(p,170),1);assert.equal(frameAt(p,250),0)
  assert.equal(frameAt({...p,fps:24},100),1);assert.deepEqual(p.frames[0].cels[0],[stroke])
})
test('save and reopen',()=>{
  const p=editLayer(ink(),'add').project
  assert.deepEqual(parseProject(JSON.stringify(p)),p)
})
test('reject corrupt data and unknown formats',()=>{
  for(const bad of [{formatVersion:2},{frames:[]},{fps:0},{layers:[]},{frames:[{hold:1,cels:[[{}]]}]}])
    assert.throws(()=>parseProject(JSON.stringify({...fresh().project,...bad})))
})
