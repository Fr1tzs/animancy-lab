import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {newStage,type StagePose,type Plane} from '../src/stage.ts'
import {createProjector,pointAtDepth,pointAtZ,projectPoint,planePoint,unprojectPlane} from '../src/space.ts'

function roundTrip(plane:Plane,pose:StagePose){
  const w=1920,h=1080
  for(const sample of [{x:0,y:0},{x:w,y:h},{x:960,y:540},{x:345.5,y:463.7}]){
    const pos=planePoint(sample,plane,pose,w,h)
    const screen=projectPoint(pos,pose,w,h)
    const back=unprojectPlane(screen,plane,pose,w,h)
    assert.ok(back)
    assert.ok(Math.hypot(sample.x-back.x,sample.y-back.y)<1e-6)
    if(plane.mode==='camera'&&!plane.depth)assert.ok(Math.hypot(screen.x-sample.x,screen.y-sample.y)<1e-6)
  }
}

test('Room prototype aligns camera-facing ink and pen input at every tested camera angle',()=>{
  const {plane,pose}=newStage()
  assert.deepEqual(planePoint({x:480,y:270},plane,pose,960,540),{x:0,y:2,z:0})
  for(const yaw of [-180,-90,-40,0,40,90,180])for(const pitch of [-80,-25,0,25,80])for(const depth of [-2,0,2]){
    roundTrip({...plane,depth},{...pose,yaw,pitch,camera:{x:-2,y:4,z:-8}})
  }
})

test('World plane stays fixed as the camera moves, while object plane tracks its front face',()=>{
  const {pose}=newStage(),pt={x:480,y:270}
  const world={mode:'world' as const,depth:.5},object={mode:'object' as const,depth:0}
  const changed={...pose,camera:{x:1,y:3,z:-8},object:{x:2,y:3,z:4},yaw:15,pitch:-4,scale:2,stretch:1.5,turn:90}
  assert.deepEqual(planePoint(pt,world,changed,960,540),planePoint(pt,world,pose,960,540))
  assert.deepEqual(planePoint(pt,object,changed,960,540),{x:0,y:3,z:4})
  for(const plane of [world,object])roundTrip(plane,{...changed,turn:20})
})
test('Ignore rays parallel to or pointing away from the plane',()=>{
  const {pose}=newStage(),pt={x:480,y:270},object={mode:'object' as const,depth:0}
  assert.equal(unprojectPlane(pt,object,{...pose,turn:90},960,540),undefined)
  assert.equal(unprojectPlane(pt,object,{...pose,object:{x:0,y:2,z:-2},scale:3,camera:{x:0,y:2,z:-4}},960,540),undefined)
})

test('view-depth dragging inverts perspective from the side, behind and overhead',()=>{
  const w=1360,h=800
  const {pose}=newStage()
  for(const yaw of [-180,-90,0,90,180])for(const pitch of [-80,0,80]){
    const camera={...pose,yaw,pitch,camera:{x:2,y:3.7,z:5.6}}
    const project=createProjector(camera,w,h)
    for(const depth of [.1,1.5,8]){
      const pt={x:115.5,y:541.125}
      const world=pointAtDepth(pt,camera,depth,w,h)
      const back=project(world)
      assert.deepEqual(back,projectPoint(world,camera,w,h))
      assert.ok(Math.hypot(pt.x-back.x,pt.y-back.y,depth-back.depth)<1e-8)
    }
    if(Math.abs(yaw)===90)assert.equal(pointAtZ({x:w/2,y:h/2},camera,2,w,h),undefined)
  }
})
