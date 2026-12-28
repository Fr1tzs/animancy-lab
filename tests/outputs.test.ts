import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {sequenceWriter} from '../src/outputs.ts'

test('PNG sequence repeats held frames and points each ZIP record to real bytes',async()=>{
  const writer=sequenceWriter()
  await writer.add(new Blob(['123456789']),2)
  await writer.add(new Blob(['last']),1)
  const zip=writer.finish()
  assert.equal(zip.type,'application/zip')
  const data=new DataView(await zip.arrayBuffer())
  const end=zip.size-22
  assert.equal(data.getUint32(end,true),0x06054b50)
  assert.equal(data.getUint16(end+10,true),3)
  let pos=data.getUint32(end+16,true)
  for(let i=0;i<3;i++){
    assert.equal(data.getUint32(pos,true),0x02014b50)
    const offset=data.getUint32(pos+42,true),len=data.getUint16(pos+28,true)
    assert.equal(data.getUint32(offset,true),0x04034b50)
    assert.equal(await zip.slice(offset+30,offset+30+len).text(),'Frame-0000'+(i+1)+'.png')
    if(i<2)assert.equal(data.getUint32(offset+14,true),0xcbf43926)
    const start=offset+30+len
    assert.equal(await zip.slice(start,start+data.getUint32(pos+24,true)).text(),i<2?'123456789':'last')
    pos+=46+len
  }
  assert.equal(pos,end)
})
test('sequence rejects excessive ticks and size before retaining frames',async()=>{
  const writer=sequenceWriter()
  await assert.rejects(writer.add(new Blob(['frame']),10001),/10,000/)
  await assert.rejects(writer.add(new Blob([new Uint8Array(32000)]),10000),/256 MiB/)
})

import {transparentWriter,exportTransparent} from '../src/outputs.ts'
import {fresh} from '../src/project.ts'
test('transparent MOV uses a 32-bit PNG sample entry with tick-accurate holds',async()=>{
  const writer=transparentWriter(960,540,24)
  writer.add(new Blob(['one']),1)
  writer.add(new Blob(['second']),3)
  const movie=writer.finish()
  assert.equal(movie.type,'video/quicktime')
  const data=new DataView(await movie.arrayBuffer())
  const tag=(id:string)=>{
    const pos=Buffer.from(data.buffer).indexOf(id)
    assert.ok(pos>=4)
    return pos
  }
  const description=tag('png ')
  assert.equal(data.getUint16(description+28),960)
  assert.equal(data.getUint16(description+30),540)
  assert.equal(data.getUint16(description+78),32)
  const timing=tag('stts')
  assert.equal(data.getUint32(timing+8),2)
  assert.equal(data.getUint32(timing+16),1)
  assert.equal(data.getUint32(timing+24),3)
  assert.equal(data.getUint32(tag('mdhd')+16),24)
  assert.equal(data.getUint32(tag('mdhd')+20),4)
  const start=data.getUint32(tag('stco')+12)
  assert.equal(await movie.slice(start,start+9).text(),'onesecond')
  assert.equal(tag('moov'),start+9+4)
})
test('cancelling during a PNG encode prevents incomplete downloads',async()=>{
  for(const format of ['zip','mov'] as const){
    const abort=new AbortController()
    await assert.rejects(exportTransparent(fresh().project,format,async()=>{
      abort.abort()
      return new Blob()
    },()=>{},abort.signal),{name:'AbortError'})
  }
})
