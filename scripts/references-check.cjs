// Run after node offline.mjs with Chrome. Use only a generated two-color
// fixture and the editor's own silent MP4 export for the local video path.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const {readFile}=require('node:fs/promises')

async function check(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({hasTouch:true,viewport:{width:1133,height:644}})
    page.setDefaultTimeout(10000)
    page.on('pageerror',error=>{throw error})
    page.on('dialog',d=>d.accept())
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    const tap=id=>page.tap('#'+id)
    const open=async()=>{
      await page.locator('#menus > button').filter({hasText:'Studio'}).tap()
      await tap('references')
    }
    const pick=async(id,name,mimeType,buffer)=>{
      const [chooser]=await Promise.all([page.waitForEvent('filechooser'),tap(id)])
      await chooser.setFiles({name,mimeType,buffer})
    }
    const save=async id=>{
      await tap('save')
      const [download]=await Promise.all([page.waitForEvent('download'),tap(id)])
      return readFile(await download.path())
    }
    const png=await page.evaluate(()=>{
      const canvas=document.createElement('canvas')
      canvas.width=16
      canvas.height=9
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='#00ff00'
      ctx.fillRect(0,0,16,9)
      ctx.fillStyle='#dd1133'
      ctx.fillRect(8,0,8,9)
      return canvas.toDataURL().split(',')[1]
    })
    const alpha=x=>page.locator('#paper').evaluate((canvas,x)=>canvas.getContext('2d').getImageData(x,300,1,1).data[3],x)
    await open()
    await pick('referenceAdd','still.png','image/png',Buffer.from(png,'base64'))
    await tap('referenceGreen')
    await tap('referenceDock')
    await tap('referencePlace')
    assert.equal(await alpha(310),0)
    assert.equal(await alpha(1500),140)
    await tap('undo')
    assert.equal(await alpha(1500),0)
    await tap('redo')
    assert.equal(await alpha(1500),140)
    const saved=await save('projectFile')
    await pick('openFile','placed.animancy','application/octet-stream',saved)
    await page.getByText('placed.animancy',{exact:true}).waitFor()
    assert.equal(await alpha(1500),140)
    const visible=await save('savePng')
    const eye=page.getByRole('button',{name:'Show Reference still.png',exact:true})
    await eye.tap()
    assert.equal(await alpha(1500),0)
    const hidden=await save('savePng')
    assert.notDeepEqual(visible,hidden)
    await eye.tap()
    console.log('Reference, opacity, key, history, save and visibility in PNG passed.')
    await page.fill('#hold','12')
    await page.locator('#hold').blur()
    await tap('blank')
    const movie=await save('videoFile')
    await page.setViewportSize({width:744,height:1133})
    await open()
    await pick('referenceAdd','test.mp4','video/mp4',movie)
    await page.fill('#referenceCount','3')
    await tap('referenceNext')
    await page.waitForFunction(()=>Number(document.querySelector('#referenceTime').value)>0)
    await tap('referencePlace')
    await page.waitForFunction(()=>document.querySelector('#referencePanel').hidden)
    assert.equal(await page.locator('#frames > button').count(),4)
    await tap('undo')
    assert.equal(await page.locator('#frames > button').count(),2)
    console.log('Video stepping, three-frame placement and atomic undo passed.')
  }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
