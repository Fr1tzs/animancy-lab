// Generate synthetic runner poses, then exercise the real file, playback and export paths.
const {chromium}=require('playwright')
const {newStage}=require('../src/stage.ts')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const fs=require('node:fs/promises')
function runner(i){
  const x=205+i*11,t=i*Math.PI/6,y=270-12*Math.abs(Math.sin(t))
  const mark=points=>({size:9,opacity:1,erase:false,color:'#ef1036',
    points:points.map(([x,y],time)=>({x,y,time,tiltX:0,tiltY:0,pressure:.8}))})
  const lines=[mark([[x,y],[x+14,y-72]]),mark(Array.from({length:19},(_,i)=>
    [x+15+16*Math.cos(i*Math.PI/9),y-91+16*Math.sin(i*Math.PI/9)]))]
  for(const a of [1,-1]){
    const step=a*Math.sin(t)*42
    lines.push(mark([[x,y],[x+step,y+38],[x+step*1.5-18,y+72-Math.max(0,-a*Math.cos(t))*28]]))
    lines.push(mark([[x+12,y-58],[x+10-step,y-26],[x+40-step,y-40]]))
  }
  return lines
}
async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1133,height:744}})
    p.setDefaultTimeout(12000)
    p.on('pageerror',error=>{throw error})
    await p.goto(pathToFileURL(resolve('Animancy.html')).href)
    const stage={...newStage(),final:true,model:'box',dollVisible:true,plane:{mode:'world',depth:0}}
    const frames=Array.from({length:48},(_,i)=>({hold:1,cels:[runner(i)],
      stageKey:i===0||i===47?{...stage.pose,yaw:i===0?-5:5,turn:i*2}:undefined}))
    const project={formatVersion:1,width:960,height:540,layers:[{name:'Runner',visible:true}],fps:24,stage,frames}
    const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.click('#openFile')])
    await picker.setFiles({name:'Runner.animancy',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))})
    await p.waitForFunction(()=>document.querySelector('#position').innerText.includes('48'))
    await p.click('#play')
    const result=await p.evaluate(async()=>{
      const start=performance.now()
      const seen=new Set()
      while(performance.now()-start<2000){
        await new Promise(requestAnimationFrame)
        seen.add(document.querySelector('#position').innerText)
      }
      const data=document.querySelector('#paper').getContext('2d').getImageData(0,0,960,540).data
      let red=0,opaque=0
      for(let i=0;i<data.length;i+=4){
        if(data[i]>200&&data[i+1]<75)red++
        if(data[i+3]===255)opaque++
      }
      return {red,opaque,seen:seen.size}
    })
    console.log(result)
    assert(result.red>200&&result.opaque>300000&&result.seen>1)
    await p.click('#play')
    for(const id of ['projectFile','videoFile']){
      await p.click('#save')
      const [download]=await Promise.all([p.waitForEvent('download'),p.click('#'+id)])
      const data=await fs.readFile(await download.path())
      if(id==='projectFile')assert.deepEqual(JSON.parse(data).stage,stage)
      else assert.equal(data.toString('ascii',4,8),'ftyp')
    }
    console.log('Room playback, keyed runner, editable stage and MP4 passed')
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
