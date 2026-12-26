// Optional browser smoke test. Run after node offline.mjs with Playwright and Chrome.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const sizes=[[744,1133],[820,1180],[834,1194],[834,1210],[1024,1366],[1032,1376]]
async function verify(page,width,height){
  await page.setViewportSize({width,height})
  await page.waitForTimeout(100)
  const {clipped,w,h}=await page.evaluate(()=>{
    const clipped=[]
    for(const el of document.querySelectorAll('body,.toolbar,.strip,#timeline,#toolGrid,aside,#colors')){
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
  assert(w>400&&h>225)
  const tap=id=>page.tap('#'+id)
  if(width===744){
    assert.equal(await page.locator('#colors button').count(),26) // 24 presets and two picker buttons
    for(const selector of ['#paletteIcon','.ink-current']){
      await page.tap(selector)
      assert(await page.isVisible('#colorDialog'))
      await page.tap('#colorDialog button[type=button]')
    }
  }
  await tap('select')
  assert(await page.isVisible('#clearBox'))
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
}
async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({hasTouch:true,isMobile:true})
    page.setDefaultTimeout(2300)
    page.on('pageerror',e=>{throw e})
    page.on('dialog',d=>d.accept())
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    for(const [a,b] of sizes){
      await verify(page,a,b)
      await verify(page,b,a)
      await verify(page,b,a-100)
    }
    await scrub(page)
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
