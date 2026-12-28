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
  const p={...editFrame(editFrame(ink(),'hold',2),'blank').project,fps:12}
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

import {archiveProject,projectBlob,readProject} from '../src/storage.ts'
import {pixelPayload} from '../src/selection.ts'

test('v3 shares identical drawings and preserves independently editable strokes',async()=>{
  const s=editFrame(ink(),'copy')
  const {index,assets}=archiveProject(s.project)
  assert.equal(index.drawings.length,1)
  assert.equal(assets.length,1)
  const p=await readProject(projectBlob(s.project))
  assert.deepEqual(p,s.project)
  assert.equal(p.frames[0].cels[0],p.frames[1].cels[0])
  const changed=changeCel({...s,project:p},()=>[])
  assert.equal(changed.project.frames[0].cels[0].length,1)
  assert.throws(()=>parseProject(JSON.stringify({...index,assets,drawings:[[42]]})))
})
test('dense edits use shared binary chunks, preserve alpha and reject truncation',async()=>{
  const bytes=Uint8ClampedArray.from({length:4096},(_,i)=>i%251)
  const op={...pixelPayload(bytes),kind:'patch' as const,w:32,h:32,x:0,y:0}
  assert.equal(op.rgba,bytes)
  const p=changeCel(fresh(),()=>[op,{...op,x:32}]).project
  const blob=projectBlob(p)
  assert(blob.size<bytes.length+1000)
  assert.deepEqual(await readProject(blob),p)
  await assert.rejects(readProject(blob.slice(0,-1)))
})
test('history budget includes redo without evicting current artwork',()=>{
  const h=new History(1024)
  h.commit(changeCel(fresh(),()=>[{kind:'patch',x:0,y:0,w:32,h:32,rgba:new Uint8ClampedArray(4096)}]))
  h.undo()
  assert.equal(h.future.length,0)
  assert.deepEqual(h.current,fresh())
})

import {penPressure,pinch,touchPair} from '../src/input.ts'

test('pressure curves affect the pen only and clamp hardware extremes',()=>{
  assert.equal(penPressure('mouse',0,1),1)
  assert.equal(penPressure('touch',.2,.6),1)
  assert.equal(penPressure('pen',.25,1),.25)
  assert.equal(penPressure('pen',2,.6),1)
  assert.equal(penPressure('pen',-1,1.6),0)
  assert(penPressure('pen',.5,.6)>.5)
  assert(penPressure('pen',.5,1.6)<.5)
})

test('pinch anchors the artwork under moving fingers and clamps zoom',()=>{
  const point=(clientX:number,clientY:number)=>({clientX,clientY})
  const from=touchPair(point(20,10),point(40,10),point(10,10))
  const to=touchPair(point(40,10),point(40,50),point(10,10))
  const view={zoom:1,angle:0,dx:10,dy:0}
  const result=pinch(view,from,to)
  assert.equal(result.zoom,2)
  assert.equal(result.angle,Math.PI/2)
  assert.equal(result.dx,30)
  assert.equal(result.dy,0)
  assert.equal(pinch({...view,zoom:8},from,to).zoom,10)
  assert.equal(pinch({...view,zoom:.25},to,from).zoom,.25)
})

import {brushTip,penAngle,pressureSource,steadyPoint,strokeEvents} from '../src/strokes.ts'
test('pen tilt follows the screen direction, without moving upright or mouse tips',()=>{
  const pen={pointerType:'pen',tiltX:30,tiltY:30}
  assert.equal(penAngle(pen,Math.PI/2),-Math.PI/4)
  assert.equal(penAngle({...pen,tiltX:60,tiltY:0},0),0)
  assert.equal(brushTip('ink',24,0).nib?.angle,0)
  assert.deepEqual(brushTip('round',24,Math.PI/4),brushTip('round',24))
  for(const fallback of [{pointerType:'mouse'},{pointerType:'touch'},{tiltX:1,tiltY:1},{tiltX:NaN},{tiltX:91}]){
    assert.equal(penAngle({...pen,...fallback},0),undefined)
  }
})
test('one tilted stroke keeps its nib and changing pressure after undo, redo, save and reopen',async()=>{
  const first={x:4,y:6,time:2,tiltX:0,tiltY:40,pressure:.12}
  const direction=penAngle({...first,pointerType:'pen'},0)
  const line={...stroke,...brushTip('marker',32,direction),points:[first,{...first,x:60,time:18,tiltX:40,tiltY:0,pressure:.94}]}
  const history=new History()
  history.commit(changeCel(history.current,()=>[line]))
  history.undo()
  assert.deepEqual(history.current,fresh())
  history.redo()
  const restored=await readProject(projectBlob(history.current.project))
  assert.equal(line.nib?.angle,Math.PI/2)
  assert.deepEqual(restored.frames[0].cels[0],[line])
})
test('stylus force covers missing pressure without replacing live pen or mouse data',()=>{
  const e={pointerType:'pen',pressure:.5,timeStamp:30,clientX:10,clientY:10} as PointerEvent
  const touch={force:.84,clientX:10,clientY:9,time:24}
  assert.equal(pressureSource(e,touch).value,.84)
  assert.equal(pressureSource(e,{...touch,time:-300}).value,.5)
  assert.equal(pressureSource({...e,pressure:.2} as PointerEvent,touch).value,.2)
  assert.equal(pressureSource({...e,pointerType:'mouse'} as PointerEvent,touch).value,.5)
  const parent={...e,pressure:.23,getCoalescedEvents:()=>[e]} as PointerEvent
  assert.equal(strokeEvents(parent)[0].pressure,.23)
})
test('stabilization reduces alternating noise without delaying a fast sweep',()=>{
  const start={x:0,y:0,time:0,pressure:.3,tiltX:0,tiltY:0}
  let last=start,noise=0
  for(let i=1;i<=100;i++){
    const raw={...start,x:i,y:i%2?2:-2,time:i*8}
    assert.equal(steadyPoint(last,raw,1,0),raw)
    last=steadyPoint(last,raw,1,28)
    noise+=Math.abs(last.y)
  }
  assert(noise<80)
  assert(steadyPoint(start,{...start,x:120,time:8},1,28).x>119)
})

import {objectSweep} from '../src/objects.ts'
test('object erase respects later cuts, patches and translucent masks',()=>{
  const dot={size:12,opacity:1,erase:false,color:'#000000',points:[{x:8,y:8,time:1,pressure:1,tiltX:0,tiltY:0}]}
  const point={x:8,y:8}
  const cut={kind:'patch' as const,x:8,y:8,w:2,h:1}
  assert.equal(objectSweep([dot,cut]).visit(point),false)
  assert.equal(objectSweep([dot,{...cut,runs:[1,0,1,255]}]).visit(point),true)
  assert.equal(objectSweep([dot,{...cut,runs:[1,255,1,0]}]).visit(point),false)
  assert.equal(objectSweep([dot,{...dot,erase:true}]).visit(point),false)
  assert.equal(objectSweep([dot,{...dot,erase:true,opacity:.4}]).visit(point),true)
  const cel=[dot,{...dot,color:'#0000ff'}]
  const sweep=objectSweep(cel)
  sweep.visit({x:0,y:8})
  sweep.visit({x:30,y:8})
  assert.deepEqual(sweep.result(),[dot])
  assert.equal(cel.length,2)
})

test('full width threshold scales pen input before the curve and caps the response',()=>{
  for(const exponent of [.6,1,1.6]){
    assert.equal(penPressure('pen',0,exponent,.65),0)
    assert.equal(penPressure('pen',.325,exponent,.65),.5**exponent)
    assert.equal(penPressure('pen',.65,exponent,.65),1)
    assert.equal(penPressure('pen',.9,exponent,.65),1)
    assert.equal(penPressure('pen',.65,exponent),.65**exponent)
    assert.equal(penPressure('touch',.1,exponent,.65),1)
  }
})

import {sensitivityLevel,sensitivityProfile} from '../src/input.ts'
test('sensitivity progresses from firm to light without reversing or losing the linear midpoint',()=>{
  assert.deepEqual(sensitivityProfile(50),{exponent:1,fullWidth:1})
  for(const force of [0,.1,.25,.5,.65,.9,1]){
    let previous=0
    for(let i=0;i<=100;i++){
      const {exponent,fullWidth}=sensitivityProfile(i)
      const response=penPressure('pen',force,exponent,fullWidth)
      assert(response>=previous&&response<=1)
      if(i===75&&force>=.6)assert.equal(response,1)
      previous=response
    }
  }
})
test('sensitivity restores saved endpoints and approximates the previous two controls',()=>{
  assert.equal(sensitivityLevel(),50)
  assert.equal(sensitivityLevel({sensitivity:0}),0)
  assert.equal(sensitivityLevel({sensitivity:100}),100)
  assert.equal(sensitivityLevel({sensitivity:101}),50)
  assert.equal(sensitivityLevel({curve:'1.6',limit:100}),0)
  assert(sensitivityLevel({curve:'1',limit:65})>50)
  assert.equal(sensitivityLevel({curve:'0.6',limit:20}),100)
})

import {bucketPatch} from '../src/bucket.ts'
const fillDefaults={tolerance:0,gaps:false,visible:false,under:false}
test('bucket stays connected, respects row edges and compares against the seed',()=>{
  const pixels=new Uint8ClampedArray([0,0,0,255,20,0,0,255,40,0,0,255,0,0,0,255])
  const fill=(tolerance:number)=>bucketPatch(pixels,4,1,0,0,'#ffee00',{...fillDefaults,tolerance})
  assert.equal(fill(0)?.w,1)
  assert.equal(fill(10)?.w,2)
  assert.equal(fill(100)?.w,4)
  pixels[7]=0
  assert.equal(bucketPatch(pixels,2,2,1,0,'#000000',fillDefaults)?.h,1)
  assert.equal(bucketPatch(pixels,2,2,0,0,'#000000',fillDefaults),undefined)
  assert.equal(bucketPatch(pixels,2,2,-1,0,'#000000',fillDefaults),undefined)
})
test('closing bridges four pixels without painting the wall, leaving larger openings',()=>{
  const pixels=new Uint8ClampedArray(21*15*4)
  for(let y=0;y<15;y++)if(y<5||y>=9)pixels[4*(y*21+10)+3]=255
  const fill=(gaps:boolean)=>bucketPatch(pixels,21,15,9,2,'#123456',{...fillDefaults,gaps})
  assert.equal(fill(false)?.w,21)
  assert.equal(fill(true)?.w,10)
  pixels[4*(9*21+10)+3]=0
  assert.equal(fill(true)?.w,21)
})
test('under-ink fill survives save and undo and leaves strokes reachable',async()=>{
  const pixels=new Uint8ClampedArray([0,0,0,0,0,0,0,150,0,0,0,255])
  const patch=bucketPatch(pixels,3,1,0,0,'#00ff00',{...fillDefaults,under:true})!
  assert.equal(patch.w,2)
  assert.equal(patch.behind,true)
  const point={x:1,y:0,pressure:1,tiltX:0,tiltY:0,time:0}
  const ink={color:'#000000',points:[point],size:2,erase:false,opacity:1}
  assert.ok(objectSweep([ink,patch]).visit(point))
  const book=new History()
  book.commit(changeCel(book.current,()=>[ink,patch]))
  const project=book.current.project
  assert.deepEqual(await readProject(projectBlob(project)),project)
  book.undo()
  assert.equal(book.current.project.frames[0].cels[0].length,0)
  book.redo()
  assert.equal(book.current.project,project)
})

import {makeLasso,maskSelection,containsPoint,selectionCuts} from '../src/selection.ts'
test('lasso uses the same concave outline for copy, hit testing and moving',async()=>{
  const shape=makeLasso([{x:10,y:12},{x:14,y:12},{x:14,y:16},{x:13,y:16},
    {x:13,y:13},{x:11,y:13},{x:11,y:16},{x:10,y:16}])!
  const r=shape.bounds
  assert.deepEqual(r,{x:10,y:12,w:4,h:4})
  const data=new Uint8ClampedArray(64).fill(120)
  maskSelection(data,shape)
  const cuts=selectionCuts(r,shape)
  for(let y=0;y<4;y++)for(let x=0;x<4;x++){
    const inside=y===0||x===0||x===3
    assert.equal(data[(y*4+x)*4+3],inside?120:0)
    assert.equal(containsPoint(r,x+10,y+12,shape),inside)
    assert.equal(cuts.some(c=>containsPoint(c,x+10,y+12)),inside)
  }
  const patch={...r,kind:'patch' as const,runs:packPixels(data)}
  const moved=positionPatch(fresh(),patch,shiftRect(r,4,5),'move',shape)
  assert.deepEqual(await readProject(projectBlob(moved.project)),moved.project)
  assert.deepEqual(moved.project.frames[0].cels[0].slice(0,-1),cuts)
})
test('lasso ignores a tap or straight line and closes an open loop',()=>{
  assert.equal(makeLasso([{x:0,y:0}]),undefined)
  assert.equal(makeLasso([{x:0,y:0},{x:3,y:3},{x:5,y:5}]),undefined)
  const triangle=makeLasso([{x:0,y:0},{x:8,y:0},{x:0,y:8}])!
  assert.ok(containsPoint(triangle.bounds,1,1,triangle))
  assert.ok(!containsPoint(triangle.bounds,6,6,triangle))
})

import {combineArea,maskBytes} from '../src/mask.ts'

test('subtract makes a hole and add restores it, including after inversion',()=>{
  const outer={box:{x:5,y:6,w:20,h:20}},inner={box:{x:8,y:9,w:3,h:4}}
  const ring=combineArea(outer,inner,true)!
  assert.equal(maskBytes(ring)[10*1920+9],0)
  assert.equal(maskBytes(combineArea(ring)!)[10*1920+9],1)
  assert.deepEqual(combineArea(ring,inner),outer)
  assert.equal(combineArea(outer,outer,true),undefined)
})
test('closed gaps and under-ink margins cannot escape a selection',()=>{
  const source=new Uint8ClampedArray(20*20*4)
  const mask=new Uint8Array(400)
  for(let y=5;y<15;y++)mask.fill(1,y*20+5,y*20+15)
  const fill=(x:number)=>bucketPatch(source,20,20,x,10,'#ff0000',{...fillDefaults,under:true,gaps:true},mask)
  assert.equal(fill(4),undefined)
  const {x,y,w,h}=fill(10)!
  assert.deepEqual([x,y,w,h],[5,5,10,10])
})
test('clipped pressure strokes survive an editable save and reject invalid clips',async()=>{
  const line={points:[{x:70,y:20,time:1,pressure:.35,tiltX:20,tiltY:4}],size:14,opacity:.5,
    color:'#ff00ee',erase:false,clip:[{x:68,y:10,w:6,h:12}]}
  const {project}=changeCel(fresh(),()=>[line])
  assert.deepEqual(await readProject(projectBlob(project)),project)
  line.clip[0].x=-1
  await assert.rejects(readProject(projectBlob(project)))
})

test('angled brush geometry survives a save and bounds object erasing',async()=>{
  const point={x:100,y:100,pressure:1,tiltX:0,tiltY:0,time:0}
  const base={points:[point],color:'#123456',erase:false,opacity:1}
  const lines=(['round','ink','marker'] as const).map(style=>({...base,...brushTip(style,40)}))
  const {project}=changeCel(fresh(),()=>lines)
  assert.deepEqual(await readProject(projectBlob(project)),project)
  assert.equal(lines[0].nib,undefined)
  assert(objectSweep([lines[1]]).visit({x:112,y:93}))
  assert(!objectSweep([lines[1]]).visit({x:107,y:112}))
  assert(objectSweep([lines[2]]).visit({x:115,y:74}))
  lines[1].nib!.aspect=0
  await assert.rejects(readProject(projectBlob(project)))
})

test('smaller canvases preserve bounds, masks and archive dimensions',async()=>{
  for(const size of [{width:960,height:540},{width:1280,height:720}]){
    const {width,height}=size
    const project=fresh(size).project
    const box=shiftRect({x:0,y:0,w:3,h:2},2000,2000,size)
    assert.deepEqual(box,{x:width-3,y:height-2,w:3,h:2})
    const outside=combineArea({box},undefined,false,size)!
    const bytes=maskBytes(outside,size)
    assert.equal(bytes.length,width*height)
    assert.equal(bytes.at(-1),0)
    assert.equal(bytes.at(-4),1)
    assert.deepEqual(combineArea(outside,undefined,false,size),{box})
    assert.deepEqual(await readProject(projectBlob(project)),project)
    assert.throws(()=>parseProject(JSON.stringify({...project,width:width+1})))
  }
})
test('uniform fill respects opaque, behind and visible references',()=>{
  const data=new Uint8ClampedArray(16).fill(255)
  const settings={gaps:true,tolerance:0,visible:false,under:true}
  assert.equal(bucketPatch(data,2,2,1,1,'#000000',settings),undefined)
  assert.deepEqual(bucketPatch(data,2,2,1,1,'#000000',{...settings,visible:true}),
    {kind:'patch',x:0,y:0,w:2,h:2,runs:[4,255],behind:true})
  assert.equal(bucketPatch(data,2,2,1,1,'#ffffff',{...settings,under:false}),undefined)
})
