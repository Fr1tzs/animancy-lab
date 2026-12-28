import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {squareGrid,perspectiveGrid,reflectedInk} from '../src/guides.ts'
import {History,changeCel,type Stroke} from '../src/project.ts'
import {projectBlob,readProject} from '../src/storage.ts'

test('grid intervals use project pixels and stop at the canvas edge',()=>{
  assert.equal(squareGrid(320,210,100),'M100 0V210M200 0V210M300 0V210M0 100H320M0 200H320')
  assert.equal(squareGrid(100,100,100),'')
  assert.equal(squareGrid(960,540,0),'')
})

test('perspective follows a normalized vanishing point when canvas resolution changes',()=>{
  const rays=perspectiveGrid(960,540,25,40)
  assert(rays.startsWith('M0 216H960'))
  assert.equal(rays.match(/M240 216L/g)?.length,26)
  assert(rays.includes('M0 432H960'))
  assert(perspectiveGrid(1920,1080,25,40).includes('M480 432L1920 1080'))
})

const dot:Stroke={points:[{x:100,y:150,time:1,pressure:.7,tiltX:10,tiltY:-25}],
  nib:{angle:-.4,aspect:.5},size:12,color:'#663300',opacity:.6,erase:false}
test('mirrored brush preserves pressure, orientation and one-step undo across a round trip',async()=>{
  const copies=reflectedInk(dot,1920,1080,'both')
  const history=new History()
  history.commit(changeCel(history.current,()=>[dot,...copies]))
  const saved=await readProject(projectBlob(history.current.project))
  assert.deepEqual(saved.frames[0].cels[0],[dot,...copies])
  assert.deepEqual(copies.map(line=>line.points[0]),[
    {...dot.points[0],x:1820,tiltX:-10},
    {...dot.points[0],y:930,tiltY:25},
    {...dot.points[0],x:1820,y:930,tiltX:-10,tiltY:25}
  ])
  assert.deepEqual(copies.map(line=>line.nib?.angle),[.4,.4,-.4])
  history.undo()
  assert.deepEqual(history.current.project.frames[0].cels[0],[])
})
test('symmetry respects selections and avoids duplicate ink on an axis',()=>{
  assert.equal(reflectedInk(dot,960,540,'off').length,0)
  assert.equal(reflectedInk({...dot,erase:true},960,540,'both').length,0)
  const center={...dot,points:[{...dot.points[0],x:480}]}
  assert.equal(reflectedInk(center,960,540,'both').length,1)
  const clip=[{x:0,y:0,w:300,h:540}]
  const copies=reflectedInk({...dot,clip},960,540,'both')
  assert.equal(copies.length,1)
  assert.equal(copies[0].clip,clip)
  assert.equal(copies[0].points[0].y,390)
})
