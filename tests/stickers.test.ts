import {test} from 'vitest'
import assert from 'node:assert/strict'
import {fresh,History,changeCel,type Patch} from '../src/project.ts'
import {saveSticker,placeSticker,stickerPixels} from '../src/stickers.ts'
import {readProject,projectBlob,archiveProject,restoreArchive} from '../src/storage.ts'

const mark:Patch={kind:'patch',x:30,y:50,w:3,h:2,runs:[4,0,1,0xff00ff77,1,0]}
test('sticker book trims margins, preserves alpha and can undo a paste after reopening',async()=>{
  const book=new History()
  book.commit(saveSticker(book.current,mark))
  const project=await readProject(projectBlob(book.current.project))
  book.current={...book.current,project}
  const art=project.stickers![0]
  assert.deepEqual([...stickerPixels(art)],[255,0,255,119])
  const moved=placeSticker(book.current,art)
  assert.equal(moved.x,959)
  book.commit(changeCel(book.current,cel=>[...cel,moved]))
  book.undo()
  assert.equal(book.current.project.frames[0].cels[0].length,0)
  assert.equal(book.current.project.stickers!.length,1)
  book.undo()
  assert.equal(book.current.project.stickers,undefined)
})
test('reject empty stickers, damaged archive data, and paste into locked layers',()=>{
  assert.throws(()=>saveSticker(fresh(),{...mark,runs:[6,0]}))
  const s=saveSticker(fresh(),mark)
  s.project.layers[0].locked=true
  assert.throws(()=>placeSticker(s,mark))
  const {index,assets}=archiveProject(s.project)
  assert.throws(()=>restoreArchive(index,[{...mark,runs:[1,0]}]))
  assert.throws(()=>restoreArchive({...index,stickers:[7]},assets))
  assert.throws(()=>restoreArchive({...index,stickers:Array(13).fill(0)},assets))
})
