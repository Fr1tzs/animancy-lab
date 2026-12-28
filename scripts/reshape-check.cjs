// After node offline.mjs, exercise the actual selection controls on the mini layout.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')

async function check(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({hasTouch:true,viewport:{width:1133,height:744}})
    page.setDefaultTimeout(5000)
    page.on('pageerror',error=>{throw error})
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    const tap=id=>page.tap('#'+id)
    async function drag(x,y,u,v){
      const rect=await page.locator('#paper').boundingBox()
      const move=(x,y)=>page.mouse.move(rect.x+rect.width*x/1920,rect.y+rect.height*y/1080,{steps:12})
      await move(x,y)
      await page.mouse.down()
      await move(u,v)
      await page.mouse.up()
    }
    async function ink(y,expected){
      const alpha=await page.locator('#paper').evaluate((canvas,y)=>{
        const pixels=canvas.getContext('2d').getImageData(893,y-7,14,14).data
        return pixels.some((v,i)=>i%4===3&&v>40)
      },y)
      assert.equal(alpha,expected,'visible pixel near 900, '+y)
    }
    await tap('onion')
    await page.fill('#size','24')
    await drag(500,500,1300,500)
    await tap('select')
    const select=()=>drag(400,200,1400,800)
    await select()
    await tap('warpArea')
    await drag(900,500,900,600)
    await ink(500,false)
    await ink(600,true)
    await tap('undo')
    await ink(500,true)
    await select()
    await tap('adjustLine')
    await drag(900,500,900,400)
    await ink(500,false)
    await ink(400,true)
    await tap('cutArt')
    await ink(400,false)
    await tap('pasteArt')
    await ink(400,true)
    await page.keyboard.press('Control+x')
    await ink(400,false)
    await page.keyboard.press('Control+v')
    await ink(400,true)
    await tap('clearBox')
    await tap('erase')
    await tap('objects')
    await drag(900,310,900,480)
    await ink(400,false)
    console.log('Warp, line adjust, cut, paste and editable strokes passed')
  }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
