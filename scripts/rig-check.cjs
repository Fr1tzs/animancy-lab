// Exercise the real pointer capture and save paths, without a test-only UI.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const {readFile}=require('node:fs/promises')

async function check(){
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1440,height:900}})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(5000)
    await p.goto(pathToFileURL(resolve('Animancy.html')).href)
    const click=id=>p.click('#'+id)
    const grip=id=>p.locator('[data-rig="'+id+'"]')
    const rect=async loc=>{
      const r=await loc.boundingBox()
      assert(r)
      return {x:r.x+r.width/2,y:r.y+r.height/2}
    }
    async function drag({x,y},dx,dy,cancel=false){
      await p.mouse.move(x,y)
      await p.mouse.down()
      await p.mouse.move(x+dx,y+dy,{steps:5})
      if(cancel)await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
      await p.mouse.up()
    }
    async function save(){
      await click('save')
      const [file]=await Promise.all([p.waitForEvent('download'),click('projectFile')])
      return JSON.parse(await readFile(await file.path(),'utf8'))
    }
    for(const [width,height] of [[1280,720],[1366,768],[1920,1080],[1440,900]]){
      await p.setViewportSize({width,height})
      await p.waitForTimeout(80)
      const [rail,desk]=await Promise.all(['.history-rail','#desk'].map(s=>p.locator(s).boundingBox()))
      assert(rail.x>=desk.x+desk.width-1)
      for(const id of ['stageObjects','stageDoll','stageCamera','stageEnvironment','undo','redo']){
        const b=await p.locator('#'+id).boundingBox()
        assert(b.y>=rail.y-1&&b.y+b.height<=rail.y+rail.height+1,id+' clipped at '+width)
      }
    }
    await click('stageObjects')
    const initial=await save()
    assert.equal(initial.stage.model,'box')
    const obj=initial.stage.pose
    const turn=await rect(grip('turn')),depth=await rect(grip('depth'))
    await drag({x:turn.x,y:depth.y},42,-45)
    const moved=(await save()).stage.pose
    assert(moved.object.x>obj.object.x&&moved.object.y>obj.object.y)
    await click('undo')
    assert.deepEqual((await save()).stage.pose,obj)
    await click('redo')
    assert.deepEqual((await save()).stage.pose,moved)
    await drag(await rect(grip('turn')),60,0,true)
    assert.deepEqual((await save()).stage.pose,moved)
    await drag(await rect(grip('turn')),60,0)
    await drag(await rect(grip('stretch')),0,-30)
    await drag(await rect(grip('depth')),0,-33)
    await drag(await rect(grip('size')),-28,-25)
    const changed=(await save()).stage.pose
    assert(changed.turn!==obj.turn&&changed.scale<obj.scale&&changed.stretch<obj.stretch&&changed.object.z>obj.object.z)
    await click('stageDoll')
    assert.equal(await p.locator('[data-rig]').count(),9)
    const left=await rect(grip('leftElbow')),right=await rect(grip('rightElbow'))
    await drag({x:(left.x+right.x)/2,y:left.y-15},-30,-44)
    await click('stageKey')
    await drag(await rect(grip('rightWrist')),24,-56)
    await drag(await rect(grip('leftKnee')),-29,0)
    await drag(await rect(grip('leftAnkle')),-20,-31)
    const posed=await save()
    const key=posed.frames[0].stageKey
    assert(key.doll.x<obj.doll.x&&key.doll.y>obj.doll.y)
    assert(Math.abs(key.rightElbow)>1&&Math.abs(key.leftKnee)>1)
    assert(!posed.stage.pose.rightElbow,'edits go to the key')
    assert.equal(posed.assets.length,0,'drags never paint')
    await click('stageDraw')
    assert(await p.isHidden('#rigHandles'))
    await click('stageDraw')
    await click('brush')
    assert(await p.isHidden('#rigHandles'))
    await drag(await rect(p.locator('#paper')),40,-24)
    assert((await save()).assets.length>0)
    await click('stageCamera')
    await click('stageEnvironment')
    await click('stageDoll')
    await click('closeStage')
    assert(await p.isHidden('#rigHandles'))
    assert.deepEqual(errors,[])
    console.log('Desktop rail, direct object and doll gestures, keyframe, Undo/Redo, cancellation, saving and return to drawing passed')
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
