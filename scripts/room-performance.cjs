// Compare standalone builds in one Chrome process. Pass the older one first.
const {chromium}=require('playwright')
const {readFileSync}=require('node:fs')
const assert=require('node:assert/strict')

function roomTrial(mode,count,software){
  const live=mode==='draw'
  const stage={...newStage(),final:true,model:'box',dollVisible:true}
  stage.pose.object={x:1.1,y:2,z:1}
  stage.pose.turn=0
  stage.pose.scale=.47
  if(mode==='world'){
    stage.plane.mode='world'
    stage.pose.yaw=9
  }
  let s=setStage(fresh(),stage)
  const {width,height}=s.project
  const view=document.createElement('canvas')
  view.width=width;view.height=height
  const ctx=view.getContext('2d')
  if(mode!=='blank'&&!live){
    const line={size:50,opacity:1,erase:false,color:'#fc1432',points:[300,800].map(x=>({x,y:300,pressure:1}))}
    s=changeCel(s,()=>[line])
  }
  const source=raster(s.project,0)
  const times=[]
  const frame=(i,dragging)=>{
    const pose={...stage.pose,leftArm:-20-4*i,leftElbow:-2*i,turn:3*i}
    pose.object={...pose.object,x:1.1+.025*i}
    const state=live?s:setStage(s,{...stage,pose})
    if(live){
      ctx.clearRect(0,0,width,height)
      ctx.fillStyle='#fc1432';ctx.fillRect(300,300,50+25*i,50)
    }
    const start=performance.now()
    previewStage(ctx,state,live?view:source,dragging)
    ctx.getImageData(width/2,height/2,1,1)
    if(i>0&&dragging)times.push(performance.now()-start)
    return state
  }
  frame(0,true)
  const first=view.toDataURL()
  for(let i=1;i<=count;i++)frame(i,true)
  if(first===view.toDataURL())throw Error('Dragged pose did not move')
  if(live&&ctx.getImageData(330,325,1,1).data[0]!==252)throw Error('Lost live stroke on blank drawing')
  const state=frame(count,false)
  const resting=view.toDataURL()
  const final=stageOutput(state.project,0,source).toDataURL()
  if(software&&!live&&resting!==final)throw Error('Released drawing differs from export: '+mode)
  return {times,resting,final}
}

async function compareSurface([a,b]){
  const read=async url=>{
    const image=new Image()
    image.src=url
    await image.decode()
    const canvas=document.createElement('canvas')
    canvas.width=image.width;canvas.height=image.height
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(image,0,0)
    return ctx.getImageData(0,0,canvas.width,canvas.height).data
  }
  const [x,y]=await Promise.all([read(a),read(b)])
  let delta=0,max=0
  for(let i=0;i<x.length;i++){
    const change=Math.abs(x[i]-y[i])
    delta+=change
    max=Math.max(max,change)
  }
  return {mean:delta/x.length,max}
}

async function run(){
  const paths=process.argv.slice(2)
  if(!paths.length)paths.push('Animancy.html')
  // Force software Canvas for byte comparisons. Default GPU Canvas can switch
  // to software after reads, making the two surfaces round pixels differently.
  const software=!process.env.ROOM_DEFAULT_CANVAS
  const browser=await chromium.launch({channel:'chrome',args:software?['--disable-accelerated-2d-canvas']:[]})
  try{
    const pages=[]
    for(const path of paths){
      const page=await browser.newPage()
      // Load the real rendering modules without any editor UI or animation timers.
      const html=readFileSync(path,'utf8')
      const code=html.slice(html.indexOf('>',html.indexOf('<script'))+1,html.indexOf('function setupStagePanel'))
      await page.addScriptTag({content:code+'\nwindow.roomTrial='+roomTrial})
      pages.push(page)
    }
    console.log(browser.version(),software?'software':'default','1920x1080, 12 direct moves, median and p95 including pixel readback')
    for(const mode of ['blank','ink','world','draw']){
      let reference
      for(const [i,page] of pages.entries()){
        const row=await page.evaluate(([mode,sw])=>window.roomTrial(mode,12,sw),[mode,software])
        if(reference){
          for(const name of ['resting','final']){
            if(reference[name]===row[name])continue
            const delta=await page.evaluate(compareSurface,[reference[name],row[name]])
            console.log(mode,name,delta)
            assert.ok(software?delta.max===0:delta.mean<.1,mode+' changed '+name+' pixels')
          }
        }else reference=row
        row.times.sort((a,b)=>a-b)
        const ms=p=>row.times[Math.ceil(row.times.length*p)-1].toFixed(1)
        console.log(paths[i],mode,ms(.5),ms(.95))
      }
    }
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
