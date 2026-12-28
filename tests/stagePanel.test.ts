import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {newStage,setStage,keyStage,stageAt} from '../src/stage.ts'
import {fresh,editFrame,History} from '../src/project.ts'
import {flyStage,stageDepth,editStagePose,importStageModel} from '../src/stagePanel.ts'

test('fly movement follows yaw and pitch and remains inside the room camera limits',()=>{
  const initial=newStage().pose
  const moved=flyStage({...initial,yaw:30,pitch:15},0,0,1)
  assert(moved.camera.x>0&&moved.camera.y>2&&moved.camera.z>-6)
  assert.deepEqual(flyStage(initial,8,8,8).camera,{x:3,y:4.5,z:-4})
  assert.deepEqual(flyStage(initial,-8,-8,-8).camera,{x:-3,y:.5,z:-10})
  assert.deepEqual(initial.camera,{x:0,y:2,z:-6})
})

test('stage edits update a static room until keyed and preserve earlier camera keys afterwards',()=>{
  const room=newStage(),start=setStage(fresh(),room)
  const shifted=editStagePose(start,flyStage(room.pose,1,0,0))
  assert.equal(shifted.project.stage!.pose.camera.x,1)
  assert.equal(shifted.project.frames[0].stageKey,undefined)
  const second=editFrame(keyStage(shifted,shifted.project.stage!.pose),'blank')
  const changed=editStagePose(second,{...stageAt(second.project,1),yaw:20})
  assert.equal(changed.project.frames[1].stageKey!.yaw,20)
  assert.equal(changed.project.frames[0].stageKey!.yaw,0)
  assert.equal(changed.project.stage!.pose.yaw,0)
})
test('snap rounds plane depth to quarter units and always stays within reach',()=>{
  assert.equal(stageDepth(.36,false),.36)
  assert.equal(stageDepth(.36,true),.25)
  assert.equal(stageDepth(-.42,true),-.5)
  assert.equal(stageDepth(5,false),2)
})

test('joint, object and ease adjustments leave the first drawing unchanged',()=>{
  const room=newStage()
  const initial=keyStage(setStage(fresh(),{...room,dollVisible:true,model:'box'}),room.pose)
  const next=editFrame(initial,'blank')
  const edit=editStagePose(next,{...room.pose,leftLeg:45,turn:90,scale:1.5,stretch:2,ease:75})
  assert.deepEqual(stageAt(edit.project,0),room.pose)
  const pose=stageAt(edit.project,1)
  assert.equal(pose.leftLeg,45)
  assert.equal(pose.turn,90)
  assert.equal(pose.stretch,2)
  assert.equal(pose.ease,75)
})
test('removing an environment also removes its keys and one undo restores all settings',()=>{
  const history=new History()
  const room={...newStage(),low:true,light:48,shadow:false,wall:'#405060'}
  history.current=keyStage(setStage(fresh(),room),room.pose)
  history.commit(setStage(history.current,undefined))
  assert.equal(history.current.project.stage,undefined)
  assert.equal(history.current.project.frames[0].stageKey,undefined)
  history.undo()
  assert.deepEqual(history.current.project.stage,room)
  assert.deepEqual(history.current.project.frames[0].stageKey,room.pose)
})

test('model import checks user confirmation, license and size before reading local geometry',async()=>{
  const room=newStage()
  let reads=0
  const file={name:'test.obj',size:42,text:async()=>{reads++;return 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3'}}
  await assert.rejects(importStageModel(room,file,'Original',false))
  await assert.rejects(importStageModel(room,file,'',true))
  await assert.rejects(importStageModel(room,{...file,size:2097153},'CC0',true))
  assert.equal(reads,0)
  const next=await importStageModel(room,file,'Licensed',true)
  assert.equal(next.mesh?.license,'Licensed')
  assert.equal(next.model,'mesh')
  assert.equal(room.model,'none')
})
