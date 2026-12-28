import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {fresh,changeCel,editFrame,History,type Stroke} from '../src/project.ts'
import {prismEdit} from '../src/prism.ts'
import {projectBlob,readProject} from '../src/storage.ts'

const red:Stroke={points:[{x:50,y:80,time:1,pressure:.4,tiltX:4,tiltY:1}],size:14,color:'#ff0000',opacity:.6,erase:false}
test('Layer colour presets handle strokes and both pixel formats without changing alpha or other frames',async()=>{
  const rect={kind:'patch' as const,x:1,y:2,w:1,h:1}
  const ink=changeCel(fresh(),()=>[red,{...red,erase:true},{...rect,runs:[1,0xff000080]},
    {...rect,rgba:new Uint8ClampedArray([255,0,0,128])}])
  const base=editFrame(ink,'copy')
  const state=prismEdit(base,'prism',100,false)
  const [line,eraser,compressed,raw]=state.project.frames[1].cels[0]
  assert.equal(state.project.frames[0],ink.project.frames[0])
  assert.equal(eraser,ink.project.frames[0].cels[0][1])
  assert.deepEqual(line,{...red,color:'#0000ff'})
  assert.deepEqual(compressed,{...rect,runs:[1,0x0000ff80]})
  assert.deepEqual(raw,{...rect,rgba:new Uint8ClampedArray([0,0,255,128])})
  assert.deepEqual(await readProject(projectBlob(state.project)),state.project)
  const mono=prismEdit(base,'mono',100,true)
  assert.equal((mono.project.frames[1].cels[0][0] as Stroke).color,'#4c4c4c')
  assert.equal(mono.project.frames[0].cels[0][2],mono.project.frames[1].cels[0][2])
  const h=new History()
  h.current=base;h.commit(prismEdit(base,'warm',50,true));h.undo()
  assert.equal(h.current,base)
  for(const patch of [{locked:true},{alphaLock:true},{visible:false}]){
    const restricted={...base,project:{...base.project,layers:[{...base.project.layers[0],...patch}]}}
    assert.equal(prismEdit(restricted,'warm',50,true),restricted)
  }
})

test('Wobble varies by drawing, respects holds, preserves pressure and never shifts fills or erasers',async()=>{
  const fill={kind:'patch' as const,x:2,y:1,w:3,h:2,runs:[6,255]}
  const first=editFrame(changeCel(fresh(),()=>[red,{...red,erase:true},fill]),'hold',3)
  const base=editFrame(first,'copy')
  const result=prismEdit(base,'wobble',40,true)
  const [a,b]=result.project.frames
  assert.equal(a.hold,3)
  assert.equal(a.cels[0][2],fill)
  assert.equal(a.cels[0][1],first.project.frames[0].cels[0][1])
  assert.notDeepEqual(a.cels[0][0],b.cels[0][0])
  assert.equal((a.cels[0][0] as Stroke).points[0].pressure,.4)
  assert.deepEqual(await readProject(projectBlob(result.project)),result.project)
  assert.deepEqual(prismEdit(base,'wobble',40,true),result)
  assert.equal(prismEdit(base,'wobble',0,true),base)
})
