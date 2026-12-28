// Test real canvas compositing and the exported PNG. Requires the standalone
// build, Playwright and Chrome. A fresh browser context keeps local drafts safe.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {readFile}=require('node:fs/promises')
const {resolve}=require('node:path')

async function checkCompositing(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({viewport:{width:1133,height:744},hasTouch:true})
    page.on('pageerror',err=>{throw err})
    page.on('dialog',dialog=>dialog.accept())
    page.setDefaultTimeout(5000)
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    const tap=id=>page.tap('#'+id)
    const pixel=(x,y)=>page.locator('#paper').evaluate((c,[x,y])=>[...c.getContext('2d').getImageData(x,y,1,1).data],[x,y])
    const patch=(rgba,w=100)=>({kind:'patch',x:400,y:240,w,h:60,runs:[w*60,rgba]})
    async function open(name,properties,cels){
      const layers=properties.map((values,i)=>({name:'Ink '+(i+1),visible:true,...values}))
      const data={formatVersion:2,width:960,height:540,fps:24,layers,frames:[{hold:1,cels}]}
      const [picker]=await Promise.all([page.waitForEvent('filechooser'),tap('openFile')])
      await picker.setFiles({name,mimeType:'application/octet-stream',buffer:Buffer.from(JSON.stringify(data))})
      await page.getByText(name,{exact:true}).waitFor({state:'attached'})
    }
    for(const [mode,expected] of Object.entries({
      normal:[192,128,64,255],multiply:[48,64,48,255],screen:[208,192,208,255],overlay:[96,128,161,255]
    })){
      await open(mode+'.animancy',[{},{},{clipBelow:true,blend:mode}],
        [[patch(0xffffffff,200)],[patch(0x4080c0ff)],[patch(0xc08040ff,200)]])
      const middle=await pixel(450,270)
      assert.ok(middle.every((v,i)=>Math.abs(v-expected[i])<2),mode+' got '+middle)
      assert.deepEqual(await pixel(540,270),[255,255,255,255],'Backdrop cannot leak into a mask')
      if(mode==='normal'){
        await page.tap('#layers > div:nth-child(3) button:first-child')
        await tap('editLayer')
        assert.equal(await page.isChecked('#clipBelow'),true)
        await tap('clipBelow')
        assert.deepEqual(await pixel(540,270),[192,128,64,255])
        await page.selectOption('#layerBlend','multiply')
        assert.deepEqual(await pixel(450,270),[48,64,48,255])
        await tap('clipBelow')
        await page.locator('#layerPanel').getByRole('button',{name:'Done'}).tap()
      }
      await page.tap('#layers > div:nth-child(2) button:last-child')
      assert.deepEqual(await pixel(450,270),[255,255,255,255],'Hidden parent hides its clipped child')
    }

    await open('alpha.animancy',[{alphaLock:true}],[[patch(0xff000080)]])
    const r=await page.locator('#paper').boundingBox()
    const at=x=>r.x+x*r.width/960
    await page.mouse.move(at(435),r.y+r.height/2)
    await page.mouse.down()
    await page.mouse.move(at(560),r.y+r.height/2,{steps:10})
    assert.equal((await pixel(530,270))[3],0,'Preview must respect transparency')
    await page.mouse.up()
    const painted=await pixel(470,270)
    assert.ok(painted[0]<100&&Math.abs(painted[3]-128)<2)
    assert.deepEqual(await pixel(530,270),[0,0,0,0])
    await tap('undo')
    assert.deepEqual(await pixel(470,270),[255,0,0,128])
    await tap('redo')
    assert.deepEqual(await pixel(470,270),painted)
    await tap('editLayer')
    assert.ok(await page.isChecked('#alphaLock'))
    await tap('alphaLock')
    await page.locator('#layerPanel').getByRole('button',{name:'Done'}).tap()
    assert.deepEqual(await pixel(530,270),[0,0,0,0],'Turning off alpha lock must not reveal hidden strokes')
    await page.tap('#menus > button:first-child')
    const [png]=await Promise.all([page.waitForEvent('download'),tap('png')])
    const file=await readFile(await png.path())
    const exported=await page.evaluate(async url=>{
      const image=new Image()
      image.src=url
      await image.decode()
      const c=document.createElement('canvas')
      c.width=image.width;c.height=image.height
      const ctx=c.getContext('2d')
      ctx.drawImage(image,0,0)
      return [470,530].map(x=>ctx.getImageData(x,270,1,1).data[3])
    },'data:image/png;base64,'+file.toString('base64'))
    assert.deepEqual(exported,[128,0])
    console.log('Clip Below, modes, locked alpha, undo, redo, PNG passed')
  }finally{await browser.close()}
}
checkCompositing().catch(err=>{console.error(err);process.exitCode=1})
