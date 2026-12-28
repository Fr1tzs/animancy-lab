import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {changeCel,editLayer,fresh,History} from '../src/project.ts'
import {readProject,projectBlob} from '../src/storage.ts'
import {compositionPlan,needsComposition} from '../src/compositing.ts'

test('Clip Below uses the immediately preceding layer and survives an editable save',async()=>{
  const base=editLayer(editLayer(fresh(),'add'),'add')
  const layers=base.project.layers.map((l,i)=>({...l,clipBelow:i===2,visible:i!==1}))
  const plan=compositionPlan(layers)
  assert.ok(needsComposition(layers))
  assert.equal(plan[0].saveMask,false)
  assert.equal(plan[1].saveMask,true)
  assert.equal(plan[2].visible,false)
  assert.equal(compositionPlan([{...layers[2]}])[0].visible,false)
  assert.equal(compositionPlan(layers.map(l=>({...l,visible:true})))[2].visible,true)
  const project={...base.project,layers}
  assert.deepEqual(await readProject(projectBlob(project)),project)
})

test('Normal layers use the fast path and blended layers keep their mode in the archive',async()=>{
  const {project}=fresh()
  assert.equal(needsComposition(project.layers),false)
  for(const blend of ['normal','screen','multiply','overlay'] as const){
    const layers=[{...project.layers[0],blend}]
    assert.equal(needsComposition(layers),blend!=='normal')
    assert.equal(compositionPlan(layers)[0].mode,blend==='normal'?'source-over':blend)
    assert.deepEqual((await readProject(projectBlob({...project,layers}))).layers,layers)
  }
})

import {alphaEdit} from '../src/compositing.ts'

test('Locked alpha records source-atop pigment only and rejects destructive operations',async()=>{
  const initial=fresh()
  initial.project.layers[0].alphaLock=true
  const stroke={color:'#0077ff',points:[{x:30,y:40,pressure:1,tiltX:0,tiltY:0,time:1}],size:24,opacity:.5,erase:false}
  const base=changeCel(initial,()=>[stroke])
  assert.equal(alphaEdit(initial,base),initial)
  const patch={kind:'patch' as const,x:2,y:2,w:1,h:1,runs:[1,0xff8844ff],behind:true}
  const after=changeCel(base,cel=>[...cel,{...stroke,behind:true},patch])
  const locked=alphaEdit(base,after)
  const result=locked.project.frames[0].cels[0]
  assert.equal(result[0],stroke)
  assert.equal(result[1].atop,true)
  assert.equal(result[2].atop,true)
  assert.equal(result[2].behind,undefined)
  assert.equal(after.project.frames[0].cels[0][1].atop,undefined)
  const history=new History()
  history.current=base
  history.commit(locked);history.undo()
  assert.equal(history.current,base)
  history.redo()
  assert.deepEqual(await readProject(projectBlob(history.current.project)),locked.project)
  assert.equal(alphaEdit(base,changeCel(base,()=>[])),base)
  assert.equal(alphaEdit(base,changeCel(base,cel=>[...cel,{...stroke,erase:true}])),base)
  assert.equal(alphaEdit(base,changeCel(base,cel=>[...cel,{kind:'patch',x:0,y:0,w:1,h:1}])),base)
})
test('Alpha lock applies to newly extended drawings without mutating their source',()=>{
  const locked=fresh()
  locked.project.layers[0].alphaLock=true
  const patch={kind:'patch' as const,x:2,y:2,w:1,h:1,runs:[1,0xff8844ff]}
  const base=changeCel(locked,()=>[patch])
  const animated=changeCel(base,cel=>[...cel,patch])
  animated.project.frames.push(animated.project.frames[0])
  const result=alphaEdit(base,animated)
  assert.equal(result.project.frames[1].cels[0][1].atop,true)
  assert.equal(base.project.frames[0].cels[0].length,1)
})
