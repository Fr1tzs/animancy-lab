// Run after node offline.mjs. Only the isolated test page gains these probes.
const {chromium}=require('playwright')
const {readFileSync}=require('node:fs')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const url=pathToFileURL(resolve('Animancy.html')).href
const dense={name:'dense',frames:48,layers:4,strokes:180,shared:false}
const cases=[
  {name:'light',frames:12,layers:1,strokes:8,shared:false},
  {name:'shared',frames:120,layers:4,strokes:30,shared:true},
  {name:'unique',frames:120,layers:4,strokes:30,shared:false},
  dense,
  {...dense,name:'dense720',height:720},
  {...dense,name:'dense540',height:540},
  {...dense,name:'dense-no-thumbnails',skipThumbnails:true}
]

// Inject in the standalone module scope. No debug API or test artwork ships.
function probes(){
  const now=()=>performance.now()
  const next=()=>new Promise(requestAnimationFrame)
  const results={}
  function timed(fn){
    const t=now()
    fn()
    return now()-t
  }
  const percentile=(values,q)=>values.sort((a,b)=>a-b)[Math.ceil(values.length*q)-1]
  async function load({frames,layers,strokes,shared,height=1080}){
    const scale=height/1080
    const drawing=f=>Array.from({length:layers},(_,l)=>Array.from({length:strokes},(_,i)=>({
      size:9*scale,color:'#243455',opacity:.8,erase:false,
      points:Array.from({length:12},(_,j)=>({
        x:(50+(i*157+l*31+f*7)%1660+j*9)*scale,y:(50+(i*83+l*223)%900+j*4)*scale,
        time:j,pressure:.7,tiltX:0,tiltY:0
      }))
    })))
    const common=shared?drawing(0):null
    const project={formatVersion:1,width:1920*scale,height,fps:24,
      layers:Array.from({length:layers},(_,i)=>({name:'Layer '+i,visible:true})),
      frames:Array.from({length:frames},(_,i)=>({hold:1,cels:common??drawing(i)}))}
    let file
    results.encodeMs=timed(()=>{file=projectBlob(project)})
    results.fileMiB=file.size/1048576
    const t=now()
    const restored=await readProject(file)
    results.decodeMs=now()-t
    onion.enabled=false
    results.refreshMs=timed(()=>replaceProject({project:restored,layer:0,frame:0},'Benchmark'))
    await next()
    await next()
    await next()
  }
  async function playback(){
    const play=document.querySelector('#play')
    const start=now()
    play.click()
    const gaps=[]
    let last=start,frame=0
    while(now()-start<2000){
      await next()
      if(frame!==book.current.frame){
        const t=now()
        gaps.push(t-last)
        last=t
        frame=book.current.frame
      }
    }
    results.changesPerSec=gaps.length*1000/(now()-start)
    results.gapP95Ms=percentile(gaps,.95)
    play.click()
    select(0)
    await next()
    await next()
    // Sample a reverse pass longer than the cache, then repeat one cached paint.
    const p=book.current.project
    const paintAt=i=>{book.current={...book.current,frame:i};paint()}
    const samples=[]
    for(let i=1;i<=10;i++){
      const index=p.frames.length-1-i
      samples.push(timed(()=>raster(p,index)))
      await next()
    }
    results.rasterMedianMs=percentile(samples,.5)
    paintAt(0)
    results.cachedMs=timed(()=>{for(let i=0;i<20;i++)paint()})/20
    results.thumbnails=document.querySelectorAll('#frames canvas').length
    // Logical RGBA storage only. Canvas backing stores are outside the JS heap.
    const surfaces=new Set([paper,...[layerBuffer,ink,replay,below,active,above,ghosts,thumbLayer,thumbMask].map(c=>c.canvas),
      ...cache.values(),...spare,...document.querySelectorAll('#frames canvas')])
    results.canvasMiB=[...surfaces].reduce((n,c)=>n+c.width*c.height*4,0)/1048576
    await next()
  }
  function fills(){
    const bytes=new Uint8ClampedArray(1920*1080*4)
    for(const bounded of [false,true]){
      if(bounded)for(let y=0;y<1080;y++)bytes[(y*1920+960)*4+3]=255
      for(const gaps of [false,true]){
        const samples=[]
        for(let i=0;i<3;i++)samples.push(timed(()=>{
          const patch=bucketPatch(bytes,1920,1080,20,20,'#336699',{gaps,tolerance:0,visible:false,under:false})
          if(patch?.w!==(bounded?960:1920)||patch.h!==1080)throw Error('Fill failed')
        }))
        results[(bounded?'half_':'')+(gaps?'gapFillMs':'fillMs')]=percentile(samples,.5)
      }
    }
  }
  function trace(){
    // Capture the oldest pending input in each batch. The editor submits
    // the upper layer last. This excludes compositor and screen latency.
    onion.enabled=true
    paint()
    const moves=[],downs=[],ups=[]
    let start,phase
    for(const type of ['pointerdown','pointermove','pointerup']){
      desk.addEventListener(type,e=>{
        if(type==='pointermove'&&!e.buttons)return
        if(type!=='pointermove'||start===undefined){start=now();phase=type}
      },true)
    }
    const draw=ctx.drawImage.bind(ctx)
    ctx.drawImage=(...args)=>{
      draw(...args)
      if(start!==undefined&&args[0]===above.canvas){
        if(phase==='pointermove')moves.push(now()-start)
        if(phase==='pointerdown')downs.push(now()-start)
        start=undefined
      }
    }
    document.addEventListener('pointerup',()=>{if(phase==='pointerup'){ups.push(now()-start);start=undefined}})
    window.finishTrace=()=>({...results,firstDownMs:downs[0],downs:downs.length,ups:ups.length,moves:moves.length,
      moveMedianMs:percentile(moves,.5),moveP95Ms:percentile(moves,.95),upMedianMs:percentile(ups,.5)})
  }
  async function save(){
    const start=now()
    const pending=platform.encodeProject(book.current.project)
    results.dispatchMs=now()-start
    const blob=await pending
    results.saveMs=now()-start
    if(blob.size<results.fileMiB*1048576)throw Error('Incomplete save')
  }
  window.bench={load,playback,fills,trace,save}
}

async function trial(browser,fixture){
  const page=await browser.newPage({viewport:{width:1133,height:744}})
  try{
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    let html=readFileSync('Animancy.html','utf8').replace('</script>',()=>';('+probes+')()</script>')
    // Keep layout, scrolling and observer events intact. Disable just thumbnail
    // generation in a control run and fail if the instrumentation stops matching.
    if(fixture.skipThumbnails){
      const hook=/function thumbnail\(item\s*\)\s*\{/
      assert(hook.test(html))
      html=html.replace(hook,match=>match+' return;')
    }
    await page.route(url,r=>r.fulfill({contentType:'text/html',body:html}))
    await page.goto(url)
    assert.deepEqual(errors,[])
    await page.waitForFunction(()=>!!window.bench)
    const cdp=await page.context().newCDPSession(page)
    async function heap(){
      await cdp.send('HeapProfiler.collectGarbage')
      return (await cdp.send('Runtime.getHeapUsage')).usedSize/1048576
    }
    const empty=await heap()
    await page.evaluate(f=>window.bench.load(f),fixture)
    const heapMiB=await heap()
    await page.evaluate(()=>window.bench.playback())
    await page.evaluate(()=>window.bench.trace())
    const box=await page.locator('#paper').boundingBox()
    for(let i=0;i<3;i++){
      const y=box.y+100+i*70
      await page.mouse.move(box.x+80,y)
      await page.mouse.down()
      await page.mouse.move(box.x+480,y,{steps:24})
      await page.evaluate(()=>new Promise(requestAnimationFrame))
      await page.mouse.up()
    }
    if(fixture.name==='light')await page.evaluate(()=>window.bench.fills())
    if(fixture.name==='dense')await page.evaluate(()=>window.bench.save())
    const data=await page.evaluate(()=>window.finishTrace())
    assert.deepEqual(errors,[])
    assert.equal(data.downs,3)
    assert.equal(data.ups,3)
    assert(data.moves>=12&&data.changesPerSec>0&&(fixture.skipThumbnails?data.thumbnails===0:data.thumbnails>0))
    const row={...data,heapMiB,heapDeltaMiB:heapMiB-empty}
    for(const k in row){assert(Number.isFinite(row[k]),k);row[k]=+row[k].toFixed(2)}
    return row
  }finally{await page.close()}
}

async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    console.log(JSON.stringify({chrome:browser.version(),os:process.platform,viewport:'1133x744',cases}))
    const rows={}
    for(let i=0;i<3;i++)for(const fixture of (i%2?[...cases].reverse():cases)){
      const row=await trial(browser,fixture)
      console.log(JSON.stringify({trial:i+1,name:fixture.name,...row}))
      ;(rows[fixture.name]??=[]).push(row)
    }
    for(const [name,list] of Object.entries(rows)){
      const median={name}
      for(const k in list[0])median[k]=list.map(r=>r[k]).sort((a,b)=>a-b)[1]
      console.log(JSON.stringify({median}))
    }
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
