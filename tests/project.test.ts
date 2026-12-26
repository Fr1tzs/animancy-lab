import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {fresh,History,editFrame,editLayer,frameAt,changeCel} from '../src/project.ts'
import {parseProject} from '../src/storage.ts'
import {packPixels,unpackPixels,shiftRect,positionPatch} from '../src/selection.ts'
import {inkToHSV,inkToHex} from '../src/colors.ts'
import {onionFrames} from '../src/onion.ts'

test('onion skin fades by thumbnail distance, independently on both sides',()=>{
  const range={enabled:true,before:3,after:1}
  const samples=onionFrames(range,4,8)
  assert.deepEqual(samples.map(s=>s.index),[1,2,3,5])
  assert.deepEqual(samples.map(s=>s.side),['before','before','before','after'])
  assert.ok(samples[0].opacity<samples[1].opacity && samples[1].opacity<samples[2].opacity)
  assert.equal(samples[2].opacity,samples[3].opacity)
})
test('onion skin clips at the ends without losing settings and allows either side off',()=>{
  const range={enabled:true,before:2,after:0}
  assert.deepEqual(onionFrames(range,0,5),[])
  assert.deepEqual(onionFrames(range,4,5).map(s=>s.index),[2,3])
  assert.deepEqual(onionFrames({...range,before:0,after:4},3,5).map(s=>s.index),[4])
  assert.deepEqual(onionFrames({...range,enabled:false},4,5),[])
  assert.equal(onionFrames({enabled:true,before:20,after:20},30,60).length,20)
})

test('editing a color preserves exact hex values and the hue of neutral colors',()=>{
  for(const hex of ['#000000','#ffffff','#888888','#121212','#234abc','#fc01d2','#01fa49']){
    const color=inkToHSV(hex,217)
    assert.equal(inkToHex(color),hex)
    if(color.saturation===0)assert.equal(color.hue,217)
  }
})
test('the hue strip matches the primary colors and wraps at 360',()=>{
  const colors=[0,120,240,360].map(hue=>inkToHex({hue,saturation:1,brightness:1}))
  assert.deepEqual(colors,['#ff0000','#00ff00','#0000ff','#ff0000'])
})

const stroke={points:[{x:5,y:6,time:8,pressure:.4,tiltX:0,tiltY:0}],size:5,color:'#333333',opacity:.5,erase:false}
const ink=()=>changeCel(fresh(),()=>[stroke])
test('undo and redo include pressure',()=>{
  const h=new History()
  h.commit(ink());h.undo();assert.deepEqual(h.current,fresh());h.redo();assert.deepEqual(h.current,ink())
})
test('new edit invalidates redo',()=>{
  const h=new History();h.commit(ink());h.undo();h.commit(editFrame(h.current,'blank'));assert.equal(h.future.length,0)
})
test('editing a copy leaves original cel intact',()=>{
  const s=changeCel(editFrame(ink(),'copy'),()=>[])
  assert.deepEqual(s.project.frames.map(f=>f.cels[0].length),[1,0])
})
test('frame reorder moves drawing',()=>{
  const s=editFrame(editFrame(ink(),'blank'),'left')
  assert.deepEqual(s.project.frames[1].cels[0],[stroke])
})
test('layer deletion is reversible across all frames',()=>{
  const h=new History()
  h.commit(editLayer(editFrame(ink(),'copy'),'add'))
  const before=h.current
  h.commit(editLayer({...before,layer:0},'delete'));h.undo()
  assert.deepEqual(h.current.project,before.project)
})
test('last frame and layer remain',()=>{
  assert.deepEqual(editFrame(fresh(),'delete'),fresh());assert.deepEqual(editLayer(fresh(),'delete'),fresh())
})
test('holds and FPS determine playback without changing drawings',()=>{
  const p=editFrame(editFrame(ink(),'hold',2),'blank').project
  assert.equal(frameAt(p,100),0);assert.equal(frameAt(p,170),1);assert.equal(frameAt(p,250),0)
  assert.equal(frameAt({...p,fps:24},100),1);assert.deepEqual(p.frames[0].cels[0],[stroke])
})
test('save and reopen',()=>{
  const p=editLayer(ink(),'add').project
  assert.deepEqual(parseProject(JSON.stringify(p)),p)
})
test('reject corrupt data and unknown formats',()=>{
  for(const bad of [{formatVersion:3},{frames:[]},{fps:0},{layers:[]},{frames:[{hold:1,cels:[[{}]]}]}])
    assert.throws(()=>parseProject(JSON.stringify({...fresh().project,...bad})))
})
const patch={kind:'patch' as const,x:3,y:7,w:2,h:1,runs:[2,0xff000080]}
test('preserve alpha and repeated pixels',()=>{
  const a=new Uint8ClampedArray([255,0,0,128,255,0,0,128,0,0,0,0])
  const b=new Uint8ClampedArray(a.length)
  const runs=packPixels(a)
  assert.deepEqual(runs,[...patch.runs,1,0])
  unpackPixels(runs,b);assert.deepEqual(a,b)
})
test('paste on another frame, move and undo without affecting original',()=>{
  const h=new History(),s=editFrame(ink(),'blank')
  h.commit(positionPatch(s,patch,patch,'paste'))
  const r=shiftRect(patch,-40,4000)
  h.commit(positionPatch(h.current,patch,r,'reposition'))
  assert.equal(h.current.project.frames[1].cels[0].length,1)
  assert.deepEqual(r,{x:0,y:1079,w:2,h:1})
  assert.deepEqual(h.current.project.frames[0],ink().project.frames[0])
  h.undo();assert.deepEqual(h.current.project.frames[1].cels[0],[patch])
})
test('older drawings open, moved regions round trip and corrupt patches fail',()=>{
  const old=ink().project
  assert.equal(parseProject(JSON.stringify(old)).formatVersion,1)
  const p=positionPatch(ink(),patch,shiftRect(patch,10,0),'move').project
  assert.equal(p.formatVersion,2);assert.deepEqual(parseProject(JSON.stringify(p)),p)
  const malformed={...p,frames:[{hold:1,cels:[[{...patch,runs:[9000,0]}]]}]}
  assert.throws(()=>parseProject(JSON.stringify(malformed)))
  assert.throws(()=>parseProject(JSON.stringify({...p,formatVersion:1})))
})
