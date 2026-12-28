import {test} from 'vitest'
import assert from 'node:assert/strict'
import {editFrame,History} from '../src/project.ts'
import {cueSound,keepSound,soundCues} from '../src/soundboard.ts'
import {mixAudio,soundRate,validAudio} from '../src/audio.ts'
import {readProject,projectBlob} from '../src/storage.ts'

test('soundboard uses held ticks, mixes after the cue and keeps its own copy after undo',async()=>{
  const book=new History()
  const cues=soundCues()
  assert.ok(validAudio(cues))
  book.commit(editFrame(editFrame(book.current,'hold',24),'blank'))
  book.commit(keepSound(book.current,cues[1]))
  book.commit(cueSound(book.current,cues[1]))
  const p=await readProject(projectBlob(book.current.project))
  assert.equal(p.sounds![0].start,0)
  assert.equal(p.audio![0].start,1)
  const mix=mixAudio(p.audio!,2)
  assert.ok(!mix.slice(0,soundRate).some(Boolean))
  assert.ok(mix.slice(soundRate).some(Boolean))
  book.undo()
  assert.equal(book.current.project.audio,undefined)
  assert.ok(book.current.project.sounds)
})
test('reject duplicates and a fifth track without discarding an existing clip',()=>{
  const clip=soundCues()[0]
  let s=keepSound(new History().current,clip)
  assert.throws(()=>keepSound(s,clip))
  for(let i=0;i<4;i++)s=cueSound(s,clip)
  assert.throws(()=>cueSound(s,clip))
})
