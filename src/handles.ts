import {available,onionFrames,type OnionRange,type Side} from './onion.ts'

export function setupHandles(list:HTMLElement, range:OnionRange, change:(side:Side,count:number)=>void) {
  const rail=document.createElement('div')
  rail.className='onion-rail'
  list.after(rail)
  let index=0
  let marked:HTMLElement[]=[]
  let dragging=false
  rail.hidden=true

  // The gap between thumbnails is part of the distance for each frame.
  function pitch(){
    return list.children[index].getBoundingClientRect().width+parseFloat(getComputedStyle(list).columnGap)
  }
  function limit(side:Side){return available(side,index,list.childElementCount)}
  function count(side:Side){return Math.min(range[side],limit(side))}
  function set(side:Side,value:number){
    const next=Math.max(0,Math.min(limit(side),value))
    if(next!==count(side))change(side,next)
  }

  function handle(side:Side) {
    const before=side==='before'
    const sign=before?-1:1
    const thumb=document.createElement('div')
    thumb.className='onion-handle '+side
    thumb.tabIndex=0
    thumb.setAttribute('role','slider')
    thumb.setAttribute('aria-label',before?'Previous drawings':'Next drawings')
    thumb.setAttribute('aria-valuemin','0')
    thumb.title='Drag to adjust '+(before?'previous':'next')+' drawings. Drag to the current drawing to hide this side.'
    rail.append(thumb)

    thumb.onkeydown=e=>{
      const n=count(side)
      const keys:Record<string,number>={ArrowLeft:n-sign,ArrowRight:n+sign,ArrowUp:n+1,ArrowDown:n-1,Home:0,End:limit(side)}
      if(!Object.hasOwn(keys,e.key))return
      e.preventDefault()
      e.stopPropagation()
      set(side,keys[e.key])
    }
    thumb.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary||dragging)return
      dragging=true
      thumb.setPointerCapture(e.pointerId)
      const start=count(side), origin=e.clientX+list.scrollLeft
      const width=pitch()
      const bounds=list.getBoundingClientRect()
      let x=e.clientX,raf=0
      function update(){
        const step=Math.round(sign*(x+list.scrollLeft-origin)/width)
        set(side,start+step)
      }
      // Scroll the filmstrip while the pointer rests at an edge on a long range.
      function pan(){
        raf=0
        const direction=x<bounds.left+16?-1:x>bounds.right-16?1:0
        if(!direction || (direction===sign?count(side)===limit(side):count(side)===0))return
        const old=list.scrollLeft
        list.scrollLeft+=direction*6
        if(old===list.scrollLeft)return
        update()
        raf=requestAnimationFrame(pan)
      }
      thumb.onpointermove=move=>{
        if(move.pointerId!==e.pointerId)return
        x=move.clientX
        update()
        if(!raf && Math.abs(x-e.clientX)>4)raf=requestAnimationFrame(pan)
      }
      thumb.onlostpointercapture=()=>{
        dragging=false
        cancelAnimationFrame(raf)
        thumb.onpointermove=null
        revealCurrent()
      }
    }
    return {side,thumb,sign}
  }

  const handles=[handle('before'),handle('after')]
  function revealCurrent(){
    const item=list.children[index]
    if(!item||dragging)return
    const frame=item.getBoundingClientRect(), viewport=list.getBoundingClientRect()
    if(frame.left<viewport.left||frame.right>viewport.right){
      item.scrollIntoView({block:'nearest',inline:'center'})
    }
  }
  function layout(){
    if(rail.hidden)return
    const current=list.children[index].getBoundingClientRect()
    const step=pitch()
    const left=current.left-list.getBoundingClientRect().left
    for(const {side,thumb,sign} of handles){
      if(thumb.hidden)continue
      const width=thumb.offsetWidth
      const x=left+sign*step*count(side)+(sign<0?0:current.width-width)
      const min=sign<0?0:width
      const max=rail.clientWidth-(sign<0?2:1)*width
      const offset=Math.min(max,Math.max(min,x))
      // A pinned handle may land on the current drawing's caption.
      thumb.toggleAttribute('data-pinned',Math.abs(x-offset)>1)
      thumb.style.left=offset+'px'
    }
  }
  list.addEventListener('scroll',layout)
  new ResizeObserver(()=>{revealCurrent();layout()}).observe(list)

  return function show(frame:number,playing:boolean){
    index=frame
    for(const item of marked)delete item.dataset.ghost
    marked=[]
    rail.hidden=playing||!range.enabled||list.childElementCount<2
    if(rail.hidden)return
    for(const sample of onionFrames(range,index,list.childElementCount)){
      const item=list.children[sample.index] as HTMLElement
      item.dataset.ghost=sample.side
      marked.push(item)
    }
    for(const {side,thumb} of handles){
      const n=count(side)
      thumb.hidden=limit(side)===0
      thumb.setAttribute('aria-valuemax',String(limit(side)))
      thumb.setAttribute('aria-valuenow',String(n))
      thumb.textContent=side==='before'?'◀ '+n:n+' ▶'
    }
    layout()
  }
}
