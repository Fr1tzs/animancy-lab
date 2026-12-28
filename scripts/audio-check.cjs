// Synthetic test signal only. Chrome uses a private, fake microphone device.
const {chromium}=require('playwright')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const {readFile}=require('node:fs/promises')
const assert=require('node:assert/strict')

function fixture(){
  const rate=48000,count=rate*2
  const wav=Buffer.alloc(44+count*2)
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8)
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
  wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32)
  wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(count*2,40)
  for(let i=0;i<count;i++)wav.writeInt16LE(Math.sin(i*2*Math.PI*300/rate)*12000,44+2*i)
  return wav
}
async function verifyAudio(){
  const browser=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']})
  try{
    const page=await browser.newPage({hasTouch:true,viewport:{width:1133,height:744}})
    page.setDefaultTimeout(8000)
    page.on('pageerror',error=>{throw error})
    await page.goto(pathToFileURL(resolve('Animancy.html')).href)
    const tap=id=>page.tap('#'+id)
    async function panel(){
      await page.tap('button[aria-controls=commands-Animation]')
      await tap('audio')
    }
    async function number(selector,value){
      await page.fill(selector,String(value))
      await page.press(selector,'Tab')
    }
    async function save(id){
      await tap('save')
      const [file]=await Promise.all([page.waitForEvent('download'),tap(id)])
      return readFile(await file.path())
    }

    // A ten-second short with two five-second holds.
    await number('#fps',24)
    await number('#hold',120)
    await tap('paper')
    await tap('blank')
    await number('#hold',120)
    await tap('paper')
    await panel()
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),tap('importSound')])
    await picker.setFiles({name:'signal.wav',mimeType:'audio/wav',buffer:fixture()})
    await page.locator('#soundRows legend').waitFor()
    await number('#soundRows label:nth-of-type(3) input',.25)
    await number('#soundRows label:nth-of-type(4) input',.5)
    await tap('listenSound')
    assert.equal(await page.textContent('#listenSound'),'Stop preview')
    await tap('listenSound')
    await tap('soundDone')
    await tap('play')
    await tap('play')
    const saved=JSON.parse(await save('projectFile'))
    assert.equal(saved.audio[0].start,5)
    assert.equal(saved.audio[0].fadeIn,.25)
    assert.equal(saved.audio[0].fadeOut,.5)

    const mp4=await save('videoFile')
    assert.ok(mp4.includes('mp4a')&&mp4.includes('avc1'))
    const result=await page.evaluate(async bytes=>{
      const binary=Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))
      const decoder=new OfflineAudioContext(1,1,48000)
      const buffer=await decoder.decodeAudioData(binary.buffer)
      const samples=buffer.getChannelData(0)
      const peak=at=>{
        const start=Math.round(at*buffer.sampleRate)
        return samples.subarray(start,start+1024).reduce((n,v)=>Math.max(n,Math.abs(v)),0)
      }
      return [buffer.duration,peak(1),peak(5.75),peak(9)]
    },mp4.toString('base64'))
    assert.ok(Math.abs(result[0]-10)<.1&&result[1]<.01&&result[2]>.1&&result[3]<.01,JSON.stringify(result))
    console.log('Ten-second video with timed AAC, fades and project save passed',result)
    await panel()
    await tap('recordSound')
    await page.locator('#recordSound',{hasText:'Stop recording'}).waitFor()
    await page.waitForTimeout(550)
    await tap('recordSound')
    await page.locator('#soundRows legend',{hasText:'Voice'}).waitFor()
    await tap('soundDone')
    await tap('undo')
    const afterUndo=JSON.parse(await save('projectFile'))
    assert.equal(afterUndo.audio.length,1)
    console.log('Simulated voice capture and undo passed')
  }finally{await browser.close()}
}
verifyAudio().catch(error=>{console.error(error);process.exitCode=1})
