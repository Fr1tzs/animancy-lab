// node scripts/orbit-performance.cjs [older.html] [Animancy.html]
// Run on an isolated standalone build. The readback includes canvas work,
// not the input device, event queue, UI overlays or display compositor.
const {chromium}=require('playwright')
const {readFileSync}=require('node:fs')
const assert=require('node:assert/strict')

function orbitTrial(mode){
  const stage={...newStage(),model:'box',dollVisible:true,final:true}
  stage.plane={mode,depth:mode==='world'?1.2:0}
  stage.pose.object={x:.55,y:1.2,z:1.5}
  stage.pose.scale=.45
  const state=changeCel(fresh(),()=>Array.from({length:12},(_,i)=>({
    color:'#ec1933',size:18,opacity:.82,erase:false,
    points:Array.from({length:9},(_,j)=>({x:440+j*120,y:300+i*44+35*Math.sin(j+i),pressure:1,time:j}))
  })))
  const {width,height}=state.project
  const ink=raster(state.project,0)
  const ctx=document.createElement('canvas').getContext('2d')
  ctx.canvas.width=width
  ctx.canvas.height=height
  const samples=[]
  function render(i,dragging){
    const t=i*Math.PI/12
    const yaw=15*i-180,pitch=40*Math.sin(2*t),r=6
    const a=yaw*Math.PI/180,b=pitch*Math.PI/180
    const {doll}=stage.pose
    const pose={...stage.pose,yaw,pitch,turn:75*Math.cos(t),
      camera:{x:doll.x-r*Math.sin(a)*Math.cos(b),y:doll.y+1.1-r*Math.sin(b),z:doll.z-r*Math.cos(a)*Math.cos(b)},
      leftArm:-52+24*Math.sin(t),rightElbow:37*Math.cos(t),
      depthAngles:{leftArm:25*Math.sin(2*t),rightElbow:30*Math.cos(t)}}
    // Older builds restrict camera travel on file load. Compare rendering
    // the same view even if an older UI could not reach that angle.
    const project={...state.project,stage:{...stage,pose}}
    const start=performance.now()
    previewStage(ctx,{...state,project},ink,dragging)
    ctx.getImageData(width/2,height/2,1,1)
    if(i>=0&&dragging)samples.push(performance.now()-start)
    return project
  }
  for(let i=-4;i<24;i++)render(i,true)
  const start=performance.now()
  const project=render(15,false)
  ctx.getImageData(1,1,1,1)
  const release=performance.now()-start
  const data=ctx.getImageData(0,0,width,height).data
  const output=stageOutput(project,0,ink).getContext('2d').getImageData(0,0,width,height).data
  let red=0
  for(let i=0;i<data.length;i+=4){
    if(data[i]>175&&data[i+1]<100)red++
    for(let j=i;j<i+4;j++)if(data[j]!==output[j])throw Error(mode+' release/export mismatch')
  }
  if(!red)throw Error(mode+' ink missing on release')
  return {samples,release,red}
}

// The timing path intentionally drives the older build beyond its UI limits.
// Check the cutaway and grazing-angle fixes on the final build only.
function verifyProjection(){
  const stage={...newStage(),light:100,low:false}
  const width=960,height=540
  const make=()=>{
    const canvas=document.createElement('canvas')
    canvas.width=width
    canvas.height=height
    return canvas.getContext('2d',{willReadFrequently:true})
  }
  const paper=make(),ink=make()
  ink.fillStyle='#d42b3d'
  ink.fillRect(0,0,width,height)
  const orbit=(yaw,pitch,r)=>{
    const a=yaw*Math.PI/180,b=pitch*Math.PI/180
    const camera={x:-r*Math.sin(a)*Math.cos(b),y:2-r*Math.sin(b),z:-r*Math.cos(a)*Math.cos(b)}
    // Align both kinds of sheet at Z=0 for the same inverse-projection test.
    return {...stage.pose,camera,yaw,pitch,object:{x:0,y:2,z:1},turn:0}
  }
  const room=(yaw,pitch)=>{
    drawRoom(paper,stage,orbit(yaw,pitch,12),undefined,false)
    return paper.getImageData(width/2,height/2,1,1).data.slice(0,3).join(',')
  }
  if(room(0,80)!=='237,244,250')throw Error('Floor covers the view from below')
  if(room(180,0)!=='195,218,233')throw Error('Rear wall covers the open front')
  if(room(90,0)===room(-90,0))throw Error('Missing opposing wall tints')
  const views=[[90,0,2.5],[-90,0,2.5],[89.9,0,2.5],[-89.9,0,2.5],[35,-80,12],[45,80,2.5],[180,0,6]]
  for(const mode of ['world','object'])for(const [yaw,pitch,r] of views){
    const pose=orbit(yaw,pitch,r)
    stage.plane={mode,depth:0}
    paper.clearRect(0,0,width,height)
    drawPlane(paper,stage,pose,ink.canvas)
    const data=paper.getImageData(0,0,width,height).data
    let expected=0,missing=0,extra=0
    for(let x=1;x<width;x+=5)for(let y=1;y<height;y+=5){
      const hit=unprojectPlane({x:x+.5,y:y+.5},stage.plane,pose,width,height)
      const visible=data[(width*y+x)*4+3]>127
      const margin=hit?Math.min(hit.x,width-hit.x,hit.y,height-hit.y):-Infinity
      // Allow for antialiasing at the outermost texels.
      if(margin>2){
        expected++
        if(!visible)missing++
      }else if(margin< -2&&visible)extra++
    }
    if(missing+extra>expected*.02)throw Error([mode,yaw,pitch,r,expected,missing,extra].join(' '))
  }
}

async function run(){
  const paths=process.argv.length>2?process.argv.slice(2):['Animancy.html']
  // A GPU canvas may switch backends on readback and round colors
  // differently from the export canvas. Pin both for exact comparisons.
  const browser=await chromium.launch({channel:'chrome',args:['--disable-accelerated-2d-canvas']})
  try{
    const pages=[]
    for(const path of paths){
      const html=readFileSync(path,'utf8')
      const code=html.slice(html.indexOf('>',html.indexOf('<script'))+1,html.indexOf('function setupStagePanel'))
      const page=await browser.newPage()
      await page.addScriptTag({content:code+'\nwindow.orbitTrial='+orbitTrial+'\nwindow.verifyProjection='+verifyProjection})
      pages.push({path,page})
    }
    console.log(browser.version(),'software Canvas, 1920x1080, 3 trials of 24 orbit steps, 12 ink strokes, doll and box')
    for(const mode of ['camera','world','object']){
      const rows=pages.map(info=>({...info,moves:[],releases:[]}))
      for(let trial=0;trial<3;trial++)for(const row of trial%2?[...rows].reverse():rows){
        const {samples,release}=await row.page.evaluate(mode=>window.orbitTrial(mode),mode)
        assert.equal(samples.length,24)
        row.moves.push(...samples)
        row.releases.push(release)
      }
      const ms=(values,q)=>values.sort((a,b)=>a-b)[Math.ceil(values.length*q)-1].toFixed(2)
      for(const {path,moves,releases} of rows){
        console.log(path,mode,'median',ms(moves,.5),'p95',ms(moves,.95),'release',ms(releases,.5),'ms')
      }
    }
    await pages.at(-1).page.evaluate(()=>window.verifyProjection())
    console.log('Release/export pixels, exterior views and grazing-angle projections passed')
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
