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

import {newStage,type Vec3} from '../src/stage.ts'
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

import {figureMesh,limbLengths,boneLengths} from '../src/mannequin.ts'

test('relative bends change only the knee or elbow descendant and preserve limb lengths',()=>{
  const {pose}=newStage()
  const base=poseJoints({...pose,leftArm:0,rightLeg:0})
  const bent=poseJoints({...pose,leftArm:0,rightLeg:0,leftElbow:90,rightKnee:-90})
  assert.deepEqual(bent.limbs[0],base.limbs[0])
  assert.deepEqual(bent.limbs[3],base.limbs[3])
  for(const i of [1,2]){
    const {mid,end,arm}=bent.limbs[i]
    assert.deepEqual(mid,base.limbs[i].mid)
    assert.equal(end.y,mid.y)
    const lower=(arm?limbLengths.arm:limbLengths.leg)[1]
    assert.ok(Math.abs(end.x-mid.x-(arm?lower:-lower))<1e-8)
  }
})

test('pose mesh has depth, bounded topology and finite smooth light at both detail levels',()=>{
  const {pose}=newStage()
  const joints=poseJoints({...pose,rightElbow:-80,leftKnee:60})
  const normal=figureMesh(joints,false),low=figureMesh(joints,true)
  assert.ok(low.indices.length<normal.indices.length)
  for(const {vertices,indices} of [normal,low]){
    assert.ok(indices.length%3===0&&indices.length<=5000*3)
    assert.ok(indices.every(i=>Number.isInteger(i)&&i>=0&&i<vertices.length))
    assert.ok(vertices.every(v=>[v.x,v.y,v.z,v.shade].every(Number.isFinite)))
    assert.ok(vertices.some(v=>v.z>pose.doll.z+.1))
    assert.ok(vertices.some(v=>v.z<pose.doll.z-.1))
    assert.ok(vertices.some(v=>v.shade>.8))
  }
})

const distance3=(a:Vec3,b:Vec3)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const almost=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-10,actual+' != '+expected)

test('old poses keep their precise wrist and ankle positions until depth is edited',()=>{
  const pose={...newStage().pose,leftArm:31,rightLeg:-36,leftElbow:-54,rightKnee:71}
  const joints=poseJoints(pose)
  for(const [i,heading,bend] of [[1,-36,71],[2,31,-54]]){
    const {root,mid,end,arm}=joints.limbs[i]
    const a=heading*Math.PI/180,b=(heading+bend)*Math.PI/180
    const upper=arm?.37:.49,lower=arm?.33:.46
    assert.deepEqual(mid,{x:root.x+upper*Math.sin(a),y:root.y-upper*Math.cos(a),z:root.z-(arm?.04:.035)})
    assert.deepEqual(end,{x:mid.x+lower*Math.sin(b),y:mid.y-lower*Math.cos(b),z:root.z-(arm?.08:0)})
    const [first,second]=boneLengths(arm)
    almost(distance3(root,mid),first)
    almost(distance3(mid,end),second)
  }
  const flat=poseJoints({...pose,depthAngles:{leftArm:0,leftElbow:0}}).limbs[2]
  assert.equal(flat.mid.z,flat.root.z)
  assert.equal(flat.end.z,flat.root.z)
})

test('all eight segments have independent inclinations and retain 3D lengths at the poles',()=>{
  const pose={...newStage().pose,leftElbow:85,rightKnee:-125}
  const depthAngles={leftLeg:90,leftKnee:-90,rightLeg:45,rightKnee:37,leftArm:-90,leftElbow:90,rightArm:12,rightElbow:-43}
  const joints=poseJoints({...pose,depthAngles})
  const angles=[[90,-90],[45,37],[-90,90],[12,-43]]
  for(const [i,{arm,mid,end,root}] of joints.limbs.entries()){
    const [upper,lower]=boneLengths(arm)
    almost(distance3(root,mid),upper)
    almost(distance3(mid,end),lower)
    almost(mid.z-root.z,upper*Math.sin(angles[i][0]*Math.PI/180))
    almost(end.z-mid.z,lower*Math.sin(angles[i][1]*Math.PI/180))
  }
  const partial=poseJoints({...pose,depthAngles:{leftArm:-90}}).limbs[2]
  almost(partial.end.z-partial.mid.z,-.04)
  for(const low of [false,true]){
    const mesh=figureMesh(joints,low)
    for(const v of mesh.vertices){
      assert.ok([v.x,v.y,v.z,v.shade].every(Number.isFinite))
      almost(Math.hypot(v.nx,v.ny,v.nz),1)
    }
  }
})

test('body yaw rotates every profile and normal rigidly about the base',()=>{
  const pose={...newStage().pose,depthAngles:{rightArm:90,leftLeg:37},headTilt:16}
  const original=figureMesh(poseJoints(pose),false)
  const turned=figureMesh(poseJoints({...pose,bodyTurn:90}),false)
  const base=pose.doll
  for(const [i,v] of turned.vertices.entries()){
    const before=original.vertices[i]
    almost(v.x,base.x+before.z-base.z)
    almost(v.y,before.y)
    almost(v.z,base.z-before.x+base.x)
    almost(v.nx,before.nz)
    almost(v.ny,before.ny)
    almost(v.nz,-before.nx)
  }
})

test('head yaw is relative to the body and a positive tilt lifts the face without moving arms',()=>{
  const pose={...newStage().pose,bodyTurn:50}
  const straight=poseJoints(pose)
  const nod=poseJoints({...pose,headTurn:-50,headTilt:30})
  assert.deepEqual(nod.limbs,straight.limbs)
  assert.deepEqual(nod.neck,straight.neck)
  almost(nod.face.back.x,0)
  almost(-nod.face.back.y,.5)
  almost(-nod.face.back.z,-Math.cos(Math.PI/6))
  const headVertices=figureMesh(nod,false).vertices.filter(v=>distance3(v,nod.head)<.17)
  const forward=(v:Vec3)=>.5*(v.y-nod.head.y)-Math.cos(Math.PI/6)*(v.z-nod.head.z)
  const nose=headVertices.reduce((best,v)=>forward(v)>forward(best)?v:best)
  assert.ok(nose.y>nod.head.y&&nose.z<nod.head.z)
})
