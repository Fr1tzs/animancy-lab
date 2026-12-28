// Run after node offline.mjs with Chrome and Playwright.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const {readFile}=require('node:fs/promises')

async function checkEffects(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({viewport:{width:1133,height:744},hasTouch:true})
    page.setDefaultTimeout(5000)
    page.on('pageerror',error=>{throw error})
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    const choose=id=>page.tap('#'+id)
    const slider=(id,value)=>page.locator('#'+id).evaluate((item,v)=>{
      item.value=v
      for(const event of ['input','change'])item.dispatchEvent(new Event(event,{bubbles:true}))
    },value)
    const pixels=()=>page.locator('#paper').evaluate(c=>c.toDataURL())
    const opacity=(x,y)=>page.locator('#paper').evaluate((c,[x,y])=>c.getContext('2d').getImageData(x,y,1,1).data[3],[x,y])
    const drag=async (x,y,dx,dy)=>{
      const r=await page.locator('#paper').boundingBox()
      const x0=r.x+x*r.width/1920,y0=r.y+y*r.height/1080
      await page.mouse.move(x0,y0)
      await page.mouse.down()
      await page.mouse.move(x0+dx*r.width/1920,y0+dy*r.height/1080,{steps:10})
      await page.mouse.up()
    }
    await choose('onion')
    await slider('size',100)
    await drag(400,500,300,0)
    const ink=await pixels()
    await choose('blend')
    await page.selectOption('#fxPreset','marker')
    await drag(570,500,0,160)
    assert.notEqual(await pixels(),ink,'Blend should pull ink onto clear paper')
    await choose('undo')
    assert.equal(await pixels(),ink)
    await choose('erase')
    await choose('soft')
    await slider('fxSize',80)
    await drag(520,500,50,0)
    assert.ok(await opacity(545,500)<16)
    const edge=await opacity(545,525)
    assert.ok(edge>16&&edge<250)
    await choose('undo')
    assert.equal(await pixels(),ink)
    await choose('blend')
    assert.equal(await page.inputValue('#fxPreset'),'marker')
    await choose('erase')
    assert.equal(await page.getAttribute('#soft','aria-pressed'),'true')
    assert.equal(await page.inputValue('#fxSize'),'80')
    await choose('magic')
    await slider('fxCount',4)
    for(const kind of ['trail','living','pulse']){
      await page.selectOption('#fxEffect',kind)
      await drag(900,450,170,65)
      const start=await pixels()
      assert.notEqual(start,ink)
      await page.keyboard.press('ArrowRight')
      assert.notEqual(await pixels(),start,'Effect should animate '+kind)
      if(kind==='living'){
        await choose('save')
        const [file]=await Promise.all([page.waitForEvent('download'),choose('projectFile')])
        const saved=JSON.parse(await readFile(await file.path(),'utf8'))
        assert.equal(saved.frames.length,4)
        assert.ok(saved.assets.every(op=>op.points),'Living lines remain editable')
      }
      await choose('undo')
      assert.equal(await pixels(),ink,'One undo removes all generated marks')
    }
    console.log('Blend, soft eraser and all three Magic Brush effects passed')
  }finally{await browser.close()}
}
checkEffects().catch(error=>{console.error(error);process.exitCode=1})
