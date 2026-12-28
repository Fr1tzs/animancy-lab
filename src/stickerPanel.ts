import type {State,Patch} from './project.ts'
import {placeSticker,saveSticker,stickerPixels} from './stickers.ts'
import {copyRegion} from './render.ts'

export function setupStickers(current:()=>State,commit:(s:State)=>void,capture:()=>Patch|undefined,
                              insert:(patch:Patch)=>void,selected:()=>boolean){
  const panel=document.createElement('dialog')
  panel.className='studioExtra'
  panel.id='stickerPanel'
  panel.innerHTML=`<h2>Sticker book</h2><p>Keep a cutout in this project. Choose a sticker to place it, then drag to move.</p>
    <div class="stickerGrid"></div><output role="status"></output>
    <footer><button id="keepSticker"></button><button id="closeStickers">Done</button></footer>`
  document.body.append(panel)
  const grid=panel.querySelector('.stickerGrid')!
  const feedback=panel.querySelector('output')!
  const keep=panel.querySelector<HTMLButtonElement>('#keepSticker')!
  function show(){
    keep.textContent=selected()?'Save selection':'Save layer artwork'
    grid.replaceChildren()
    const items=current().project.stickers??[]
    feedback.textContent=items.length?'':'Draw on a layer or select part of it to make your first sticker.'
    items.forEach((art,i)=>{
      const cell=document.createElement('div')
      const paste=document.createElement('button')
      const icon=document.createElement('canvas')
      icon.width=art.w
      icon.height=art.h
      icon.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(stickerPixels(art)),art.w,art.h),0,0)
      paste.append(icon)
      paste.setAttribute('aria-label','Place sticker '+(i+1))
      paste.onclick=()=>{
        try{
          const patch=placeSticker(current(),art)
          panel.close()
          insert(patch)
        }catch(e){feedback.textContent=(e as Error).message}
      }
      const remove=document.createElement('button')
      remove.textContent='Remove'
      remove.onclick=()=>{
        const s=current()
        commit({...s,project:{...s.project,stickers:items.filter((_,j)=>j!==i)}})
        show()
      }
      cell.append(paste,remove)
      grid.append(cell)
    })
  }
  keep.onclick=()=>{
    const s=current(),p=s.project
    const piece=selected()?capture():copyRegion(p.frames[s.frame].cels[s.layer],{x:0,y:0,w:p.width,h:p.height})
    if(!piece){feedback.textContent='No artwork here. Choose a layer or selection with visible marks.';return}
    try{commit(saveSticker(s,piece));show()}
    catch(e){feedback.textContent=(e as Error).message}
  }
  document.getElementById('stickers')!.onclick=()=>{show();panel.showModal()}
  document.getElementById('closeStickers')!.onclick=()=>panel.close()
  panel.onkeydown=e=>e.stopPropagation()
}
