import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {parseMesh,validMesh} from '../src/mesh.ts'

const corners='v 2 3 7\nv 6 3 7\nv 6 5 7\nv 2 5 7\n'
test('OBJ normalizes the model, keeps attribution and resolves absolute and relative indices',()=>{
  const mesh=parseMesh('mtllib ignored.mtl\n'+corners+'f 1/4/2 2//2 3 4 # front\nf -1 -2 -4','Cube.obj','Original')
  assert.deepEqual(mesh.vertices,[{x:-1,y:-.5,z:0},{x:1,y:-.5,z:0},{x:1,y:.5,z:0},{x:-1,y:.5,z:0}])
  assert.deepEqual(mesh.faces,[[0,1,2,3],[3,2,0]])
  assert.equal(mesh.name,'Cube.obj')
  assert.equal(mesh.license,'Original')
  assert.equal(validMesh(JSON.parse(JSON.stringify(mesh))),true)
})
test('OBJ import validates license, geometry limits and untrusted saved models',()=>{
  const body=corners+'f 1 2 3'
  for(const license of ['','None','unverified'])assert.throws(()=>parseMesh(body,'a.obj',license))
  for(const text of [corners,corners+'f 1 2 5',corners+'f -6 1 2',corners+'f 0 1 2',corners+'v 2 NaN 2\nf 1 2 3',
      'v 0 0 0\n'.repeat(4097),'a'.repeat(2097153)])assert.throws(()=>parseMesh(text,'a.obj','CC0'))
  const mesh=parseMesh(body,'a.obj','Licensed')
  for(const broken of [null,{...mesh,license:''},{...mesh,faces:[[0,1,4]]},{...mesh,faces:[[0,1,1.2]]},
      {...mesh,vertices:[...mesh.vertices,{x:Infinity,y:0,z:0}]}])assert.equal(validMesh(broken),false)
})

import {newStage} from '../src/stage.ts'
import {meshPose,faceLight} from '../src/models.ts'
test('box and imported geometry use the same object-space transforms as drawing planes',()=>{
  const stage=newStage()
  assert.equal(meshPose(stage,stage.pose,false),undefined)
  stage.model='box'
  const pose={...stage.pose,turn:90,scale:2,stretch:.5}
  const box=meshPose(stage,pose,false)!
  assert.equal(box.faces.length,6)
  assert.equal(box.vertices[0].y,pose.object.y-1)
  assert.ok(Math.abs(box.vertices[0].x-pose.object.x+2)<1e-6)
  assert.ok(Math.abs(box.vertices[0].z-pose.object.z-2)<1e-6)
  stage.model='pyramid'
  assert.equal(meshPose(stage,pose,false)!.faces.length,5)
  stage.model='mesh'
  stage.mesh=parseMesh(corners+'f 1 2 3 4','sample.obj','Original')
  const placed=meshPose(stage,pose,false)!
  assert.equal(placed.faces.length,1)
  assert.deepEqual(stage.mesh.vertices[0],{x:-1,y:-.5,z:0})
  const [a,b,c]=placed.vertices
  assert.equal(faceLight(a,b,c,pose,70),faceLight(a,c,b,pose,70))
  assert.ok(faceLight(a,b,c,pose,80)>faceLight(a,b,c,pose,10))
})

import {poseJoints} from '../src/models.ts'
test('doll limbs pivot about fixed joints and retain length independent of the camera',()=>{
  const {pose}=newStage()
  const first=poseJoints({...pose,leftArm:0,rightLeg:0})
  const next=poseJoints({...pose,leftArm:90,rightLeg:0,yaw:34})
  assert.equal(first.limbs[2].root.x,first.limbs[2].end.x)
  assert.equal(next.limbs[2].root.y,next.limbs[2].end.y)
  assert.deepEqual(next.limbs[2].root,first.limbs[2].root)
  assert.deepEqual(next.limbs[1],first.limbs[1])
  assert.ok(Math.abs(first.limbs[1].end.y-.09)<.0001)
})
