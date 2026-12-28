import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {fresh,History,changeCel} from '../src/project.ts'
import {editBrushPreset,validBrushes} from '../src/brushMaker.ts'

const brush={name:'Deep blue',size:20,style:'ink' as const,opacity:65,color:'#105fbd'}
test('Brush names are unique, bounded and settings can be saved, edited, deleted then restored',()=>{
  assert.equal(validBrushes([brush]),true)
  for(const invalid of [null,[brush,{...brush,name:'deep blue'}],...[{size:121},{name:' '},{opacity:0},{color:'#fff'},{style:'brush'}].map(p=>[{...brush,...p}])]){
    assert.equal(validBrushes(invalid),false)
  }
  const history=new History()
  history.commit(editBrushPreset(history.current,0,brush))
  const changed=editBrushPreset(history.current,0,{...brush,size:8})
  assert.equal(changed.project.brushes![0].size,8)
  history.commit(editBrushPreset(changed,0))
  assert.deepEqual(history.current.project.brushes,[])
  history.undo();assert.deepEqual(history.current.project.brushes,[brush])
  history.undo();assert.deepEqual(history.current,fresh())
})

import {brushTargets,swapBrush} from '../src/brushMaker.ts'
test('Live brush swaps keep paths, layer order and pressure, and remove stale nib geometry',()=>{
  const line={color:'#000000',size:4,opacity:.41,erase:false,clip:[{x:0,y:0,w:50,h:100}],
    points:[{x:20,y:50,time:1,pressure:.7,tiltX:12,tiltY:0}]}
  const base=changeCel(fresh(),()=>[line,{kind:'patch',x:50,y:50,w:1,h:1},{...line,erase:true},line])
  assert.deepEqual(brushTargets(base),[0,3])
  assert.equal(swapBrush(base,2,brush),base)
  const marker=swapBrush(base,3,{...brush,style:'marker'})
  const marks=marker.project.frames[0].cels[0]
  assert.equal(marks[0],line)
  const swapped=marks[3]
  assert.ok(!('kind' in swapped))
  assert.equal(swapped.points,line.points)
  assert.equal(swapped.clip,line.clip)
  assert.equal(swapped.nib!.aspect,.48)
  assert.equal(swapped.size,35)
  assert.equal(swapped.opacity,.26)
  const round=swapBrush(marker,3,{...brush,style:'round'})
  assert.equal('nib' in round.project.frames[0].cels[0][3],false)
  base.project.layers[0].locked=true
  assert.equal(swapBrush(base,3,brush),base)
})

import {projectBlob,readProject} from '../src/storage.ts'
test('Named brushes round-trip with project artwork and invalid presets fail before opening',async()=>{
  const state=editBrushPreset(fresh(),0,brush)
  const reopened=await readProject(projectBlob(state.project))
  assert.deepEqual(reopened.brushes,[brush])
  await assert.rejects(readProject(projectBlob({...state.project,brushes:[{...brush,opacity:101}]})))
})
