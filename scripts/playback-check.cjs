const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'chrome'})
try{
const p=await b.newPage({viewport:{width:1133,height:744},hasTouch:true,isMobile:true})
p.on('pageerror',e=>{throw e})
await p.goto(require('url').pathToFileURL(process.cwd()+'/Animancy.html').href)
const result=await p.evaluate(()=>{
 const paper=document.querySelector('#paper')
 const rect=paper.getBoundingClientRect()
 const x=rect.x+100,y=rect.y+150
 const draw=(type,X,Y,pressure=.5)=>paper.dispatchEvent(new PointerEvent('pointer'+type,{bubbles:true,clientX:X,clientY:Y,pointerId:1,pointerType:'pen',buttons:type==='up'?0:1,pressure}))
 // Exercise the stylus force path with constant pointer pressure.
 const touch=(type,X,force)=>{const ev=new Event('touch'+type,{bubbles:true});Object.defineProperty(ev,'changedTouches',{value:[{touchType:'stylus',clientX:X,clientY:y,force}]});paper.dispatchEvent(ev)}
 touch('start',x,.1);draw('down',x,y)
 for(let i=1;i<=80;i++){touch('move',x+i*4,.1+i/100);draw('move',x+i*4,y)}
 draw('up',x+320,y,0);touch('end',x+320,0)
 const ctx=paper.getContext('2d')
 return [.2,.8].map(t=>ctx.getImageData((100+320*t)*1920/rect.width,0,1,1080).data.filter((v,i)=>i%4===3&&v>50).length)
})
console.log('Stylus force fallback widths',result)
assert(result[0]<result[1])
// Load 120 separate frame wrappers sharing the same ten drawings.
// Count visible playhead changes, not GPU frames. Never gate CI on wall time.
const layers=Array.from({length:10},(_,i)=>({visible:true,name:'Layer '+i}))
const assets=Array.from({length:500},(_,i)=>({size:4,opacity:.8,erase:false,color:'#243455',points:Array.from({length:12},(_,j)=>({x:i%25*70+j*4,y:Math.floor(i/25)*44+20+j,pressure:.7,time:j,tiltX:0,tiltY:0}))}))
const drawings=layers.map((_,i)=>assets.map((_,j)=>j).slice(i*50,i*50+50))
const frames=Array.from({length:120},()=>({hold:1,cels:drawings.map((_,i)=>i)}))
const payload={width:1920,height:1080,fps:24,formatVersion:3,layers,frames,assets,drawings}
p.on('dialog',d=>d.accept())
// The browser adapter attaches the file handler when Open is invoked.
await p.click('#menus > button:first-child')
const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.click('#open')])
await picker.setFiles({name:'stress.animancy',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))})
await p.waitForFunction(()=>document.querySelector('#position').innerText.includes('120'))
await p.click('#play')
console.log(await p.evaluate(async()=>{
 const t=performance.now();let pos='',changes=0,max=0,last=t
 while(performance.now()-t<3000){
  await new Promise(requestAnimationFrame)
  const next=document.querySelector('#position').innerText
  if(next!==pos){changes++;pos=next;max=Math.max(max,performance.now()-last);last=performance.now()}
 }
 return {changes,max,thumbs:document.querySelectorAll('#frames canvas').length}
}))
await p.click('#play')
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
