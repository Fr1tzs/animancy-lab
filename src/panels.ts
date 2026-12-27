import type {Preferences} from './platform.ts'

// A panel follows the pointer continuously. Only the two usable endpoints
// persist so a narrow device never inherits a half-hidden row of buttons.
export function setupPanels(preferences:Preferences,busy:()=>boolean){
  for(const grip of document.querySelectorAll<HTMLButtonElement>('.panel-grip')){
    const dock=grip.parentElement!
    const viewport=dock.querySelector<HTMLElement>('.panel-window')!
    const id=grip.getAttribute('aria-controls')!
    const panel=document.getElementById(id)!
    const side=id==='toolbox'
    const dimension=side?'width':'height'
    const key='animancy-folded-'+id
    let folded=preferences.get(key)==='yes'
    let drag:{pointer:number,start:number,size:number,moved:boolean}|undefined
    const coordinate=(e:PointerEvent)=>side?e.clientX:-e.clientY

    function render(){
      viewport.style.removeProperty(dimension)
      dock.classList.remove('squashing')
      dock.classList.toggle('folded',folded)
      grip.setAttribute('aria-expanded',String(!folded))
      const action=(folded?'Show ':'Collapse ')+id
      grip.setAttribute('aria-label',action)
      const direction=side?(folded?'right':'left'):(folded?'up':'down')
      grip.title=action+' (tap or drag '+direction+')'
    }
    function settle(next:boolean){
      drag=undefined
      if(next!==folded)preferences.set(key,next?'yes':'no')
      folded=next
      render()
    }
    render()
    // On touch, a compatibility click after reflow can hit the newly
    // exposed frame or tool. Pointer-up already handled the tap.
    grip.addEventListener('touchend',e=>e.preventDefault(),{passive:false})
    grip.onpointerdown=e=>{
      if(drag||busy()||e.button!==0||!e.isPrimary)return
      grip.setPointerCapture(e.pointerId)
      drag={pointer:e.pointerId,start:coordinate(e),size:panel.getBoundingClientRect()[dimension],moved:false}
    }
    grip.onpointermove=e=>{
      if(!drag||drag.pointer!==e.pointerId)return
      const delta=coordinate(e)-drag.start
      if(!drag.moved&&Math.abs(delta)<5)return
      drag.moved=true
      dock.classList.add('squashing')
      const size=(folded?0:drag.size)+delta
      viewport.style[dimension]=Math.max(0,Math.min(drag.size,size))+'px'
    }
    grip.onpointerup=e=>{
      if(!drag||drag.pointer!==e.pointerId)return
      const delta=coordinate(e)-drag.start
      const toward=folded?delta:-delta
      const tap=!drag.moved&&Math.abs(delta)<5
      settle(tap||toward>=Math.min(52,drag.size*.4)?!folded:folded)
    }
    grip.onpointercancel=grip.onlostpointercapture=e=>{
      if(drag?.pointer===e.pointerId)settle(folded)
    }
    // Pointer releases already toggled. Keep native keyboard and assistive clicks.
    grip.onclick=e=>{if(e.detail===0&&!busy()&&!drag)settle(!folded)}
    grip.onkeydown=e=>{
      // A focused grip owns Space even if the pointer is still over the canvas.
      if(e.code==='Space')e.stopPropagation()
      if(e.key==='Escape'&&drag){e.stopPropagation();settle(folded)}
    }
    window.addEventListener('blur',()=>{if(drag)settle(folded)})
  }
}
