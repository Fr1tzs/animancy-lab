import {test} from 'vitest'
import {strict as assert} from 'node:assert'
import {colorPalettes} from '../src/colors.ts'

function paletteMemory(){
  const store=new Map<string,string>([['animancy-saved-colors-v1','#120034,invalid']])
  return {get:(key:string)=>store.get(key)??null,set:(key:string,value:string)=>store.set(key,value)}
}
test('named palettes keep original favorites separate and remember their selection',()=>{
  const prefs=paletteMemory()
  const palette=colorPalettes(prefs)
  assert.deepEqual([...palette.colors()],['#120034'])
  assert.equal(palette.add('  Sky  '),true)
  assert.equal(palette.add('sky'),false)
  assert.equal(palette.add(' '),false)
  assert.equal(palette.update('#55abff',false),true)
  const reloaded=colorPalettes(prefs)
  assert.equal(reloaded.current,'Sky')
  assert.deepEqual([...reloaded.colors()],['#55abff'])
  reloaded.remove()
  assert.equal(reloaded.current,'Favorites')
  assert.deepEqual([...reloaded.colors()],['#120034'])
  assert.equal(palette.update('#000000',false),false)
  assert.deepEqual([...palette.colors()],['#120034'])
})
test('other tabs merge favorites and unavailable storage falls back to session changes',()=>{
  const prefs=paletteMemory()
  const a=colorPalettes(prefs),b=colorPalettes(prefs)
  a.update('#123456',false)
  b.update('#131313',false)
  assert.deepEqual([...a.colors()],['#120034','#123456','#131313'])
  const tab=colorPalettes({get:()=>null,set:()=>{}})
  tab.add('Session')
  tab.update('#123456',false)
  tab.reload()
  assert.equal(tab.temporary,true)
  assert.deepEqual([...tab.colors()],['#123456'])
})
