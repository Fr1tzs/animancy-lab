// Optional browser smoke test. Run after node offline.mjs with Playwright and Chrome.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const sizes=[[744,1133],[820,1180],[834,1194],[834,1210],[1024,1366],[1032,1376]]
async function verify(page,width,height){
  await page.setViewportSize({width,height})
  await page.waitForTimeout(100)
  const canvas=()=>page.locator('#paper').boundingBox()
  await page.tap('#brush')
  const original=await canvas()
  if(width<=1080){
    await page.selectOption('#brushStyles select','marker')
  }else{
    await page.tap('#brushStyles button[value=marker]')
  }
  assert.equal(await page.inputValue('#brushStyles select'),'marker')
  assert.equal(await page.getAttribute('#brushStyles button[value=marker]','aria-pressed'),'true')
  await page.tap('#bucket')
  assert.deepEqual(await canvas(),original,'Bucket moved the canvas')
  assert(await page.isHidden('#brushStyles'))
  assert(await page.isVisible('#bucketOptions'))
  for(const id of ['gaps','visible','under']){
    await page.tap('#'+id)
    assert.equal(await page.getAttribute('#'+id,'aria-pressed'),'true')
    await page.tap('#'+id)
  }
  const options=await page.locator('#bucketOptions').boundingBox()
  assert(options.x>=0&&options.x+options.width<=width)
  await page.tap('#erase')
  const {clipped,w,h}=await page.evaluate(()=>{
    const clipped=[]
    for(const el of document.querySelectorAll('body,.toolbar,.tool-options,#erasers,.strip,#timeline,#toolGrid,aside,#colors')){
      if(el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2)clipped.push(el.id||el.className||el.tagName)
    }
    for(const el of document.querySelectorAll('button,input:not([hidden])')){
      const r=el.getBoundingClientRect()
      if(!r.width||el.closest('dialog,[hidden]'))continue
      if(!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))clipped.push(el.id||el.title)
    }
    const r=document.querySelector('#paper').getBoundingClientRect()
    return {clipped,w:Math.round(r.width),h:Math.round(r.height)}
  })
  console.log(width,height,w,h,clipped)
  assert.deepEqual(clipped,[])
  assert.deepEqual(await canvas(),original,'Eraser moved the canvas')
  assert(w>400&&h>225)
  const tap=id=>page.tap('#'+id)
  if(width===744){
    assert.equal(await page.locator('#colors button').count(),14) // 12 presets and two picker buttons
    for(const selector of ['#paletteIcon','.ink-current']){
      await page.tap(selector)
      assert(await page.isVisible('#colorDialog'))
      await page.tap('#colorDialog .ink-actions button[type=button]')
    }
  }
  assert(await page.isVisible('.tool-options #erasers'))
  await tap('objects')
  assert(await page.isDisabled('#size')&&await page.isDisabled('#opacity'))
  await tap('brush')
  assert(await page.isHidden('#erasers')&&await page.isEnabled('#size'))
  await tap('erase')
  assert.equal(await page.getAttribute('#objects','aria-pressed'),'true')
  await tap('pixels')
  assert(await page.isEnabled('#size')&&await page.isEnabled('#opacity'))
  await tap('select')
  assert(await page.isVisible('#rectangle')&&await page.isVisible('#lasso'))
  assert.deepEqual(await canvas(),original,'Selection moved the canvas')
  await tap('lasso')
  await tap('brush')
  await tap('select')
  assert.equal(await page.getAttribute('#lasso','aria-pressed'),'true')
  await tap('rectangle')
  assert.equal(await page.getAttribute('#rectangle','aria-pressed'),'true')
  await tap('brush')
  const r=await page.locator('#paper').boundingBox()
  await page.touchscreen.tap(Math.round(r.x+r.width/2),Math.round(r.y+r.height/2))
  await tap('undo')
  await tap('redo')
  await tap('blank')
  await tap('play')
  await page.waitForTimeout(140)
  assert.equal(await page.getAttribute('#play','aria-label'),'Stop')
  await tap('play')
  await tap('remove')
  await tap('addLayer')
  await tap('removeLayer')
  await tap('save')
  await tap('cancelSave')
  await page.tap('#menus > button:nth-of-type(3)')
  await tap('penOptions')
  await page.tap('#penSettings button')
}
async function favorites(page){
  await page.setViewportSize({width:1133,height:644})
  const swatch=page.locator('.ink-saved .ink-swatch')
  const active=()=>page.getAttribute('.ink-current','title')
  const start=await active()
  await page.tap('#paletteIcon')
  await page.fill('.ink-hex','34ab67')
  await page.tap('#saveColor')
  assert(await page.isDisabled('#saveColor'))
  assert.equal(await swatch.count(),1)
  await page.tap('.ink-actions button[type=button]')
  assert.equal(await active(),start)
  await page.tap('#brushStyles button[value=ink]')
  await page.reload()
  assert.equal(await page.getAttribute('#brushStyles button[value=ink]','aria-pressed'),'true')
  await page.tap('#bucket')
  await page.tap('.ink-current')
  await swatch.tap()
  assert.equal(await page.inputValue('.ink-hex'),'#34AB67')
  await page.tap('.ink-actions button[type=submit]')
  assert.match(await active(),/#34AB67/)
  assert(await page.isVisible('#bucketOptions'))
  await page.tap('#paletteIcon')
  await page.tap('#removeColor')
  assert.equal(await swatch.count(),0)
  await page.tap('.ink-actions button[type=button]')
  assert.match(await active(),/#34AB67/)
  await page.reload()
  await page.tap('#paletteIcon')
  assert.equal(await swatch.count(),0)
  await page.tap('.ink-actions button[type=button]')
}

async function scrub(page){
  await page.tap('#blank')
  await page.tap('#blank')
  const c=await page.context().newCDPSession(page)
  const touch=async(type,i)=>{
    const r=await page.locator('#frames button').nth(i).boundingBox()
    await c.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[
      {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),id:0}]})
  }
  await touch('touchStart',0)
  await page.waitForTimeout(440)
  assert.equal(await page.innerText('#position'),'Frame 1 / 3')
  await touch('touchMove',1)
  await touch('touchEnd',1)
  assert.equal(await page.innerText('#position'),'Frame 2 / 3')
  for(const [width,height] of [[1133,744],[744,1133]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(100)
    const first=await page.locator('#frames button').first().boundingBox()
    const last=await page.locator('#frames button').last().boundingBox()
    const left=await page.locator('.onion-handle.before').boundingBox()
    const right=await page.locator('.onion-handle.after').boundingBox()
    assert(Math.abs(left.x-first.x)<1)
    assert(Math.abs(right.x+right.width-last.x-last.width)<1)
  }
}
async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({hasTouch:true,isMobile:true})
    page.setDefaultTimeout(2300)
    page.on('pageerror',e=>{throw e})
    page.on('dialog',d=>d.accept())
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    await favorites(page)
    async function checkSliders(size,opacity){
      assert.equal(await page.inputValue('#size'),String(size))
      assert.equal(await page.inputValue('#opacity'),String(opacity))
      assert.equal(await page.innerText('#px'),size+' px')
      assert.equal(await page.innerText('#pct'),opacity+'%')
    }
    await page.fill('#size','6')
    await page.fill('#opacity','43')
    await page.tap('#erase')
    await checkSliders(12,100)
    await page.fill('#size','89')
    await page.fill('#opacity','75')
    await page.tap('#objects')
    await page.tap('#brush')
    await checkSliders(6,43)
    await page.reload()
    await checkSliders(6,43)
    await page.keyboard.press('e')
    await page.tap('#pixels')
    await checkSliders(89,75)
    await page.keyboard.press('b')
    await checkSliders(6,43)
    for(const mode of ['objects','pixels']){
      await page.tap('#erase')
      await page.tap('#'+mode)
      await page.reload()
      await page.keyboard.press('e')
      assert.equal(await page.getAttribute('#'+mode,'aria-pressed'),'true')
    }
    for(const [a,b] of sizes){
      await verify(page,a,b)
      await verify(page,b,a)
      await verify(page,b,a-100)
    }
    await scrub(page)
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
