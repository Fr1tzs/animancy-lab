import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {changeCel,fresh,History,type Stroke} from '../src/project.ts'
import {projectBlob,readProject} from '../src/storage.ts'
import {combineArea} from '../src/mask.ts'
import {startReshape,cutSelection} from '../src/reshape.ts'
import {containsPoint,unpackPixels} from '../src/selection.ts'

const area={box:{x:40,y:40,w:120,h:120}}
const center={x:100,y:100}
const point=(x:number,y:number)=>({x,y,time:x,pressure:.7,tiltX:17,tiltY:0})
const line:Stroke={size:5,opacity:1,erase:false,color:'#222222',points:[point(10,100),point(190,100)]}

test('warp bends a sparse stroke, preserves the original and saves one editable stroke',async()=>{
  const initial=changeCel(fresh(),()=>[line])
  const drag=startReshape(initial,area,center,'warp')!
  assert.equal(drag(center),initial)
  const result=drag({x:100,y:130})
  const history=new History()
  history.current=initial
  history.commit(result)
  history.undo()
  assert.equal(history.current,initial)
  history.redo()
  const saved=await readProject(projectBlob(history.current.project))
  const [stroke]=saved.frames[0].cels[0]
  assert(!('kind' in stroke))
  assert.equal(saved.frames[0].cels[0].length,1)
  assert.deepEqual(stroke.points[0],line.points[0])
  assert.deepEqual(stroke.points.at(-1),line.points.at(-1))
  assert(stroke.points.some(p=>p.y===130&&p.tiltX===17))
  assert.equal(line.points.length,2)
})

test('warp moves a raster fill without filling a lasso hole or disturbing the background flag',()=>{
  const state=changeCel(fresh(),()=>[{kind:'patch',x:96,y:96,w:8,h:8,runs:[64,255],behind:true}])
  const hole={box:{x:80,y:100,w:4,h:5}}
  const ring=combineArea(area,hole,true)!
  assert.equal(startReshape(state,ring,{x:82,y:102},'warp'),undefined)
  const warped=startReshape(state,ring,center,'warp')!({x:100,y:110})
  const [fill]=warped.project.frames[0].cels[0]
  assert('kind' in fill)
  assert.equal(fill.behind,true)
  const rgba=fill.rgba??new Uint8ClampedArray(4*fill.w*fill.h)
  if(fill.runs)unpackPixels(fill.runs,rgba)
  const alpha=(y:number)=>rgba[4*((y-fill.y)*fill.w+100-fill.x)+3]
  assert.equal(alpha(110),255)
  assert.equal(alpha(100),0)
})

test('warp moves existing stroke clips and cuts together, keeping deleted ink hidden',async()=>{
  const region={x:88,y:88,w:24,h:24}
  const state=changeCel(fresh(),()=>[{...line,clip:[region]},{kind:'patch',...region}])
  const result=startReshape(state,area,center,'warp')!({x:100,y:130})
  const saved=await readProject(projectBlob(result.project))
  const [bent,...cuts]=saved.frames[0].cels[0]
  assert(!('kind' in bent))
  assert(bent.clip?.some(row=>containsPoint(row,100,130)))
  assert(cuts.some(row=>'kind' in row&&containsPoint(row,100,130)))
  assert(!cuts.some(row=>'kind' in row&&containsPoint(row,100,100)))
})

test('line adjust pulls only the frontmost visible stroke and respects cleared pixels',()=>{
  const top={...line,color:'#aaaaaa'}
  const state=changeCel(fresh(),()=>[line,top])
  const adjacent=startReshape(state,area,center,'adjust')!({x:105,y:120})
  const cel=adjacent.project.frames[0].cels[0]
  assert.equal(cel[0],line)
  assert.notEqual(cel[1],top)
  assert.equal(startReshape(state,area,{x:100,y:130},'adjust'),undefined)
  const erased=changeCel(state,ops=>[...ops,{kind:'patch',x:99,y:99,w:3,h:3}])
  assert.equal(startReshape(erased,area,center,'adjust'),undefined)
})

test('cut requires a successful copy and clears the selected rows in one undo step',()=>{
  const state=changeCel(fresh(),()=>[line])
  assert.equal(cutSelection(state,area,()=>false),state)
  const history=new History()
  history.current=state
  let copies=0
  history.commit(cutSelection(state,area,()=>{copies++;return true}))
  assert.equal(copies,1)
  assert.deepEqual(history.current.project.frames[0].cels[0],[line,{kind:'patch',...area.box}])
  history.undo()
  assert.equal(history.current,state)
})
