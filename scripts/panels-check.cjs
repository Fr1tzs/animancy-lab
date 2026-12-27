// Standalone editor, clean browser profile. Run after node offline.mjs.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')

async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({hasTouch:true,viewport:{width:1133,height:744}})
    page.setDefaultTimeout(4000)
    page.on('pageerror',error=>{throw error})
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    const tools=page.locator('[aria-controls=toolbox]'),time=page.locator('[aria-controls=timeline]')
    const desk=()=>page.locator('#desk').boundingBox()
    async function check(toolOpen,timeOpen){
      for(const [grip,open] of [[tools,toolOpen],[time,timeOpen]]){
        assert.equal(await grip.getAttribute('aria-expanded'),String(open),await grip.getAttribute('aria-controls'))
        const id=await grip.getAttribute('aria-controls')
        assert.equal(await page.isVisible('#'+id),open)
        assert(await grip.isVisible())
      }
    }
    async function center(grip){
      const r=await grip.boundingBox()
      return [r.x+r.width/2,r.y+r.height/2]
    }
    const normal=await desk()
    await check(true,true)
    const grip=await tools.boundingBox()
    assert(Math.abs(grip.x+grip.width-normal.x-9)<2,'Left grip should overlap the workspace edge')
    const [x,y]=await center(tools)
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x-21,y)
    assert(Math.abs((await desk()).width-normal.width-21)<2)
    await page.mouse.up()
    await check(true,true)
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x-63,y,{steps:5})
    await page.mouse.up()
    await check(false,true)
    assert((await desk()).width>normal.width+60)

    const cdp=await page.context().newCDPSession(page)
    async function swipe(offset,cancel=false){
      const [x,y]=await center(time)
      const send=(type,dy)=>cdp.send('Input.dispatchTouchEvent',{type,
        touchPoints:dy===undefined?[]:[{x,y:y+dy,id:1}]})
      await send('touchStart',0)
      await send('touchMove',offset/2)
      await send('touchMove',offset)
      await send(cancel?'touchCancel':'touchEnd')
    }
    await swipe(94,true)
    await check(false,true)
    await swipe(94)
    await check(false,false)
    assert((await desk()).height>normal.height+100)
    assert(await page.isDisabled('#undo'))
    await page.reload()
    await check(false,false)
    await page.setViewportSize({width:744,height:1133})
    await swipe(-96)
    await check(false,true)
    await tools.press('Enter')
    await check(true,true)
    await page.click('#blank')
    await page.click('#paper')
    const ink=()=>page.locator('#paper').evaluate(c=>c.toDataURL())
    const before=await ink()
    // A synthetic click after touchend must not hit a newly revealed control.
    for(const grip of [tools,time]){
      await grip.tap()
      await grip.tap()
      await check(true,true)
      assert.equal(await page.getAttribute('#brush','aria-pressed'),'true')
      assert.equal(await page.textContent('#position'),'Frame 2 / 2')
    }
    await time.tap()
    await tools.tap()
    await check(false,false)
    await page.setViewportSize({width:1376,height:1032})
    await time.press('Space')
    await check(false,true)
    const [left,top]=await center(tools)
    await page.mouse.move(left,top)
    await page.mouse.down()
    await page.mouse.move(left+68,top,{steps:4})
    await page.mouse.up()
    await check(true,true)
    assert.equal(await page.textContent('#position'),'Frame 2 / 2')
    assert(before===await ink())
    await page.click('#undo')
    assert(before!==await ink())
    console.log('Panel preview, snap, cancel, persistence, keyboard, touch, orientation and artwork passed')
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
