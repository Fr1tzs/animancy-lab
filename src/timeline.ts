import type {Frame, State} from './project.ts'
import {drawThumbnail} from './render.ts'
import {setupHandles} from './handles.ts'
import type {OnionRange,Side} from './onion.ts'

type TimelineActions = {
  onion: OnionRange
  setRange(side:Side,count:number):void
  selectFrame(index: number): void
  selectLayer(index: number): void
  editLayer(operation: 'add' | 'delete' | 'toggle', index: number): void
}

// The editor owns commands and playback. This view owns the controls, their
// transient focus/scroll state and a small preview for each distinct drawing.
export function setupTimeline(actions: TimelineActions) {
  const root = document.getElementById('timeline')!
  root.innerHTML = `
    <div class="layer-heading">
      <strong><span class="art art-layers" aria-hidden="true"></span>Layers</strong>
      <button id="addLayer" title="Add layer" aria-label="Add layer">+</button>
      <button id="removeLayer" title="Delete selected layer" aria-label="Delete selected layer">−</button>
    </div>
    <div class="strip">
      <div class="transport">
        <button id="play" title="Play" aria-label="Play">
          <span class="art art-play" aria-hidden="true"></span><span class="play-label">Play</span>
        </button>
        <button id="onion" title="Onion skin — drag the purple and coral handles on the filmstrip" aria-label="Onion skin">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <defs><linearGradient id="bulb"><stop stop-color="#b97161"/><stop offset=".4" stop-color="#fbe6d5"/><stop offset="1" stop-color="#a96055"/></linearGradient></defs>
            <g fill="url(#bulb)" stroke="#915956" stroke-width="1"><path d="M15 2C17 14 2 10 2 21C2 33 30 33 30 21C30 11 19 14 17 2Z"/><path d="M16 5C15 14 3 23 16 30C29 23 18 14 16 5Z"/></g>
          </svg><span class="onion-label">Onion skin</span>
        </button>
      </div>
      <div class="timing">
        <label title="Frames per second">FPS <input type="number" id="fps" min="1" max="60"></label>
        <label title="Playback ticks for this drawing">Hold <input type="number" id="hold" min="1" max="120"></label>
      </div>
      <span id="position"></span>
      <div class="frame-order">
        <button id="left" title="Move frame left" aria-label="Move frame left">←</button>
        <button id="right" title="Move frame right" aria-label="Move frame right">→</button>
      </div>
      <div class="frame-edits">
        <button id="blank" title="Add blank frame" aria-label="Add blank frame">+</button>
        <button id="copy" title="Duplicate frame" aria-label="Duplicate frame"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16H2V2H16V5M7 7H21V21H7Z"/></svg></button>
        <button id="remove" title="Delete frame" aria-label="Delete frame"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 6H22M8 6V3H16V6M5 6L6 21H18L19 6M10 9V18M14 9V18"/></svg></button>
      </div>
      <div class="zoom">
        <button id="less" aria-label="Zoom out" title="Zoom out">-</button>
        <input type="range" aria-label="Zoom" id="zoomRange" min="25" max="1000" value="100">
        <button id="more" aria-label="Zoom in" title="Zoom in">+</button>
      </div>
    </div>
    <strong class="timeline-heading">Timeline</strong>
    <div id="layers" role="group" aria-label="Drawing layers"></div>
    <div class="filmstrip">
      <div id="frames" role="group" aria-label="Animation frames"></div>
    </div>`

  const button = (id: string) => root.querySelector<HTMLButtonElement>('#' + id)!
  const layerList = root.querySelector<HTMLElement>('#layers')!
  const frameList = root.querySelector<HTMLElement>('#frames')!
  const showHandles = setupHandles(frameList,actions.onion,actions.setRange)
  const fps = root.querySelector<HTMLInputElement>('#fps')!
  const hold = root.querySelector<HTMLInputElement>('#hold')!
  const counter = root.querySelector<HTMLElement>('#position')!
  const play = button('play')
  const playLabel = play.querySelector<HTMLElement>('.play-label')!
  let selectedLayer = 0
  let activeFrame: Element | undefined
  let layers: State['project']['layers'] | undefined
  let displayed: Frame[] = []
  // Retain buttons for keyboard navigation, handles and scroll geometry.
  // Only visible cells and their immediate neighbors need bitmap storage.
  let source:State['project'] | undefined
  const inView=new Set<HTMLButtonElement>()
  // Never compete with playback for a full-size raster. The active drawing
  // is already cached by paint(). Catch up one unseen neighbor per idle turn.
  const pending=new Set<HTMLButtonElement>()
  let painted:Frame|undefined
  let running=false,queued=false
  let handleState=''
  function schedule(){
    if(queued||running||!pending.size)return
    queued=true
    const drain=()=>{
      queued=false
      if(running)return
      const item=pending.values().next().value
      if(item){
        pending.delete(item)
        if(inView.has(item))thumbnail(item)
      }
      schedule()
    }
    if(typeof requestIdleCallback==='function')requestIdleCallback(drain,{timeout:100})
    else requestAnimationFrame(drain)
  }
  function queue(item:HTMLButtonElement){
    pending.add(item)
    schedule()
  }
  function thumbnail(item:HTMLButtonElement){
    const index=Number(item.dataset.index)
    if(!source?.frames[index])return
    let canvas=item.querySelector('canvas')
    if(!canvas){
      canvas=document.createElement('canvas')
      canvas.width=160
      canvas.height=90
      canvas.setAttribute('aria-hidden','true')
      item.prepend(canvas)
    }
    const context=canvas.getContext('2d')!
    drawThumbnail(context,source,index,source.frames[index]===painted)
  }
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const item=entry.target as HTMLButtonElement
      if(entry.isIntersecting&&item.isConnected){
        inView.add(item)
        queue(item)
      }else{
        pending.delete(item)
        inView.delete(item)
        item.querySelector('canvas')?.remove()
      }
    }
  },{root:frameList,rootMargin:'0px 160px'})
  button('addLayer').onclick = () => actions.editLayer('add', selectedLayer)
  button('removeLayer').onclick = () => actions.editLayer('delete', selectedLayer)

  function renderLayers(state: State) {
    const previous = selectedLayer
    selectedLayer = state.layer
    button('addLayer').disabled = state.project.layers.length >= 24
    button('removeLayer').disabled = state.project.layers.length === 1
    while (layerList.childElementCount > state.project.layers.length) layerList.lastElementChild!.remove()
    state.project.layers.forEach((layer, i) => {
      let row = layerList.children[i]
      if (!row) {
        row = document.createElement('div')
        row.innerHTML = '<button title="Select layer"></button><button title="Toggle visibility"><span aria-hidden="true"></span></button>'
        layerList.append(row)
        row.querySelector('button')!.onclick = () => actions.selectLayer(i)
        row.querySelector<HTMLButtonElement>('button:last-child')!.onclick = () => actions.editLayer('toggle', i)
      }
      const [name, eye] = row.querySelectorAll('button')
      name.textContent = (layer.locked?'🔒 ':'')+(layer.folder?layer.folder+' / ':'')+layer.name
      name.title=name.textContent
      name.setAttribute('aria-pressed', String(i === selectedLayer))
      eye.setAttribute('aria-label', 'Show ' + layer.name)
      eye.setAttribute('aria-pressed', String(layer.visible))
      eye.firstElementChild!.className = layer.visible ? 'art art-eye' : 'art art-hidden'
    })
    if (previous !== selectedLayer) {
      layerList.children[selectedLayer].scrollIntoView({block:'nearest', inline:'nearest'})
    }
  }

  // A quick swipe still scrolls the strip. Hold, then slide to scrub drawings.
  let holdTimer=0,scrubbing=false
  function stopScrub(){
    clearTimeout(holdTimer)
    scrubbing=false
  }
  frameList.addEventListener('touchstart',e=>{
    stopScrub()
    if(e.touches.length!==1)return
    const item=(e.target as Element).closest('button[data-index]')
    if(!item)return
    holdTimer=window.setTimeout(()=>{
      scrubbing=true
      actions.selectFrame(Number(item.getAttribute('data-index')))
    },350)
  },{passive:true})
  frameList.addEventListener('touchmove',e=>{
    if(!scrubbing||e.touches.length!==1||!e.cancelable)return stopScrub()
    e.preventDefault()
    const {clientX,clientY}=e.touches[0]
    const item=document.elementFromPoint(clientX,clientY)?.closest('#frames button[data-index]')
    if(item&&item!==activeFrame)actions.selectFrame(Number(item.getAttribute('data-index')))
  },{passive:false})
  frameList.addEventListener('touchend',e=>{
    if(scrubbing&&e.cancelable)e.preventDefault()
    stopScrub()
  },{passive:false})
  frameList.addEventListener('touchcancel',stopScrub)

  function frameButton(index: number) {
    const item = document.createElement('button')
    item.innerHTML = '<span class="frame-info"></span>'
    item.dataset.index=String(index)
    observer.observe(item)
    item.onclick = () => actions.selectFrame(index)
    item.setAttribute('aria-pressed', 'false')
    frameList.append(item)
    return item
  }

  function renderFrames({project}: State) {
    source=project
    if (layers !== project.layers) {
      layers = project.layers
      displayed = []
    }
    if (displayed === project.frames) return
    while (frameList.childElementCount > project.frames.length){
      const item=frameList.lastElementChild as HTMLButtonElement
      observer.unobserve(item)
      pending.delete(item)
      inView.delete(item)
      item.remove()
    }
    project.frames.forEach((frame, index) => {
      if (displayed[index] === frame) return
      const item = (frameList.children[index] as HTMLButtonElement | undefined) ?? frameButton(index)
      if(inView.has(item))queue(item)
      item.setAttribute('aria-label', 'Frame ' + (index + 1) + ', hold ' + frame.hold)
      item.title=[frame.scene??'Scene 1',frame.tag,frame.key?'Camera key':''].filter(Boolean).join(' · ')
      item.lastElementChild!.textContent = (frame.key?'◆ ':'')+(frame.tag?frame.tag+' ':'')+String(index + 1).padStart(2, '0') + '  ×' + frame.hold
    })
    displayed = project.frames
  }

  // position runs after the visible frame has been painted.
  function position({project, frame}: State, playing: boolean) {
    const playbackChanged=running!==playing
    running=playing
    const current=frameList.children[frame] as HTMLButtonElement
    const changed=painted!==project.frames[frame]
    painted=project.frames[frame]
    if(current&&(pending.delete(current)||changed||!current.querySelector('canvas')))thumbnail(current)
    schedule()
    const length = project.frames.length
    if(playbackChanged||!activeFrame){
      const label = playing ? 'Stop' : 'Play'
      play.title = label
      play.setAttribute('aria-label', label)
      play.setAttribute('aria-pressed', String(playing))
      playLabel.textContent = label
    }
    const positionLabel='Frame ' + (frame + 1) + ' / ' + length
    if(counter.textContent!==positionLabel){
      counter.textContent=positionLabel
      button('left').disabled = frame === 0
      button('right').disabled = frame === length - 1
    }
    const duration=String(project.frames[frame].hold)
    if(hold.value!==duration)hold.value=duration
    if (activeFrame !== current) {
      activeFrame?.setAttribute('aria-pressed', 'false')
      activeFrame = current
      activeFrame.setAttribute('aria-pressed', 'true')
      if(!scrubbing)activeFrame.scrollIntoView({block:'nearest', inline:'nearest'})
    }
    // Handle positioning measures the filmstrip. Reuse its layout when
    // editing a stroke on the same drawing. Scroll and resize events update
    // actual geometry independently in setupHandles.
    const {enabled,before,after}=actions.onion
    const next=[frame,length,playing,enabled,before,after,frameList.style.getPropertyValue('--film-width')].join(':')
    if(handleState!==next){
      handleState=next
      button('onion').setAttribute('aria-pressed',String(enabled))
      showHandles(frame,playing)
    }
  }

  function refresh(state: State) {
    if(layers!==state.project.layers||selectedLayer!==state.layer)renderLayers(state)
    if(displayed.length!==state.project.frames.length){
      button('remove').disabled = state.project.frames.length === 1
      button('blank').disabled = button('copy').disabled = state.project.frames.length >= 1000
    }
    renderFrames(state)
    if(fps.value!==String(state.project.fps))fps.value=String(state.project.fps)
  }

  return {refresh, position}
}
