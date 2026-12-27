// Run against the standalone build in a fresh Chrome profile with temporary downloads.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {readFile}=require('node:fs/promises')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')

async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage()
    page.setDefaultTimeout(8000)
    page.on('pageerror',error=>{throw error})
    page.on('dialog',dialog=>dialog.accept())
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    const click=id=>page.click('#'+id)
    const fileMenu=()=>page.click('#menus > button:first-child')
    async function download(action,name){
      if(action==='png')await fileMenu()
      else await click('save')
      const [file]=await Promise.all([page.waitForEvent('download'),click(action)])
      assert.equal(file.suggestedFilename(),name)
      return readFile(await file.path())
    }
    const pixels=()=>page.locator('#paper').evaluate(canvas=>canvas.toDataURL())
    const blank=await pixels()
    await page.click('#brushStyles button[value=ink]')
    await click('paper')
    await page.click('#brushStyles button[value=marker]')
    await click('paper')
    const ink=await pixels()
    assert.notEqual(ink,blank)
    const project=await download('projectFile','Flipbook.animancy')
    const strokes=JSON.parse(project).assets
    assert.equal(strokes.length,2)
    assert.equal(strokes[0].points[0].pressure,1)
    assert.equal(strokes[0].nib.aspect,.22)
    assert.equal(strokes[1].nib.aspect,.48)
    assert.equal(strokes[1].opacity,.4)
    assert.equal(strokes[1].points[0].pressure,1)
    await click('blank')
    await fileMenu()
    await click('recover')
    await page.locator('#draftList button').filter({hasText:'Previous'}).click()
    await page.locator('#recovery').waitFor({state:'hidden'})
    assert.equal(await pixels(),ink)
    await click('blank')
    await fileMenu()
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),click('open')])
    await picker.setFiles({name:'test.animancy',mimeType:'application/octet-stream',buffer:project})
    await page.getByText('test.animancy',{exact:true}).waitFor()
    assert.equal(await pixels(),ink)
    const png=await download('png','Drawing-1.png')
    assert.equal(png.toString('ascii',1,4),'PNG')
    const gif=await download('gifFile','Flipbook.gif')
    assert.equal(gif.toString('ascii',0,6),'GIF89a')
    const mp4=await download('videoFile','Flipbook.mp4')
    assert.equal(mp4.toString('ascii',4,8),'ftyp')
    for(const [index,width,height] of [[2,960,540],[1,1280,720],[0,1920,1080]]){
      await fileMenu()
      await click('newProject')
      await page.selectOption('#canvasSize',{index})
      await click('createProject')
      assert.deepEqual(await page.locator('#paper').evaluate(c=>[c.width,c.height]),[width,height])
      await click('paper')
      const saved=JSON.parse(await download('projectFile','Flipbook.animancy'))
      const point=saved.assets[0].points[0]
      assert(Math.abs(point.x-width/2)<4&&Math.abs(point.y-height/2)<4)
      const image=await download('png','Drawing-1.png')
      assert.deepEqual([image.readUInt32BE(16),image.readUInt32BE(20)],[width,height])
      const animation=await download('gifFile','Flipbook.gif')
      assert.deepEqual([animation.readUInt16LE(6),animation.readUInt16LE(8)],[width,height])
      if(index===2){
        // Force the batched worker path and verify the saved archive reopens.
        saved.assets=Array.from({length:600},()=>saved.assets[0])
        saved.drawings=[saved.assets.map((_,i)=>i)]
        await fileMenu()
        const [open]=await Promise.all([page.waitForEvent('filechooser'),click('open')])
        await open.setFiles({name:'dense.animancy',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))})
        await page.getByText('dense.animancy',{exact:true}).waitFor()
        const worker=page.waitForEvent('worker')
        const result=await download('projectFile','Flipbook.animancy')
        await worker
        assert.deepEqual(JSON.parse(result),saved)
      }
    }
    // Change resolution on open, with an empty first frame and a ghost
    // on the second. The guide must appear but never enter exported art.
    const small=JSON.parse(project)
    small.width=960;small.height=540
    for(const op of small.assets)for(const p of op.points){p.x=480;p.y=270}
    small.drawings.push([])
    small.frames.unshift({hold:1,cels:[small.drawings.length-1]})
    await fileMenu()
    const [choose]=await Promise.all([page.waitForEvent('filechooser'),click('open')])
    await choose.setFiles({name:'ghost.animancy',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(small))})
    await page.getByText('ghost.animancy',{exact:true}).waitFor()
    const alpha=()=>page.locator('#paper').evaluate(c=>c.getContext('2d').getImageData(480,270,1,1).data[3])
    assert(await alpha()>0)
    await click('onion')
    assert.equal(await alpha(),0)
    console.log('Canvas sizes and batched worker save passed')
    console.log('Project, prior recovery revision, PNG, GIF and MP4 passed')
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
