// Test the guide overlay independently of the ink canvas and downloaded PNG.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const {readFile}=require('node:fs/promises')

async function check(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({hasTouch:true,viewport:{width:1133,height:744}})
    page.setDefaultTimeout(8000)
    page.on('pageerror',e=>{throw e})
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    const tap=id=>page.tap('#'+id)
    const view=()=>page.tap('#menus > button:nth-of-type(3)')
    const guides=async()=>{await view();await tap('guides')}
    const close=()=>page.tap('#guideSettings button:last-child')
    const pixels=()=>page.locator('#paper').evaluate(c=>c.toDataURL())
    const blank=await pixels()
    await guides()
    await tap('gridGuide')
    await page.selectOption('#gridStep','48')
    await tap('perspectiveGuide')
    await page.fill('#guideAcross','30')
    await page.fill('#guideHorizon','25')
    await page.selectOption('#mirrorAxis','both')
    await close()
    await page.reload()
    assert.equal(await page.locator('#guideOverlay path').count(),3)
    assert.match(await page.getAttribute('#perspectiveLines','d'),/M576 270L/)
    assert.match(await page.getAttribute('#gridLines','d'),/^M48 0V1080/)
    assert.equal(await pixels()===blank,true,'guides must never become ink')
    for(const command of ['rotate','flipView','more','fit']){
      await view()
      await page.locator('#commands-View button').filter({hasText:({
        rotate:'Rotate view',flipView:'Flip view',more:'Zoom in',fit:'Reset view'
      })[command]}).tap()
      const overlay=await page.locator('#guideOverlay').boundingBox()
      const paper=await page.locator('#paper').boundingBox()
      for(const prop of ['width','height','x','y'])assert(Math.abs(paper[prop]-overlay[prop])<.5,command)
    }
    const bounds=await page.locator('#paper').boundingBox()
    await page.mouse.click(bounds.x+bounds.width/4,bounds.y+bounds.height/4)
    const counts=await page.locator('#paper').evaluate(canvas=>{
      const ctx=canvas.getContext('2d')
      return [480,1440].flatMap(x=>[270,810].map(y=>ctx.getImageData(x,y,1,1).data[3]))
    })
    assert(counts.every(alpha=>alpha>0),'four mirrored brush marks')
    await tap('undo')
    assert.equal(await pixels()===blank,true,'mirrors undo as a group')
    await page.tap('#menus > button:first-child')
    const [file]=await Promise.all([page.waitForEvent('download'),tap('png')])
    const png=(await readFile(await file.path())).toString('base64')
    const clean=await page.evaluate(async encoded=>{
      const image=new Image()
      image.src='data:image/png;base64,'+encoded
      await image.decode()
      const c=document.createElement('canvas')
      c.width=image.width;c.height=image.height
      const ctx=c.getContext('2d')
      ctx.drawImage(image,0,0)
      return !ctx.getImageData(0,0,c.width,c.height).data.some(v=>v!==0)
    },png)
    assert(clean,'the PNG stays fully transparent with guides enabled')
    await page.setViewportSize({width:744,height:1133})
    await guides()
    await tap('disableGuides')
    await close()
    assert(await page.isHidden('#guideOverlay'))
    console.log('Grid, perspective, view transforms, mirrored ink, undo and guide-free PNG passed')
  }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
