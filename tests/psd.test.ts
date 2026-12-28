import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {readPsd} from '../src/psd.ts'
import {projectBlob,readProject} from '../src/storage.ts'

const u16=(v:number)=>[v>>>8,v&255]
const u32=(v:number)=>[...u16(v>>>16),...u16(v)]
const chunk=(v:number[])=>[...u32(v.length),...v]
const tag=(value:string)=>Array.from(value,c=>c.charCodeAt(0))
function psdFile(layers:number[],composite:number[],w=2,h=1){
  return new Blob([new Uint8Array([...tag('8BPS'),0,1,0,0,0,0,0,0,0,3,...u32(h),...u32(w),0,8,0,3,
    ...chunk([]),...chunk([]),...chunk(layers),...composite])])
}
const rgb=[0,0,10,20,30,40,50,60]
function record(name:string,hidden:boolean,mode='norm'){
  const channels=[0,1,2,-1].flatMap(id=>[...u16(id),...u32(4)])
  const extra=[...chunk([]),...chunk([]),3,...tag(name)]
  return [...u32(0),...u32(0),...u32(1),...u32(2),...u16(4),...channels,...tag('8BIM'),...tag(mode),128,0,hidden?2:0,0,...chunk(extra)]
}
const layerData=[0,0,10,20,0,0,30,40,0,0,50,60,0,0,255,0]
test('PSD composites center the source and decode PackBits rows per channel',async()=>{
  const raw=await readPsd(psdFile([],rgb))
  assert.equal(raw.layers[0].name,'PSD composite')
  assert.deepEqual(raw.frames[0].cels[0],[{kind:'patch',x:479,y:269,w:2,h:1,runs:[1,0x0a1e32ff,1,0x14283cff]}])
  const packed=await readPsd(psdFile([],[0,1,0,3,0,3,0,3,1,10,20,1,30,40,1,50,60]))
  assert.deepEqual(packed,raw)
  const repeat=await readPsd(psdFile([],[0,1,0,2,0,2,0,2,255,1,255,2,255,3]))
  assert.deepEqual(repeat.frames[0].cels[0],[{kind:'patch',x:479,y:269,w:2,h:1,runs:[2,0x010203ff]}])
})
test('PSD imports normal layers and preserves visibility, alpha, names and order on save',async()=>{
  const layers=chunk([0,2,...record('Low',false),...record('Top',true),...layerData,...layerData])
  const p=await readPsd(psdFile(layers,rgb))
  assert.deepEqual(p.layers,[{name:'Low',visible:true},{name:'Top',visible:false}])
  assert.deepEqual(p.frames[0].cels[1],[{kind:'patch',x:479,y:269,w:2,h:1,runs:[1,0x0a1e3280,1,0x14283c00]}])
  assert.deepEqual(await readProject(projectBlob(p)),p)
})
test('PSD complex layers fall back as a whole and malformed images fail before replacement',async()=>{
  const complex=chunk([0,1,...record('Low',false,'mul '),...layerData])
  assert.deepEqual(await readPsd(psdFile(complex,rgb)),await readPsd(psdFile([],rgb)))
  await assert.rejects(readPsd(psdFile([],rgb,8000,8000)),/megapixels/)
  await assert.rejects(readPsd(psdFile([],rgb.slice(0,4))),/Incomplete/)
  await assert.rejects(readPsd(psdFile([],[0,1,0,2,0,2,0,2,254,1,255,2,255,3])),/too wide/)
  await assert.rejects(readPsd(psdFile([],[0,2])),/composite/)
})
