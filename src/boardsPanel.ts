import {platform} from './browser.ts'
import {shotRaster} from './shot.ts'
import {editFrame,frameAt,type State,type Project} from './project.ts'
import {boardExport,boardLines,boardNote,boardSheet,boardsPerPage,gifRange,flipPage} from './boards.ts'
import {sequenceWriter} from './outputs.ts'

async function renderBoards(p:Project,opacity:number,signal:AbortSignal,progress:(page:number)=>void){
  const count=Math.ceil(p.frames.length/boardsPerPage)
  const zip=sequenceWriter()
  const sheet=document.createElement('canvas')
  sheet.width=1512
  sheet.height=1896
  const ctx=sheet.getContext('2d')!
  for(let page=0;page<count;page++){
    signal.throwIfAborted()
    progress(page+1)
    ctx.clearRect(0,0,sheet.width,sheet.height)
    for(const panel of boardSheet(p,page)){
      const {index,x,y,w,h,title,note}=panel
      // Leave real transparency behind the artwork so the sheet can also
      // be imported as a tracing reference. Keep labels at full opacity.
      ctx.globalAlpha=opacity
      ctx.drawImage(shotRaster(p,index),x,y,w,h)
      ctx.globalAlpha=1
      ctx.fillStyle='#edf4fb'
      ctx.fillRect(x,y+h,w,195)
      ctx.strokeStyle='#557597'
      ctx.strokeRect(x,y,w,h+195)
      ctx.fillStyle='#153353'
      ctx.font='bold 23px sans-serif'
      ctx.fillText(title,x+12,y+h+32,w-24)
      ctx.font='20px sans-serif'
      const lines=boardLines(note,w-24,text=>ctx.measureText(text).width)
      const step=Math.min(24,145/lines.length)
      lines.forEach((text,i)=>ctx.fillText(text,x+12,y+h+42+(i+1)*step,w-24))
    }
    const blob=await new Promise<Blob>((resolve,reject)=>sheet.toBlob(
      value=>value?resolve(value):reject(Error('Could not encode the storyboard.')),'image/png'))
    signal.throwIfAborted()
    if(count===1)return blob
    await zip.add(blob,1)
  }
  return zip.finish()
}

export function setupBoards(current:()=>State,commit:(s:State)=>void,select:(i:number)=>void,status:(s:string)=>void){
  function dialog(id:string,title:string,contents:string){
    const box=document.createElement('dialog')
    box.id=id
    box.className='boardDialog'
    box.setAttribute('aria-label',title)
    box.innerHTML='<h2>'+title+'</h2>'+contents
    document.body.append(box)
    return box
  }
  const board=dialog('boardStudio','Storyboard studio',`
    <div class="boardRow">
      <button id="prevBoard">Previous page</button><output id="boardPage"></output>
      <button id="nextBoard">Next page</button><button id="boardAdd">Add drawing</button>
      <button id="boardDone">Done</button>
    </div>
    <div id="boardCards"></div>
    <div class="boardRow">
      <label><input id="boardHalf" type="checkbox" checked> 50% artwork opacity</label>
      <label><input id="boardSketch" type="checkbox"> Include sketches</label>
      <button id="boardExport"></button>
      <output id="boardInfo" role="status"></output>
    </div>`)
  const byId=(id:string)=>document.getElementById(id)!
  const button=(id:string)=>byId(id) as HTMLButtonElement
  const field=(id:string)=>byId(id) as HTMLInputElement
  const cards=byId('boardCards')
  // Safari may leave the note focused when a button is tapped. Finish its
  // single undo step before opening, exporting or moving the drawing.
  function finishNote(){
    const element=document.activeElement
    if(element instanceof HTMLTextAreaElement&&board.contains(element))element.blur()
  }
  board.addEventListener('click',event=>{
    if(event.target instanceof Element&&event.target.closest('button'))finishNote()
  },true)
  board.addEventListener('cancel',finishNote)
  let page=0
  const pages=()=>Math.ceil(current().project.frames.length/boardsPerPage)
  function includeSketch(id:string){
    const checkbox=field(id)
    checkbox.checked=false
    checkbox.parentElement!.hidden=!current().project.layers.some(l=>l.sketch)
  }
  function displayPage(){
    const {project}=current()
    byId('boardPage').textContent='Page '+(page+1)+' of '+pages()
    button('prevBoard').disabled=!page
    button('nextBoard').disabled=page===pages()-1
    button('boardAdd').disabled=project.frames.length>=1000
    button('boardExport').textContent=pages()===1?'Export PNG':'Export PNGs in ZIP'
    cards.replaceChildren()
    for(const {index,title,note} of boardSheet(project,page)){
      const card=document.createElement('article')
      card.innerHTML=`<button class="boardOpen"><canvas width="352" height="198"></canvas><span></span></button>
        <textarea rows="2" maxlength="180" placeholder="Action or dialogue"></textarea>
        <div class="boardRow"><button>Earlier</button><button>Later</button></div>`
      const open=card.querySelector('button')!
      const notes=card.querySelector('textarea')!
      const [earlier,later]=card.querySelectorAll<HTMLButtonElement>('.boardRow button')
      open.querySelector('span')!.textContent=title
      open.title='Edit drawing '+(index+1)
      open.querySelector('canvas')!.getContext('2d')!.drawImage(shotRaster(project,index),0,0,352,198)
      open.onclick=()=>{board.close();select(index)}
      notes.value=note
      notes.setAttribute('aria-label','Notes for drawing '+(index+1))
      notes.onchange=()=>{
        const state=current(),next=boardNote(state,index,notes.value)
        if(next!==state)commit(next)
      }
      function reorder(direction:'left'|'right'){
        const next=editFrame({...current(),frame:index},direction)
        commit(next)
        page=Math.floor(next.frame/boardsPerPage)
        displayPage()
      }
      earlier.disabled=index===0
      later.disabled=index===project.frames.length-1
      earlier.onclick=()=>reorder('left')
      later.onclick=()=>reorder('right')
      cards.append(card)
    }
    cards.scrollTop=0
  }
  button('storyboard').onclick=()=>{
    page=Math.floor(current().frame/boardsPerPage)
    byId('boardInfo').textContent=''
    includeSketch('boardSketch')
    displayPage()
    board.showModal()
  }
  button('boardAdd').onclick=()=>{
    const state=current()
    const next=editFrame({...state,frame:state.project.frames.length-1},'blank')
    commit(next)
    page=pages()-1
    displayPage()
    cards.lastElementChild?.scrollIntoView({block:'nearest'})
  }
  button('prevBoard').onclick=()=>{page--;displayPage()}
  button('nextBoard').onclick=()=>{page++;displayPage()}

  // Both exports snapshot the project at launch. Stop on Escape or Done,
  // including while the browser is waiting for a PNG encoder.
  function exporter(box:HTMLDialogElement,run:string,done:string,message:string,base:string,
    make:(signal:AbortSignal,progress:(text:string)=>void)=>Promise<Blob>){
    let job:AbortController|undefined
    const progress=(text:string)=>byId(message).textContent=text
    button(done).onclick=()=>{job?.abort();box.close()}
    box.oncancel=()=>job?.abort()
    button(run).onclick=async()=>{
      if(job)return
      job=new AbortController()
      const {signal}=job
      button(run).disabled=true
      button(done).textContent='Cancel'
      try{
        const blob=await make(signal,progress)
        signal.throwIfAborted()
        const extension=blob.type==='image/png'?'png':blob.type==='image/gif'?'gif':'zip'
        if(await platform.save(blob,base+'.'+extension)){
          progress('Download requested')
          status(base+' download requested')
        }
      }catch(error){
        if(!signal.aborted)progress(error instanceof Error?error.message:'Export failed')
      }finally{
        job=undefined
        button(run).disabled=false
        button(done).textContent='Done'
      }
    }
  }
  exporter(board,'boardExport','boardDone','boardInfo','Storyboard',(signal,progress)=>{
    const {project,opacity}=boardExport(current().project,field('boardSketch').checked,field('boardHalf').checked)
    return renderBoards(project,opacity,signal,n=>progress('Rendering page '+n))
  })

  const gif=dialog('gifStudio','GIF maker',`
    <div class="boardRow">
      <label>First drawing <input type="number" id="gifFirst" min="1"></label>
      <label>Last drawing <input type="number" id="gifLast" min="1"></label>
    </div>
    <div class="boardRow">
      <label>Speed <select id="gifSpeed">
        <option value=".25">25%</option><option value=".5">50%</option><option value="1" selected>100%</option>
        <option value="1.5">150%</option><option value="2">200%</option>
      </select></label>
      <label><input id="gifSketch" type="checkbox"> Include sketches</label>
    </div>
    <p>Loops on white without sound. Timing is rounded to hundredths of a second.</p>
    <div class="boardRow"><button id="gifDownload">Export GIF</button><button id="gifDone">Done</button></div>
    <output role="status" id="gifInfo"></output>`)
  button('gifMaker').onclick=()=>{
    const count=String(current().project.frames.length)
    field('gifFirst').max=field('gifLast').max=count
    field('gifFirst').value='1'
    field('gifLast').value=count
    byId('gifInfo').textContent=''
    includeSketch('gifSketch')
    gif.showModal()
  }
  exporter(gif,'gifDownload','gifDone','gifInfo','Animation',(signal,progress)=>{
    const project=gifRange(current().project,field('gifFirst').valueAsNumber,field('gifLast').valueAsNumber,
      Number(field('gifSpeed').value),field('gifSketch').checked)
    return platform.animation(project,'gif',n=>progress('Rendering '+n+' of '+project.frames.length),signal)
  })

  const flip=dialog('flipStudio','Flipbook',`
    <canvas id="flipPaper" aria-label="Swipe or tap either side to turn a page"></canvas>
    <div class="boardRow">
      <button id="flipPrev">Previous</button><button id="flipPlay">Play</button><button id="flipNext">Next</button>
      <input id="flipRange" type="range" aria-label="Drawing" min="1">
      <output id="flipNumber"></output><button id="flipEdit">Edit drawing</button><button id="flipDone">Done</button>
    </div>`)
  const paper=byId('flipPaper') as HTMLCanvasElement
  const range=field('flipRange')
  let index=0,request=0,startX=0
  function display(indexToShow:number){
    const {project}=current()
    index=indexToShow
    const ctx=paper.getContext('2d')!
    ctx.clearRect(0,0,paper.width,paper.height)
    ctx.drawImage(shotRaster(project,index),0,0)
    range.value=String(index+1)
    byId('flipNumber').textContent=(index+1)+' / '+project.frames.length
  }
  function pause(){
    cancelAnimationFrame(request)
    request=0
    button('flipPlay').textContent='Play'
  }
  function flipBy(delta:number){
    pause()
    const length=current().project.frames.length
    display((index+length+delta)%length)
  }
  button('flipbook').onclick=()=>{
    const {frame,project}=current()
    paper.width=project.width;paper.height=project.height
    range.max=String(project.frames.length)
    display(frame)
    flip.showModal()
  }
  button('flipPrev').onclick=()=>flipBy(-1)
  button('flipNext').onclick=()=>flipBy(1)
  range.oninput=()=>{pause();display(range.valueAsNumber-1)}
  paper.onpointerdown=e=>{
    if(!e.isPrimary)return
    pause()
    startX=e.clientX-paper.getBoundingClientRect().left
    paper.setPointerCapture(e.pointerId)
  }
  paper.onpointerup=e=>{
    if(!paper.hasPointerCapture(e.pointerId))return
    const box=paper.getBoundingClientRect()
    display(flipPage(index,current().project.frames.length,startX,e.clientX-box.left,box.width))
  }
  flip.onkeydown=e=>{
    if(e.target===range||!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault()
    flipBy(e.key==='ArrowLeft'?-1:1)
  }
  button('flipPlay').onclick=()=>{
    if(request)return pause()
    const {project}=current()
    const ticks=project.frames.slice(0,index).reduce((n,f)=>n+f.hold,0)
    const start=performance.now()-ticks*1000/project.fps
    function tick(now:number){
      if(!flip.open)return pause()
      const next=frameAt(project,Math.max(0,now-start))
      if(index!==next)display(next)
      request=requestAnimationFrame(tick)
    }
    button('flipPlay').textContent='Pause'
    request=requestAnimationFrame(tick)
  }
  button('flipEdit').onclick=()=>{flip.close();select(index)}
  button('flipDone').onclick=()=>flip.close()
  flip.onclose=()=>{pause();paper.width=paper.height=1}
}
