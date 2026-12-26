// Build a standalone diagnostic page from the same editor. No runtime hooks in production.
import {readFileSync,writeFileSync} from 'node:fs'
function measure(){
  const time=()=>performance.now()
  const stroke=i=>({
    size:9,color:'#262477',opacity:0.8,erase:i%13===0,
    points:Array.from({length:12},(_,j)=>({x:120+i%20*73+j*8,y:80+Math.floor(i/20)*90+j*3,
      time:j,pressure:.65,tiltX:0,tiltY:0}))
  })
  const p=book.current.project
  const cel=Array.from({length:160},(_,i)=>stroke(i))
  p.frames=Array.from({length:120},(_,i)=>({hold:1,cels:[[stroke(i)]]}))
  p.frames[0].cels=[cel]
  onion.enabled=false
  const start=time()
  refresh()
  const open=time()-start
  const before=time()
  for(let i=0;i<7;i++)prepare(p,0,0,onion)
  const prepareMs=(time()-before)/7
  const t=time()
  for(let i=0;i<60;i++)paint()
  const cached=(time()-t)/60
  const summary={openMs:Math.round(open),prepareMs:+prepareMs.toFixed(2),cachedMs:+cached.toFixed(2),
    thumbnailCanvases:document.querySelectorAll('#frames canvas').length}
  const panel=document.createElement('pre')
  panel.id='benchmark'
  panel.style.cssText='position:fixed;top:18%;left:10%;background:white;color:black;padding:12px;z-index:20'
  setTimeout(()=>{
    summary.thumbnailCanvases=document.querySelectorAll('#frames canvas').length
    panel.textContent=JSON.stringify(summary,null,2)
    document.body.append(panel)
  },300)
}
writeFileSync('benchmark.html',readFileSync('Animancy.html','utf8').replace('</script>',()=>`\n;(${measure})()\n</script>`))
