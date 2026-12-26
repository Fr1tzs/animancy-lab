import type {Frame, State} from './project.ts'
import {raster} from './render.ts'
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
      <strong>Timeline</strong>
      <div class="transport">
        <button id="play" title="Play" aria-label="Play">
          <span class="art art-play" aria-hidden="true"></span><span class="play-label">Play</span>
        </button>
        <button id="onion" title="Onion skin — drag the purple and coral handles above the drawings" aria-label="Onion skin">
          <span class="art art-onion" aria-hidden="true"></span><span class="onion-label">Onion skin</span>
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
        <button id="copy" title="Duplicate frame">Duplicate</button>
        <button id="remove" title="Delete frame">Delete</button>
        <button id="blank" title="Add blank frame">+ Frame</button>
      </div>
    </div>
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
  let previews = new WeakMap<Frame, HTMLCanvasElement>()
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
      name.textContent = layer.name
      name.setAttribute('aria-pressed', String(i === selectedLayer))
      eye.setAttribute('aria-label', 'Show ' + layer.name)
      eye.setAttribute('aria-pressed', String(layer.visible))
      eye.firstElementChild!.className = layer.visible ? 'art art-eye' : 'art art-hidden'
    })
    if (previous !== selectedLayer) {
      layerList.children[selectedLayer].scrollIntoView({block:'nearest', inline:'nearest'})
    }
  }

  function frameButton(index: number) {
    const item = document.createElement('button')
    item.innerHTML = '<canvas width="160" height="90" aria-hidden="true"></canvas><span class="frame-info"></span>'
    item.onclick = () => actions.selectFrame(index)
    item.setAttribute('aria-pressed', 'false')
    frameList.append(item)
    return item
  }

  function renderFrames({project}: State) {
    // Immutable frame identity lets us reuse unchanged thumbnails. Layer
    // visibility affects every drawing, so changing it invalidates the cache.
    if (layers !== project.layers) {
      layers = project.layers
      displayed = []
      previews = new WeakMap()
    }
    if (displayed === project.frames) return
    while (frameList.childElementCount > project.frames.length) frameList.lastElementChild!.remove()
    project.frames.forEach((frame, index) => {
      if (displayed[index] === frame) return
      const item = frameList.children[index] ?? frameButton(index)
      let thumbnail = previews.get(frame)
      if (!thumbnail) {
        thumbnail = document.createElement('canvas')
        thumbnail.width = 160
        thumbnail.height = 90
        thumbnail.getContext('2d')!.drawImage(raster(project, index), 0, 0, 160, 90)
        previews.set(frame, thumbnail)
      }
      const context = item.querySelector('canvas')!.getContext('2d')!
      context.globalCompositeOperation = 'copy'
      context.drawImage(thumbnail, 0, 0)
      item.setAttribute('aria-label', 'Frame ' + (index + 1) + ', hold ' + frame.hold)
      item.lastElementChild!.textContent = String(index + 1).padStart(2, '0') + '  ×' + frame.hold
    })
    displayed = project.frames
  }

  // Playback changes only the playhead, never the thumbnail cache.
  function position({project, frame}: State, playing: boolean) {
    const length = project.frames.length
    const label = playing ? 'Stop' : 'Play'
    play.title = label
    play.setAttribute('aria-label', label)
    play.setAttribute('aria-pressed', String(playing))
    playLabel.textContent = label
    counter.textContent = 'Frame ' + (frame + 1) + ' / ' + length
    hold.value = String(project.frames[frame].hold)
    button('left').disabled = frame === 0
    button('right').disabled = frame === length - 1
    if (activeFrame !== frameList.children[frame]) {
      activeFrame?.setAttribute('aria-pressed', 'false')
      activeFrame = frameList.children[frame]
      activeFrame.setAttribute('aria-pressed', 'true')
      activeFrame.scrollIntoView({block:'nearest', inline:'nearest'})
    }
    button('onion').setAttribute('aria-pressed', String(actions.onion.enabled))
    showHandles(frame,playing)
  }

  function refresh(state: State) {
    renderLayers(state)
    renderFrames(state)
    fps.value = String(state.project.fps)
    button('remove').disabled = state.project.frames.length === 1
    button('blank').disabled = button('copy').disabled = state.project.frames.length >= 1000
  }

  return {refresh, position}
}
