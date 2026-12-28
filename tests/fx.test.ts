import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {makeStump} from '../src/fxMath.ts'
import {brushTip} from '../src/strokes.ts'
import {History,fresh,changeCel} from '../src/project.ts'
import {projectBlob,readProject} from '../src/storage.ts'

const sample=(x:number,y:number)=>({x,y,time:0,pressure:1,tiltX:0,tiltY:0})
test('Blend carries nearby pigment, respects the mask and keeps its source intact',async()=>{
  const source=new Uint8ClampedArray(32*16*4)
  for(let y=0;y<16;y++)for(let x=0;x<16;x++)source.set([255,0,0,255],(32*y+x)*4)
  const before=source.slice()
  const mask=new Uint8Array(32*16)
  for(let i=0;i<mask.length;i++)if(i%32<22)mask[i]=1
  for(const style of ['round','ink','marker'] as const){
    const blend=makeStump(source,32,16,brushTip(style,12),1,mask)
    blend.move(sample(8,8))
    assert.equal(blend.patch(false),undefined)
    blend.move(sample(31,8))
    const patch=blend.patch(true)!
    assert.ok(patch&&patch.x>=16&&patch.x+patch.w<=22)
    assert.deepEqual(source,before)
    const history=new History()
    history.commit(changeCel(fresh(),()=>[patch]))
    history.undo();assert.deepEqual(history.current,fresh())
    history.redo()
    assert.deepEqual(await readProject(projectBlob(history.current.project)),history.current.project)
  }
})
test('Blend leaves clear pixels untouched without pigment',()=>{
  const blend=makeStump(new Uint8ClampedArray(100*4),10,10,{size:20},1)
  blend.move(sample(-1,0));blend.move(sample(8,8))
  assert.equal(blend.patch(true),undefined)
})

import {featherEraser,fxClip} from '../src/fxMath.ts'
test('Soft eraser accumulates to the requested opacity and preserves pressure, clips and undo',async()=>{
  const clip=fxClip(new Uint8Array([1,1,0,1,1,0,0,0,1]),3)
  assert.deepEqual(clip,[{x:0,y:0,w:2,h:2},{x:2,y:2,w:1,h:1}])
  const path=[sample(1,1),{...sample(2,2),pressure:.2}]
  for(const opacity of [.01,.61,1]){
    const marks=featherEraser(path,48,opacity,clip)
    const remain=marks.reduce((amount,line)=>amount*(1-line.opacity),1)
    assert.ok(Math.abs(remain-(1-opacity))<1e-6)
    assert.ok(marks[0].opacity<opacity)
    assert.ok(marks.every(mark=>mark.points===path&&mark.erase&&mark.clip===clip))
    const h=new History()
    h.commit(changeCel(h.current,()=>marks))
    h.undo();assert.deepEqual(h.current,fresh())
    h.redo();assert.deepEqual(await readProject(projectBlob(h.current.project)),h.current.project)
  }
})

import {animateMarks,magicStroke,pulseFill} from '../src/fxMath.ts'
import {editFrame} from '../src/project.ts'
test('Magic trails and living lines create independent drawings as one reversible edit',async()=>{
  const line={color:'#ff0000',points:Array.from({length:20},(_,i)=>sample(i,i)),size:10,erase:false,opacity:1}
  const second=editFrame(fresh(),'blank')
  const base={...changeCel(second,()=>[line]),frame:0}
  for(const kind of ['trail','living'] as const){
    const state=animateMarks(base,6,i=>magicStroke(line,kind,i/5))!
    assert.equal(state.project.frames.length,6)
    assert.equal(base.project.frames.length,2)
    assert.equal(state.project.frames[5].cels[0].length,2)
    assert.notDeepEqual(state.project.frames[0].cels[0][0],state.project.frames[2].cels[0][1])
    assert.deepEqual((await readProject(projectBlob(state.project))),state.project)
    const history=new History()
    history.current=base
    history.commit(state);history.undo()
    assert.equal(history.current,base)
  }
  assert.equal(animateMarks({...base,frame:999},4,()=>line),undefined)
})
test('Magic fill animates only connected pixels, preserving dense and compressed masks',async()=>{
  const shape={kind:'patch' as const,x:5,y:5,w:2,h:1}
  const dense={...shape,rgba:new Uint8ClampedArray([0,0,0,255,0,0,0,0])}
  const sparse={...shape,runs:[1,255,1,0]}
  for(const patch of [dense,sparse]){
    const state=animateMarks(fresh(),4,i=>pulseFill(patch,'#000000',i/4))!
    assert.equal(state.project.formatVersion,2)
    assert.deepEqual(state.project.frames[0].cels[0][0],patch)
    assert.notDeepEqual(state.project.frames[2].cels[0][0],patch)
    assert.deepEqual(await readProject(projectBlob(state.project)),state.project)
  }
  assert.equal(pulseFill(sparse,'#000000',.5).runs![3],0)
  assert.equal(pulseFill(dense,'#000000',.5).rgba![7],0)
})
