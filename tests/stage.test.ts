import {test} from 'vitest'
import assert from 'node:assert/strict'
import {newStage,setStage,keyStage,stageAt,validStage,validPose,defaultInclination,orbitDoll,frameDoll,type StagePose} from '../src/stage.ts'
import {projectPoint} from '../src/space.ts'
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

function projectedTarget(pose:StagePose){
  const {x,y,z}=pose.doll
  return projectPoint({x,y:y+1.1,z},pose,1920,1080)
}

function close(actual:number,expected:number){
  assert.ok(Math.abs(actual-expected)<1e-8,actual+' != '+expected)
}

function keyedPair(a:StagePose,b:StagePose){
  const first=keyStage(setStage(fresh(),newStage()),a)
  return keyStage(editFrame(editFrame(first,'blank'),'blank'),b).project
}

test('orbit keeps an off-centre pivot steady through a full turn and clamps elevation',()=>{
  const {pose}=newStage()
  const initial=projectedTarget(pose)
  assert.equal(orbitDoll(pose,0,0),pose)
  let current=pose
  for(let i=1;i<=36;i++){
    current=orbitDoll(current,10,0)
    assert.ok(validPose(current)&&current.orbit)
    const point=projectedTarget(current)
    close(point.x,initial.x);close(point.y,initial.y);close(point.depth,initial.depth)
    if(i===18)assert.ok(current.camera.z>current.doll.z)
  }
  close(current.camera.x,pose.camera.x);close(current.camera.z,pose.camera.z)
  const top=orbitDoll(current,135,-150)
  assert.equal(top.pitch,-80)
  assert.ok(top.camera.y>top.doll.y)
  close(projectedTarget(top).x,initial.x);close(projectedTarget(top).y,initial.y)
  const centered=frameDoll(top)
  const point=projectedTarget(centered)
  close(point.x,960);close(point.y,540);close(point.depth,5.4)
  assert.equal(centered.yaw,top.yaw)
  assert.equal(centered.pitch,top.pitch)
  assert.equal(orbitDoll(top,0,360).pitch,80)
})

test('keyed half orbits preserve direction and depth as the doll moves',()=>{
  const {pose}=newStage()
  for(const half of [-180,180]){
    const behind=orbitDoll(pose,half,-40)
    const moved={...behind,doll:{...behind.doll,x:1},camera:{...behind.camera,x:behind.camera.x+1-pose.doll.x}}
    const middle=stageAt(keyedPair(pose,moved),1)
    assert.equal(middle.yaw,half/2)
    assert.equal(middle.pitch,-20)
    assert.equal(middle.orbit,true)
    const point=projectedTarget(middle),initial=projectedTarget(pose)
    close(point.x,initial.x);close(point.y,initial.y);close(point.depth,initial.depth)
  }
})

test('rotations use the shortest arc across the seam and respect signed half turns',()=>{
  const {pose}=newStage()
  const a={...pose,yaw:170,bodyTurn:-170,leftArm:160,rightElbow:0,turn:0}
  const b={...pose,yaw:-170,bodyTurn:170,leftArm:-160,rightElbow:-180,turn:180}
  const mid=stageAt(keyedPair(a,b),1)
  assert.deepEqual([mid.yaw,mid.bodyTurn,mid.leftArm,mid.rightElbow,mid.turn],[180,-180,180,-90,90])
  assert.ok(validPose(mid))
})

test('legacy prop turns and limb sweeps continue along their original path',async()=>{
  const {pose}=newStage()
  const a={...pose,leftArm:-150,turn:150,leftElbow:165}
  const b={...pose,leftArm:150,turn:-150,leftElbow:-165}
  const p=await readProject(projectBlob(keyedPair(a,b)))
  const mid=stageAt(p,1)
  assert.deepEqual([mid.leftArm,mid.turn,mid.leftElbow],[0,0,0])
  assert.deepEqual(stageAt(p,0),a)
})

test('new 3D pose fields save and animate from legacy inclinations without mutating keys',async()=>{
  const {pose}=newStage()
  const angles={leftArm:90,rightElbow:20,leftLeg:-90,rightKnee:-12}
  const edited={...orbitDoll(pose,179,-75),bodyTurn:120,headTurn:-90,headTilt:60,depthAngles:angles}
  const p=keyedPair(pose,edited)
  const reopened=await readProject(projectBlob(p))
  assert.deepEqual(reopened,p)
  const mid=stageAt(reopened,1)
  assert.deepEqual([mid.bodyTurn,mid.headTurn,mid.headTilt],[60,-45,30])
  close(mid.depthAngles!.leftArm!,(Math.atan2(-.04,.37)*180/Math.PI+90)/2)
  close(mid.depthAngles!.rightElbow!,(Math.atan2(-.04,.33)*180/Math.PI+20)/2)
  close(mid.depthAngles!.leftLeg!,(Math.atan2(-.035,.49)*180/Math.PI-90)/2)
  close(mid.depthAngles!.rightKnee!,(Math.atan2(.035,.46)*180/Math.PI-12)/2)
  assert.equal(mid.depthAngles!.rightArm,undefined)
  assert.equal(defaultInclination('rightArm'),defaultInclination('leftArm'))
  assert.ok(validPose(mid))
  assert.deepEqual(stageAt(reopened,0),pose)
  assert.deepEqual(stageAt(reopened,2),edited)
  const reversed=stageAt(keyedPair(edited,pose),1)
  for(const k of ['leftArm','rightElbow','leftLeg','rightKnee'] as const){
    close(reversed.depthAngles![k]!,mid.depthAngles![k]!)
  }
})

test('camera bounds survive extreme orbits and malformed key data is rejected',()=>{
  const {pose}=newStage()
  const extreme={...pose,camera:{x:-32,y:32,z:32},yaw:180,pitch:80,orbit:true}
  assert.ok(validPose(extreme))
  for(const yaw of [-160,-90,0,70,145]){
    const next=orbitDoll(extreme,yaw,-75)
    assert.ok(validPose(next))
    assert.ok(validPose(stageAt(keyedPair(extreme,next),1)))
  }
  for(const invalid of [
    {yaw:181},{pitch:-81},{camera:{x:33,y:0,z:0}},{orbit:1},{bodyTurn:181},{headTurn:91},{headTilt:-61},
    {depthAngles:null},{depthAngles:[]},{depthAngles:{neck:30}},{depthAngles:{leftArm:NaN}},{depthAngles:{rightKnee:-91}}
  ])assert.equal(validPose({...pose,...invalid} as StagePose),false)
})
