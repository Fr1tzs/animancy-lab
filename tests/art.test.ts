import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {fresh,changeCel,editFrame,History} from '../src/project.ts'
import {readProject,projectBlob} from '../src/storage.ts'
import {setCaption,hasCaption,captionAt,type CaptionPatch} from '../src/artGeometry.ts'

const label:CaptionPatch={kind:'patch',x:4,y:9,w:2,h:1,runs:[2,0x112233ff],
  caption:{words:'Hello',font:'serif',size:45,color:'#112233',balloon:true,left:0,top:0}}

test('caption recipes survive an editable save and replace in place with undo',async()=>{
  const history=new History()
  history.commit(setCaption(fresh(),label)!)
  const data=await readProject(projectBlob(history.current.project))
  const state={...history.current,project:data}
  const hit=captionAt(state,{x:5,y:9})
  assert.deepEqual(hit,label)
  const over=changeCel(state,cel=>[...cel,{kind:'patch',x:20,y:0,w:1,h:1}])
  const changed={...label,caption:{...label.caption,words:'Goodbye'}}
  history.commit(setCaption(over,changed,hit)!)
  assert.deepEqual(history.current.project.frames[0].cels[0],[changed,over.project.frames[0].cels[0][1]])
  history.undo()
  assert.deepEqual(captionAt(history.current,{x:4,y:9}),label)
  assert.equal(setCaption(fresh(),changed,label),undefined)
})
test('cleared and malformed text cannot be reopened for editing',()=>{
  const state=changeCel(fresh(),()=>[label,{kind:'patch',x:4,y:8,w:5,h:5}])
  assert.equal(captionAt(state,{x:4,y:9}),undefined)
  assert.equal(hasCaption({...label,caption:{...label.caption,font:'bad-font'}} as unknown as CaptionPatch),false)
  assert.equal(hasCaption({...label,caption:{...label.caption,size:0}} as CaptionPatch),false)
})

import {dragBounds,polygonPoints} from '../src/artGeometry.ts'
test('dragged shapes cover the outline margin in both directions and support 3–16 sides',()=>{
  const a={x:10,y:60},b={x:80,y:0}
  assert.deepEqual(dragBounds(a,b,3),{x:7,y:-3,w:76,h:66})
  assert.deepEqual(polygonPoints(a,b,7),polygonPoints(b,a,7))
  for(const sides of [2,3,7,16,100]){
    const points=polygonPoints(a,b,sides)
    assert.equal(points.length,Math.min(16,Math.max(3,sides)))
    assert.ok(points.every(p=>p.x>=10&&p.x<=80&&p.y>=0&&p.y<=60))
  }
})

import {stampBounds,inkBox} from '../src/artGeometry.ts'
test('a rotated stamp includes soft edges and capture ignores transparent margins',()=>{
  const rgba=new Uint8ClampedArray(5*3*4)
  assert.equal(inkBox(rgba,5),undefined)
  rgba[(1*5+1)*4+3]=1
  rgba[(2*5+3)*4+3]=255
  assert.deepEqual(inkBox(rgba,5),{x:1,y:1,w:3,h:2})
  const bounds=stampBounds({x:100,y:90},60,30,Math.PI/2)
  assert.equal(bounds.w,34)
  assert.equal(bounds.h,64)
  assert.equal(bounds.x,83)
})

import {stampSequence} from '../src/artGeometry.ts'
test('magic stamp speed, source holds, looping and undo preserve other artwork',async()=>{
  const state=changeCel(fresh(),()=>[label])
  const second={...label,x:200}
  const rate=state.project.fps
  const slow=stampSequence(state,[label,second],[1,2],rate,.5,false)!
  assert.equal(slow.project.frames.length,6)
  assert.ok(slow.project.frames.every(f=>f.cels[0][0]===label))
  assert.deepEqual(slow.project.frames.map(f=>f.cels[0][1]),[label,label,second,second,second,second])
  const looped=stampSequence(slow,[second,label],[1,1],rate,1,true)!
  assert.equal(looped.project.frames.length,6)
  assert.equal(looped.project.frames[4].cels[0][2],second)
  assert.equal(stampSequence(slow,[second],[1],rate,1,false)!.project.frames[4].cels[0].length,2)
  assert.deepEqual(await readProject(projectBlob(looped.project)),looped.project)
  const history=new History()
  history.commit(slow)
  history.commit(looped)
  history.undo()
  assert.equal(history.current,slow)
  const held=editFrame(state,'hold',3)
  assert.equal(stampSequence(held,[label,second],[1,2],rate,1,false)!.project.frames.length,1)
  assert.equal(stampSequence(state,[label],[1001],rate,1,false),undefined)
})
