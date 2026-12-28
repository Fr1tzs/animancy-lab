const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
async function check(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({viewport:{width:1133,height:744}})
    page.on('pageerror',err=>{throw err})
    page.setDefaultTimeout(14000)
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    const tap=id=>page.click('#'+id)
    const image=()=>page.locator('#paper').evaluate(p=>p.getContext('2d').getImageData(0,0,p.width,p.height).data.filter((_,i)=>i%4===3).reduce((a,b)=>a+b,0))
    const blank=await image()
    assert.equal(await page.locator('#pencil,#magic,#sketchOptions,#sketchExport').count(),0)
    await tap('brush')
    await tap('paper')
    const sketch=await image()
    assert.notEqual(sketch,blank)
    await tap('undo')
    assert.equal(await image(),blank)
    await tap('redo')
    assert.equal(await image(),sketch)
    await page.click('#layers > div:last-child button:last-child')
    assert.equal(await image(),blank)
    await page.click('#layers > div:last-child button:last-child')
    await tap('dropper')
    await tap('paper')
    assert.equal(await page.getAttribute('#brush','aria-pressed'),'true')
    await tap('addLayer')
    await tap('bucket')
    await page.selectOption('#referenceLayer','Ink 1')
    await tap('zoom')
    await tap('paper')
    assert.equal(await page.textContent('#fit'),'125%')
    await tap('fit')
    for(const include of [false,true]){
      await page.click('#layers > div:first-child button:last-child')
      await tap('save')
      const [file]=await Promise.all([page.waitForEvent('download'),tap('savePng')])
      const bytes=await require('node:fs/promises').readFile(await file.path())
      const alpha=await page.evaluate(async encoded=>{
        const img=new Image()
        img.src='data:image/png;base64,'+encoded
        await img.decode()
        const canvas=document.createElement('canvas')
        canvas.width=img.width;canvas.height=img.height
        const context=canvas.getContext('2d')
        context.drawImage(img,0,0)
        const pixels=context.getImageData(0,0,img.width,img.height).data
        let sum=0
        for(let i=3;i<pixels.length;i+=4)sum+=pixels[i]
        return sum
      },bytes.toString('base64'))
      assert.equal(alpha,include?sketch:blank)
    }
    console.log('Visibility, undo, picker, reference, zoom and PNG inclusion passed')
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
