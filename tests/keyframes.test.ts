import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {fresh,History,editFrame} from '../src/project.ts'
import {setShotKey,shotAt,shotPose,defaultShot,validKey,updateShot,shotCurve} from '../src/keyframes.ts'
import {projectBlob,readProject} from '../src/storage.ts'
import {traceOffset,onionFrames} from '../src/onion.ts'

test('camera keys weigh holds, stop at scene cuts and undo without altering drawing data',()=>{
  const start=setShotKey(editFrame(fresh(),'hold',4),defaultShot)
  const middle=editFrame(editFrame(start,'blank'),'hold',1)
  const final=editFrame(middle,'blank')
  const history=new History()
  history.current=final
  history.commit(setShotKey(final,{...defaultShot,x:100,zoom:200}))
  const {project}=history.current
  assert.deepEqual(shotAt(project,1),{...defaultShot,x:80,zoom:180})
  assert.equal(project.frames[2].cels,final.project.frames[2].cels)
  const cut={...project,frames:project.frames.map((frame,i)=>i===2?{...frame,scene:'Another shot'}:frame)}
  assert.deepEqual(shotAt(cut,1),defaultShot)
  history.undo()
  assert.equal(history.current,final)
  history.redo()
  assert.deepEqual(shotAt(setShotKey(history.current).project,2),defaultShot)
})
test('camera validation rejects invalid numbers and missing values',()=>{
  for(const bad of [null,{},'x',{...defaultShot,zoom:0},{...defaultShot,x:Infinity},{...defaultShot,easeIn:101}]){
    assert.equal(validKey(bad),false)
  }
})

test('Auto-key adds only changed poses and manual mode edits existing keys',()=>{
  const blank=fresh(),changed={...defaultShot,y:24}
  assert.equal(updateShot(blank,changed,false),blank)
  assert.equal(updateShot(blank,defaultShot,true),blank)
  const auto=updateShot(blank,changed,true)
  assert.deepEqual(auto.project.frames[0].key,changed)
  assert.equal(updateShot(auto,changed,false),auto)
  assert.deepEqual(updateShot(auto,defaultShot,false).project.frames[0].key,defaultShot)
})

test('curve editor timing is monotonic and the departure key determines the transition',()=>{
  const smooth={...defaultShot,easeIn:100,easeOut:100}
  for(const key of [defaultShot,smooth,{...defaultShot,easeIn:100},{...defaultShot,easeOut:100}]){
    assert.equal(shotCurve(key,0),0)
    assert.equal(shotCurve(key,1),1)
    for(let i=1;i<=100;i++)assert(shotCurve(key,i/100)>=shotCurve(key,(i-1)/100))
  }
  const start=setShotKey(editFrame(fresh(),'hold',1),smooth)
  const middle=editFrame(editFrame(start,'blank'),'hold',3)
  const end=setShotKey(editFrame(middle,'blank'),{...defaultShot,x:64})
  assert.equal(shotAt(end.project,1).x,10)
})

test('keyed transforms survive project save and malformed keys fail before opening',async()=>{
  const state=setShotKey(fresh(),{...defaultShot,x:80,zoom:220,rotation:65,easeOut:70})
  assert.deepEqual(await readProject(projectBlob(state.project)),state.project)
  state.project.frames[0].key!.zoom=0
  await assert.rejects(readProject(projectBlob(state.project)))
})

test('shift and trace changes registration without changing onion timing or distance',()=>{
  const range={enabled:true,before:1,after:2}
  const shifted={...range,offsetX:25.4,offsetY:-15.8}
  assert.deepEqual(traceOffset(range),{x:0,y:0})
  assert.deepEqual(traceOffset(shifted),{x:25,y:-16})
  assert.deepEqual(onionFrames(shifted,3,9),onionFrames(range,3,9))
})

test('shot camera centers on the selected artwork at each canvas size',()=>{
  const shot=shotPose(960,540,{...defaultShot,x:-120,y:60,zoom:200,rotation:90})
  assert.deepEqual(shot,{cx:360,cy:330,width:480,height:270,angle:Math.PI/2,scale:2})
  assert.equal(shotPose(1920,1080,defaultShot).width,1920)
})
