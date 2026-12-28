const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const {readFile}=require('node:fs/promises')
const {projectPoint,planePoint}=require('../src/space.ts')
async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try {
    const page=await browser.newPage({viewport:{width:1133,height:744},hasTouch:true})
    page.on('pageerror',e=>{throw e})
    page.setDefaultTimeout(6000)
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    await page.click('[aria-controls=commands-Animation]')
    await page.click('#openStage')
    await page.selectOption('#stagePlane','world')
    await page.fill('#stageYaw','12')
    await page.click('#foldStage')
    const r=await page.locator('#paper').boundingBox()
    const x=r.x+r.width*.38,y=r.y+r.height*.43
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+42,y+36,{steps:9})
    await page.mouse.up()
    await page.click('#save')
    const [dl]=await Promise.all([page.waitForEvent('download'),page.click('#projectFile')])
    const saved=JSON.parse(await readFile(await dl.path(),'utf8'))
    const {width,height,stage,assets}=saved
    const point=assets[0].points[0]
    const pos=planePoint(point,stage.plane,stage.pose,width,height)
    const projected=projectPoint(pos,stage.pose,width,height)
    assert(Math.abs(projected.x/width*r.width+r.x-x)<2)
    assert(Math.abs(projected.y/height*r.height+r.y-y)<2)
    console.log('World-plane brush contacts project back within 2 CSS pixels')
    if(process.env.STUDIO_SNAPSHOT)await page.screenshot({path:process.env.STUDIO_SNAPSHOT})
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
