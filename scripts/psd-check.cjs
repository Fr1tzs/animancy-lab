const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')

async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({hasTouch:true,viewport:{width:1133,height:644}})
    page.setDefaultTimeout(5000)
    page.on('pageerror',error=>{throw error})
    page.on('dialog',d=>d.accept())
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    const tap=id=>page.tap('#'+id)
    const file=Buffer.from('3842505300010000000000000003000000010000000200080003'+
      '0000000000000000000000000000ff0000ff0000','hex')
    const importFile=async buffer=>{
      await page.tap('#menus > button:first-child')
      const [chooser]=await Promise.all([page.waitForEvent('filechooser'),tap('importPsd')])
      await chooser.setFiles({name:'art.psd',mimeType:'image/vnd.adobe.photoshop',buffer})
    }
    await importFile(file)
    await page.getByText('art.psd',{exact:true}).waitFor()
    const pixels=()=>page.locator('#paper').evaluate(c=>Array.from(c.getContext('2d').getImageData(479,269,2,1).data))
    const expected=[255,0,0,255,0,255,0,255]
    assert.deepEqual(await pixels(),expected)
    await importFile(file.subarray(0,26))
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Incomplete PSD'))
    assert.deepEqual(await pixels(),expected)
    console.log('PSD composite pixels matched. Invalid PSD preserved the current drawing.')
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
