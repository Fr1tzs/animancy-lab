import {test} from 'vitest'
import assert from 'node:assert/strict'
import {fresh,editFrame,changeCel,type Stroke,type Patch} from '../src/project.ts'
import {splitDrawing} from '../src/scenes.ts'
import {animateMarks} from '../src/fxMath.ts'
import {stampSequence,captionAt,type CaptionPatch} from '../src/artGeometry.ts'
import {addSketch,sketchTarget} from '../src/sketch.ts'
import {placeReferences} from '../src/references.ts'
import {newStage} from '../src/stage.ts'
import {defaultShot} from '../src/keyframes.ts'
import {objectSweep} from '../src/objects.ts'
import {startReshape} from '../src/reshape.ts'
import {prismEdit} from '../src/prism.ts'
import {projectBlob,readProject} from '../src/storage.ts'

const center={x:100,y:100}
const stroke:Stroke={points:[{...center,pressure:1,time:1,tiltX:0,tiltY:0}],erase:false,size:20,color:'#ff0000',opacity:1}
const patch:Patch={kind:'patch',x:96,y:96,w:8,h:8,runs:[64,0xff0000ff]}
test('splits and generated tails leave stage keys, camera keys and notes on the original drawing',()=>{
  const s=editFrame(fresh(),'hold',2)
  const stage=s.project.stage=newStage()
  Object.assign(s.project.frames[0],{stageKey:stage.pose,key:defaultShot,note:'Contact',tag:'first',scene:'Start'})
  const split=splitDrawing(s)
  assert.deepEqual(split.project.frames[1],{scene:'Start',hold:1,cels:[[]]})
  const second=editFrame(s,'blank')
  second.project.frames[1].scene='Finish'
  second.project.frames[1].tag='last'
  const start={...second,frame:0}
  const appended=stampSequence(start,[patch],[4],24,1,false)!
  const magic=animateMarks(start,3,()=>patch)!
  for(const result of [appended,magic]){
    assert.deepEqual(result.project.frames[2],{hold:1,scene:'Finish',cels:[[patch]]})
  }
})
test('blue pencil always draws over references and respects locked transparency after reopening',async()=>{
  const s=placeReferences(fresh(),[patch],'frame')
  const ink=addSketch(s,sketchTarget(s)!,stroke)
  assert.equal(ink.layer,2)
  assert.equal(ink.project.layers[1].sketch,true)
  ink.project.layers[1].alphaLock=true
  const next=addSketch(ink,sketchTarget(ink)!,stroke)
  const p=await readProject(projectBlob(next.project))
  assert.equal(p.frames[0].cels[1][1].atop,true)
  assert.equal(p.layers[0].reference,true)
})
test('object erasing hits visible ink before Behind and respects a later cut',()=>{
  const back={...stroke,behind:true,color:'#0000ff'}
  const older={...back,color:'#ffff00'}
  for(const [cel,expected] of [
    [[stroke,back],[back]],
    [[older,back],[back]],
    [[stroke,{...stroke,erase:true},back],[stroke,{...stroke,erase:true}]]
  ]){
    const sweep=objectSweep(cel)
    sweep.visit(center)
    assert.deepEqual(sweep.result(),expected)
  }
})
test('warped recoloring keeps its original transparency rule',()=>{
  const s=changeCel(fresh(),()=>[{...patch,atop:true}])
  const warp=startReshape(s,{box:{x:40,y:40,w:120,h:120}},center,'warp')!
  assert.equal(warp({x:100,y:110}).project.frames[0].cels[0][0].atop,true)
})
test('caption recipe follows the visible layer tint',()=>{
  const label:CaptionPatch={...patch,caption:{words:'Hello',font:'serif',size:16,color:'#ff0000',balloon:false,left:0,top:0}}
  const s=prismEdit(changeCel(fresh(),()=>[label]),'prism',100,false)
  assert.equal(captionAt(s,center)!.caption.color,'#0000ff')
})
