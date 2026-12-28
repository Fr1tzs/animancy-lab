import {test} from 'vitest'
import assert from 'node:assert/strict'
import {newStage,validPose,frameDoll,orbitDoll} from '../src/stage.ts'
import {cameraAxes,dot3D,offset3D,projectPoint} from '../src/space.ts'
import {boneLengths} from '../src/mannequin.ts'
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

test('depth gestures move toward or away from the eye, including behind the doll',()=>{
  const initial=frameDoll({...room.pose,bodyTurn:35,leftElbow:85})
  for(const yaw of [0,90,-90,180]){
    const p=orbitDoll(initial,yaw,0)
    const layout=rigLayout(room,p,'doll',width,height,.5)
    const start=layout.handles.find(k=>k.id==='leftWrist')!
    const drag:RigDrag={pose:p,mode:'doll',handle:start.id,depthDrag:true,start,
      center:layout.center,width,height}
    assert.equal(dragRig(drag,{x:start.x+50,y:start.y}),p)
    const finger=poseJoints(p).limbs[2].end
    for(const dy of [30,-30]){
      const after=dragRig(drag,{x:start.x,y:start.y+dy})
      const delta=offset3D(poseJoints(after).limbs[2].end,finger,-1)
      const {forward,right,up}=cameraAxes(p.yaw,p.pitch)
      assert(Math.abs(dot3D(delta,forward)+dy*3/height)<1e-6)
      assert(Math.abs(dot3D(delta,right))<1e-6&&Math.abs(dot3D(delta,up))<1e-6)
      assert.deepEqual(after.camera,p.camera)
    }
  }
})

test('orbiting and then posing preserves reach, including motion near the poles',()=>{
  const initial=frameDoll({...room.pose,bodyTurn:62,leftKnee:-90,rightArm:124,rightElbow:-87})
  for(const yaw of [0,90,-90,135,180])for(const pitch of [-80,0,80]){
    const p=orbitDoll(initial,yaw,pitch)
    const {handles,center}=rigLayout(room,p,'doll',width,height,.5)
    for(const start of handles.filter(k=>!k.label))for(const depthDrag of [true,false]){
      const drag:RigDrag={pose:p,mode:'doll',handle:start.id,depthDrag,start,center,width,height}
      const q=dragRig(drag,{x:start.x-110,y:start.y+170})
      assert(validPose(q),start.id)
      for(const {root,mid,end,arm} of poseJoints(q).limbs){
        const lengths=boneLengths(arm)
        for(const [a,b,expected] of [[root,mid,lengths[0]],[mid,end,lengths[1]]] as const){
          assert(Math.abs(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)-expected)<1e-7)
        }
      }
    }
  }
})

test('side-view body drag follows the viewport and camera drag leaves the pose intact',()=>{
  const pose=frameDoll(room.pose)
  const start={x:width*.1,y:height*.2}
  const base:RigDrag={pose,mode:'doll',start,center:start,handle:'orbit',width,height}
  const side=dragRig(base,{x:start.x+width*.25,y:start.y})
  assert.equal(side.yaw,90)
  assert.deepEqual(poseJoints(side),poseJoints(pose))
  const shifted=dragRig({...base,pose:side,handle:'move'},{x:start.x+60,y:start.y-40})
  assert(shifted.doll.y>side.doll.y&&shifted.doll.z<side.doll.z)
  assert(Math.abs(shifted.doll.x-side.doll.x)<1e-8)
  const turned=dragRig({...base,pose:shifted,handle:'head'},{x:start.x-90,y:start.y-30})
  assert(turned.headTurn!>0&&turned.headTilt!>0)
  assert.deepEqual(turned.doll,shifted.doll)
  assert.deepEqual(poseJoints(shifted).limbs,poseJoints(turned).limbs)
})
