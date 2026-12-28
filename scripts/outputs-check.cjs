// Run after node offline.mjs with Chrome and Playwright.
// The optional FFMPEG path enables an independent MOV decoder check.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {readFile}=require('node:fs/promises')
const {execFileSync}=require('node:child_process')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const {inflateSync}=require('node:zlib')

function pngSample(png){
  assert.equal(png.toString('ascii',1,4),'PNG')
  assert.equal(png[25],6,'Expected RGBA PNG')
  const chunks=[]
  for(let pos=8;pos<png.length;){
    const len=png.readUInt32BE(pos)
    if(png.toString('ascii',pos+4,pos+8)==='IDAT')chunks.push(png.subarray(pos+8,pos+8+len))
    pos+=len+12
  }
  const decoded=inflateSync(Buffer.concat(chunks))
  // The first filtered pixel has no left or upper neighbors.
  assert.equal(decoded[4],0,'Expected a transparent background')
}
async function checkOutputs(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage({hasTouch:true,viewport:{width:1133,height:644}})
    page.setDefaultTimeout(8000)
    page.on('pageerror',error=>{throw error})
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    const tap=id=>page.tap('#'+id)
    const save=async(id,extension)=>{
      await tap('save')
      const [download]=await Promise.all([page.waitForEvent('download'),tap(id)])
      assert.equal(download.suggestedFilename(),'Flipbook.'+extension)
      return download.path()
    }
    await tap('brush')
    await page.tap('#paper')
    await page.fill('#hold','3')
    await page.locator('#hold').blur()
    await tap('blank')

    await page.tap('#layers > div:last-child button:last-child')
    const zip=await readFile(await save('sequenceFile','zip'))
    const end=zip.length-22
    assert.equal(zip.readUInt32LE(end),0x06054b50)
    assert.equal(zip.readUInt16LE(end+10),4)
    const start=30+zip.readUInt16LE(26)
    const first=zip.subarray(start,start+zip.readUInt32LE(18))
    pngSample(first)
    await page.tap('#layers > div:last-child button:last-child')
    const include=await readFile(await save('sequenceFile','zip'))
    const firstInk=include.subarray(start,start+include.readUInt32LE(18))
    pngSample(firstInk)
    assert.notDeepEqual(firstInk,first)
    const path=await save('transparentFile','mov')
    const mov=await readFile(path)
    assert.equal(mov.toString('ascii',4,12),'ftypqt  ')
    const stts=mov.indexOf('stts')
    assert.equal(mov.readUInt32BE(stts+8),2)
    assert.equal(mov.readUInt32BE(stts+16),3)
    assert.equal(mov.readUInt32BE(stts+24),1)
    const mdat=mov.indexOf('mdat')+4
    assert.deepEqual(mov.subarray(mdat,mdat+firstInk.length),firstInk)
    if(process.env.FFMPEG){
      const decoded=execFileSync(process.env.FFMPEG,['-v','error','-i',path,'-vsync','0',
        '-vf','alphaextract','-f','rawvideo','-pix_fmt','gray','-'],{maxBuffer:8*1024*1024})
      const area=1920*1080
      assert.equal(decoded.length,area*2)
      assert(decoded.subarray(0,area).some(alpha=>alpha>0))
      assert(!decoded.subarray(area).some(alpha=>alpha>0))
      console.log('Independent MOV alpha decode passed.')
    }
    console.log('Transparent ZIP and MOV export passed with holds and layer visibility.')
  }finally{await browser.close()}
}
checkOutputs().catch(error=>{console.error(error);process.exitCode=1})
