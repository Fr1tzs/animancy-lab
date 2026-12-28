import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {boardExport,boardLines,boardNote,boardSheet,gifRange,flipPage} from '../src/boards.ts'
import {setShotKey,defaultShot} from '../src/keyframes.ts'
import {fresh,History,editFrame} from '../src/project.ts'
import {projectBlob,readProject} from '../src/storage.ts'

test('storyboard notes follow their drawing across moves, save, undo and redo',async()=>{
  const history=new History()
  const start=editFrame(fresh(),'blank')
  history.current=start
  history.commit(boardNote(start,0,'Establish the room.'))
  history.undo()
  assert.equal(history.current,start)
  history.redo()
  const moved=editFrame(history.current,'left')
  const saved=await readProject(projectBlob(moved.project))
  assert.equal(saved.frames[1].note,'Establish the room.')
  assert.equal(saved.frames[0].note,undefined)
  assert.equal(boardNote(moved,1,'x'.repeat(181)),moved)
  assert.equal(boardNote(moved,1,'').project.frames[1].note,undefined)
})

test('storyboard pages count held drawings once and half opacity affects export only',()=>{
  let state=editFrame(fresh(),'hold',5)
  for(let i=1;i<7;i++)state=editFrame(state,'copy')
  const project={...state.project,layers:[{...state.project.layers[0],sketch:true}]}
  assert.match(boardSheet(fresh().project,0)[0].title,/1 tick$/)
  assert.match(boardSheet(project,0)[0].title,/5 ticks$/)
  assert.equal(boardSheet(project,0).length,6)
  assert.deepEqual(boardSheet(project,1).map(panel=>panel.index),[6])
  const sheet=boardExport(project,false,true)
  assert.equal(sheet.opacity,.5)
  assert.equal(sheet.project.layers[0].visible,false)
  assert.equal(project.layers[0].visible,true)
  assert.equal(boardExport(project,true,false).opacity,1)
  assert.deepEqual(boardLines('one two     longer',4,s=>s.length),['one','two','long','er'])
})

test('GIF maker isolates a range and speed without losing offscreen camera keys or changing holds',()=>{
  const first=setShotKey(fresh(),defaultShot)
  const second=editFrame(editFrame(first,'blank'),'hold',3)
  const {project}=setShotKey(editFrame(second,'blank'),{...defaultShot,x:200})
  const result=gifRange(project,2,2,.5,false)
  assert.equal(result.frames.length,1)
  assert.equal(result.frames[0].key?.x,50)
  assert.equal(result.frames[0].hold,3)
  assert.equal(result.fps,project.fps/2)
  assert.equal(project.frames.length,3)
  assert.equal(project.frames[1].key,undefined)
  for(const [a,b] of [[0,2],[1,4],[1,1.5],[3,1]])assert.throws(()=>gifRange(project,a,b,1,false))
  assert.throws(()=>gifRange({...project,fps:60},1,2,2,false))
})

test('flipbook turns one page per swipe or tap and wraps at the ends',()=>{
  assert.equal(flipPage(2,3,320,80,400),0)
  assert.equal(flipPage(0,3,80,320,400),2)
  assert.equal(flipPage(0,3,350,352,400),1)
  assert.equal(flipPage(2,3,50,45,400),1)
  assert.equal(flipPage(0,1,350,352,400),0)
})
