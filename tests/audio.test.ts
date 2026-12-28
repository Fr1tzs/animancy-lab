import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {fresh,History} from '../src/project.ts'
import {audioChange,encodeMono,validAudio,soundRate} from '../src/audio.ts'

const clip={name:'Voice',level:1,start:0,fadeIn:0,fadeOut:0,pcm:encodeMono([new Float32Array([0,.25,-.5,1])])}
test('Audio imports are local, bounded and undoable',()=>{
  assert.equal(validAudio([clip]),true)
  for(const invalid of [null,{},[clip,clip,clip,clip,clip],[{...clip,level:3}],[{...clip,start:-1}],
    [{...clip,fadeIn:Infinity}],[{...clip,pcm:'AAAA'}],[{...clip,pcm:'http://example.org'}]]){
    assert.equal(validAudio(invalid),false)
  }
  const h=new History()
  h.commit(audioChange(h.current,0,clip))
  assert.deepEqual(h.current.project.audio,[clip])
  h.undo();assert.deepEqual(h.current,fresh())
  h.redo();assert.deepEqual(audioChange(h.current,0).project.audio,[])
  assert.throws(()=>encodeMono([new Float32Array(soundRate*31)]))
})

import {mixAudio,audioDuration} from '../src/audio.ts'
test('A mix starts on the selected hold, uses signed stereo downmix and clips only after summing',()=>{
  const pcm=encodeMono([new Float32Array([1,-1,1]),new Float32Array([-.5,0,.5])])
  const voice={...clip,pcm,start:2/soundRate}
  const output=mixAudio([voice,voice],6/soundRate)
  assert.deepEqual([...output],[0,0,.5,-1,1,0])
  assert.equal(audioDuration(fresh().project),1/fresh().project.fps)
  assert.throws(()=>mixAudio([voice],150))
})
test('Fades reach silence at each end, including a truncated final clip',()=>{
  const pcm=encodeMono([new Float32Array(20).fill(.5)])
  const result=mixAudio([{...clip,level:.5,pcm,fadeIn:2/soundRate,fadeOut:2/soundRate}],7/soundRate)
  assert.deepEqual([...result],[0,.125,.25,.25,.25,.125,0])
})

import {muxAvc} from '../src/mp4.ts'
import {readProject,projectBlob} from '../src/storage.ts'
test('Audio project archives preserve timing, fades and PCM samples',async()=>{
  const p=audioChange(fresh(),0,{...clip,start:.25,fadeIn:.2,fadeOut:.25}).project
  assert.deepEqual(await readProject(projectBlob(p)),p)
})
test('MP4 tracks point at separate chunks while a silent project stays video-only',async()=>{
  const video=new Uint8Array([10,12,14]).buffer
  const audio={config:new Uint8Array([17,136]),chunks:[new Uint8Array([16,18]).buffer],samples:1024}
  for(const track of [undefined,audio]){
    const blob=muxAvc(960,540,24,[1],new Uint8Array([1,2]),[video],track)
    const bytes=new Uint8Array(await blob.arrayBuffer())
    const ascii=String.fromCharCode(...bytes)
    assert.equal(ascii.includes('soun'),!!track)
    assert.equal(ascii.includes('mp4a'),!!track)
    assert.equal(ascii.includes('vide'),true)
    const offsets=new DataView(bytes.buffer)
    const start=offsets.getUint32(ascii.indexOf('stco')+12)
    assert.equal(bytes[start],10)
    if(track)assert.equal(bytes[offsets.getUint32(ascii.lastIndexOf('stco')+12)],16)
  }
})
