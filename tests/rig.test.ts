import {test} from 'vitest'
import assert from 'node:assert/strict'
import {newStage,validPose} from '../src/stage.ts'
import {projectPoint} from '../src/space.ts'
import {poseJoints} from '../src/models.ts'
import {rigLayout,dragRig,type RigDrag} from '../src/rig.ts'

const width=1920,height=1080
const room=newStage()
room.dollVisible=true
room.model='box'
const pose={...room.pose,yaw:9,pitch:-4}

test('move under a tilted camera preserves pick offset and depth',()=>{
  const layout=rigLayout(room,pose,'object',width,height,.5)
  const start=layout.center
  const drag:RigDrag={mode:'object',pose,handle:'move',start,center:start,width,height}
  assert(layout.hit(start))
  assert(!layout.hit({x:-1,y:0}))
  assert.equal(dragRig(drag,start),pose)
  const target={x:start.x-121,y:start.y+44}
  const next=dragRig(drag,target)
  const screen=projectPoint(next.object,pose,width,height)
  assert(Math.hypot(screen.x-target.x,screen.y-target.y)<1e-6)
  assert.equal(next.object.z,pose.object.z)
  assert.deepEqual(next.doll,pose.doll)
})

test('every projected grip produces valid values at extreme drag distances',()=>{
  for(const mode of ['doll','object'] as const){
    const {center,handles}=rigLayout(room,pose,mode,width,height,.45)
    assert.equal(handles.length,mode==='object'?4:9)
    for(const start of handles){
      const drag={mode,pose,handle:start.id,start,center,width,height}
      for(const distance of [-10000,5000]){
        const end={x:start.x+distance,y:start.y+distance}
        const next=dragRig(drag,end)
        assert(validPose(next))
        assert.notDeepEqual(next,pose)
      }
    }
  }
})

test('wrists and ankles reach the pointer without altering bone lengths or unrelated limbs',()=>{
  const {center,handles}=rigLayout(room,pose,'doll',width,height,.5)
  const ids=['leftAnkle','rightAnkle','leftWrist','rightWrist']
  for(const [i,limb] of poseJoints(pose).limbs.entries()){
    const handle=ids[i]
    const start=handles.find(h=>h.id===handle)!
    const target=projectPoint({...limb.end,x:limb.root.x+.24,y:limb.root.y-.35},pose,width,height)
    const next=dragRig({mode:'doll',pose,handle,start,center,width,height},target)
    const actual=poseJoints(next).limbs[i]
    const point=projectPoint(actual.end,pose,width,height)
    assert(Math.hypot(point.x-target.x,point.y-target.y)<1e-6,handle)
    assert.deepEqual(actual.root,limb.root)
    assert.deepEqual(poseJoints(next).limbs[i^1],poseJoints(pose).limbs[i^1])
  }
})
