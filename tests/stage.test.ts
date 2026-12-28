import {test} from 'vitest'
import assert from 'node:assert/strict'
import {newStage,setStage,keyStage,stageAt,validStage} from '../src/stage.ts'
import {fresh,editFrame} from '../src/project.ts'
import {readProject,projectBlob} from '../src/storage.ts'

test('a room starts camera-facing, keys animate props and camera but never rewrite drawings',async()=>{
  const room=newStage()
  assert.equal(room.plane.mode,'camera')
  const pose={...room.pose,turn:0}
  const a=keyStage(setStage(fresh(),room),pose)
  const b=editFrame(editFrame(a,'blank'),'blank')
  const c=keyStage(b,{...pose,camera:{...pose.camera,x:2},turn:90,leftArm:60,stretch:2})
  const p=await readProject(projectBlob(c.project))
  assert.deepEqual(p,c.project)
  const middle=stageAt(p,1)
  assert.equal(middle.camera.x,1)
  assert.equal(middle.leftArm,20)
  assert.equal(middle.turn,45)
  assert.equal(middle.stretch,1.5)
  assert.equal(p.frames[0].stageKey!.turn,0)
  assert.equal(validStage({...room,light:101}),false)
  assert.equal(validStage({...room,plane:{mode:'camera',depth:Infinity}}),false)
})

test('elbow and knee bends animate from straight legacy limbs and survive reopening',async()=>{
  const room=newStage()
  const first=keyStage(setStage(fresh(),room),room.pose)
  const last=editFrame(editFrame(first,'blank'),'blank')
  const bent={...room.pose,leftElbow:-90,rightElbow:130,leftKnee:45,rightKnee:-40}
  const project=await readProject(projectBlob(keyStage(last,bent).project))
  assert.deepEqual(stageAt(project,0),room.pose)
  const middle=stageAt(project,1)
  assert.deepEqual([middle.leftElbow,middle.rightElbow,middle.leftKnee,middle.rightKnee],[-45,65,22.5,-20])
  assert.deepEqual(stageAt(project,2),bent)
  assert.equal(validStage({...room,pose:{...bent,leftKnee:181}}),false)
  assert.equal(validStage({...room,pose:{...bent,rightElbow:NaN}}),false)
  assert.equal(keyStage(last,{...bent,leftElbow:-181}),last)
})
