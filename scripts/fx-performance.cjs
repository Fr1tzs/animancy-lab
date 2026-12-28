// Run after node offline.mjs. Optionally pass a second saved build to
// compare the two under the same Chrome process in alternating order.
const {chromium}=require('playwright')
const {readFileSync}=require('node:fs')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')

// Instrument a private standalone copy, never the application itself.
// A measured step includes the actual move, requested preview and pixel
// readback. Exclude rAF scheduling and real digitizer latency.
function effectProbe(tool){
  const sample=(x,y)=>({x,y,pressure:1,tiltX:0,tiltY:0,time:0})
  const initial=changeCel(fresh(),()=>Array.from({length:240},(_,i)=>({
    color:i%2?'#2277cc':'#ba6351',size:30,opacity:.9,erase:false,
    points:Array.from({length:12},(_,k)=>sample(60+(i%40)*45,90+Math.floor(i/40)*155+k*14))
  })))
  fx.show(tool)
  document.querySelector('#fxSize').value='80'
  if(tool==='blend')document.querySelector('#fxPreset').value='marker'
  const now=()=>performance.now()
  const previous=window.requestAnimationFrame
  let pending,point=sample(100,260)
  window.requestAnimationFrame=cb=>{pending=cb;return -1}
  const draw=()=>{
    if(!pending)throw Error('Missing preview')
    const paint=pending
    pending=undefined
    paint()
    ctx.getImageData(point.x,point.y,1,1)
  }
  try{
    // Warm the current frame cache as in a normally visible drawing.
    ctx.drawImage(raster(initial.project,0),0,0)
    ctx.getImageData(1,1,1,1)
    const start=now()
    fx.begin(tool,point,initial)
    draw()
    const down=now()-start
    const moves=[]
    for(let i=1;i<=24;i++){
      point=sample(100+65*i,260+22*i)
      const t=now()
      fx.move(point)
      draw()
      moves.push(now()-t)
    }
    const t=now()
    const result=fx.end(point)
    if(!result||result.project.frames[0].cels[0].length<=240)throw Error('No marks')
    const final=raster(result.project,0)
    final.getContext('2d').getImageData(1,1,1,1)
    const up=now()-t
    return {down,moves,up}
  }finally{
    window.requestAnimationFrame=previous
  }
}

async function run(){
  const builds=process.argv.length>2?process.argv.slice(2):['Animancy.html']
  const browser=await chromium.launch({channel:'chrome'})
  const rows={}
  try{
    console.log(browser.version(),'1920×1080, 240 strokes, 24 moves, 3 trials per tool')
    for(let i=0;i<3;i++)for(const path of i%2?[...builds].reverse():builds){
      for(const tool of ['soft','blend']){
        const url=pathToFileURL(resolve(path)).href
        const html=readFileSync(path,'utf8').replace('</script>',()=>';window.fxTrial='+effectProbe+'</script>')
        const page=await browser.newPage({viewport:{width:1440,height:900}})
        await page.route(url,r=>r.fulfill({contentType:'text/html',body:html}))
        await page.goto(url)
        const row=await page.evaluate(name=>window.fxTrial(name),tool)
        assert.equal(row.moves.length,24)
        ;(rows[path+' '+tool]??=[]).push(row)
        await page.close()
      }
    }
    const percentile=(list,p)=>Number(list.sort((a,b)=>a-b)[Math.ceil(p*list.length)-1].toFixed(2))
    for(const [name,list] of Object.entries(rows)){
      const moves=list.flatMap(r=>r.moves)
      console.log(JSON.stringify({name,downMs:percentile(list.map(r=>r.down),.5),moveMs:percentile(moves,.5),
        moveP95Ms:percentile(moves,.95),releaseMs:percentile(list.map(r=>r.up),.5)}))
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
