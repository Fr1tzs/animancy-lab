import {newStage,setStage,keyStage,stageAt,frameDoll,orbitDoll,defaultInclination,type BoneKey,type Stage,type StagePose} from './stage.ts'
import type {State} from './project.ts'
import {parseMesh} from './mesh.ts'

function stageClamp(value:number,low:number,high:number){
  return Math.max(low,Math.min(high,value))
}

// Movement follows the viewed direction. The lift control always follows
// world up so artists can change height without changing their aim.
export function flyStage(pose:StagePose,side:number,lift:number,forward:number):StagePose{
  const yaw=pose.yaw*Math.PI/180,pitch=pose.pitch*Math.PI/180
  const along=forward*Math.cos(pitch),{x,y,z}=pose.camera
  // Retain the original front-room limits for old camera shots. A free
  // camera moved behind the set must not jump to the front on a keypress.
  const free=pose.orbit||x< -3||x>3||y<.5||y>4.5||z< -10||z> -4
  const limit=(n:number,low:number,high:number)=>free?stageClamp(n,-32,32):stageClamp(n,low,high)
  return {...pose,camera:{
    x:limit(x+side*Math.cos(yaw)+along*Math.sin(yaw),-3,3),
    y:limit(y+lift+forward*Math.sin(pitch),.5,4.5),
    z:limit(z-side*Math.sin(yaw)+along*Math.cos(yaw),-10,-4)
  }}
}

// A room has a single resting pose until its first key. Once animated,
// editing a drawing creates or updates only that drawing's pose.
export function editStagePose(s:State,pose:StagePose){
  if(!s.project.stage)return s
  if(s.project.frames.some(f=>!!f.stageKey))return keyStage(s,pose)
  return setStage(s,{...s.project.stage,pose})
}

export function stageDepth(value:number,snap:boolean){
  return stageClamp(snap?Math.round(value*4)/4:value,-2,2)
}

// Ask for explicit rights for each file. This is an artist's declaration,
// not an automatic license lookup. Read only local geometry, never textures.
export async function importStageModel(room:Stage,file:Pick<File,'name'|'size'|'text'>,license:string,confirmed:boolean):Promise<Stage>{
  if(!confirmed||!['Original','CC0','Licensed'].includes(license))throw Error('Choose a license and confirm your rights.')
  if(!/\.obj$/i.test(file.name)||file.size>2*1024*1024)throw Error('Choose an OBJ up to 2 MiB.')
  const mesh=parseMesh(await file.text(),file.name,license)
  return {...room,model:'mesh',mesh}
}

export function setupStagePanel(current:()=>State,commit:(s:State)=>void,paint:()=>void,redraw:(s:State)=>void,resize:()=>void){
  const command=document.getElementById('openStage')!
  const track=document.getElementById('stageTrack')!
  track.setAttribute('aria-controls','stagePanel')
  track.title='Show or hide the grouped camera, doll, object and room controls'
  const panel=document.createElement('section')
  panel.id='stagePanel'
  panel.setAttribute('aria-labelledby','stageLabel')
  panel.hidden=true
  panel.innerHTML=`
    <div class="stageRow">
      <strong id="stageLabel">3D Set</strong>
      <button id="foldStage" aria-expanded="true">Collapse</button>
      <button id="closeStage">Done</button>
    </div>
    <div id="stageTools">
      <div id="stageDirect" hidden>
        <div id="dollDrag" role="group" aria-label="Drag direction">
          <button id="dragAcross" aria-pressed="true">Move</button>
          <button id="dragDepth" aria-pressed="false" title="Drag up to move away, down to bring closer (Shift-drag)">Depth</button>
        </div>
        <p id="stageHint"></p>
        <div class="stageRow">
          <button id="frameDoll" title="Center the camera on the doll. Use arrow keys to orbit, Shift for smaller steps.">Frame doll</button>
          <button id="stageDraw">Draw</button>
        </div>
      </div>
      <div id="cameraControls">
        <button id="stageFly" title="Drag to look around. Use W A S D to fly and Q E to lower or lift.">Drag to look · WASD to fly · Q/E to lift</button>
        <div id="cameraSliders"></div>
      </div>
      <div id="dollControls" hidden>
        <label><input type="checkbox" id="stageDollVisible"> Show pose doll</label>
        <button id="resetDoll">Reset pose</button>
        <details id="dollFine"><summary>Fine adjustments</summary><div id="dollSliders"></div></details>
      </div>
      <div id="objectsControls" hidden>
        <div class="stageRow">
          <label>Model <select id="stageModel">
            <option value="none">None</option><option value="box">Box</option><option value="pyramid">Pyramid</option>
            <option value="mesh" id="stageImported">Imported OBJ</option>
          </select></label>
          <label>Material <input type="color" id="stageMaterial"></label>
        </div>
        <button id="resetObject">Reset object</button>
        <details id="objectFine"><summary>Fine adjustments</summary><div id="objectSliders"></div></details>
        <small id="stageMeshInfo"></small>
        <div class="stageRow">
          <label>Rights <select id="stageLicense">
            <option value="">Choose…</option><option value="Original">My work</option>
            <option value="CC0">CC0</option><option value="Licensed">Licensed</option>
          </select></label>
          <button id="stageUpload" disabled>Import OBJ</button>
          <input type="file" id="stageFile" accept=".obj" hidden>
        </div>
        <label><input id="stageRights" type="checkbox"> I have permission to use this model.</label>
        <small id="stageFileStatus" role="status">Geometry only, up to 2 MiB.</small>
      </div>
      <div id="environmentControls" hidden>
        <div class="stageRow">
          <label>Room <input type="color" id="stageWall"></label>
          <label><input id="stageShadow" type="checkbox"> Shadows</label>
        </div>
        <div id="lightControls"></div>
        <p>Guide only leaves the room out of exports. Final includes the room and visible models.</p>
        <button id="removeStage">Remove set</button>
      </div>
      <div class="stageShared">
        <button id="resetCamera">Reset camera</button>
      <div class="stageRow">
        <button id="stageKey"></button>
        <select id="stageFinal" aria-label="3D output">
          <option value="guide">Guide only</option><option value="final">Final</option>
        </select>
        <label><input id="stageLow" type="checkbox"> Low detail</label>
      </div>
      <div class="stageRow">
        <label>Draw on <select id="stagePlane">
          <option value="camera">Camera</option><option value="world">World</option><option value="object">Object</option>
        </select></label>
        <label><input type="checkbox" id="stageSnap"> Snap</label>
      </div>
      <small>One plane positions all drawings in the set.</small>
      <div id="planeControls"></div>
      </div>
    </div>`
  document.querySelector('.history-rail')!.before(panel)
  const byId=(id:string)=>document.getElementById(id)!
  const check=(id:string)=>byId(id) as HTMLInputElement
  const select=(id:string)=>byId(id) as HTMLSelectElement
  const snap=check('stageSnap')
  const stage=()=>current().project.stage!
  const pose=()=>stageAt(current().project,current().frame)
  const update=(patch:Partial<Stage>)=>commit(setStage(current(),{...stage(),...patch}))
  const sync:((room:Stage,p:StagePose)=>void)[]=[]
  const tabs=['Camera','Doll','Objects','Environment']
  let selected='Camera',editing=false,depthDrag=false
  function mode(){
    const room=current().project.stage
    if(panel.hidden||!editing||!room)return
    if(selected==='Doll'&&room.dollVisible)return 'doll'
    if(selected==='Camera'&&room.dollVisible)return 'orbit'
    if(selected==='Objects'&&room.model!=='none')return 'object'
  }
  function setDepth(value:boolean){
    depthDrag=value
    byId('dragAcross').setAttribute('aria-pressed',String(!value))
    byId('dragDepth').setAttribute('aria-pressed',String(value))
    byId('stageHint').textContent=selected==='Camera'?'Drag in the view to orbit around the doll.':
      selected==='Objects'?'Drag the object to move it. Drag its labels to change the shape or distance.':
      value?'Drag a joint or the body up to push it away, down to bring it closer. Drag empty space to orbit.':
      'Drag a dot to pose. Drag the head to look around or the body to move. Drag empty space to orbit.'
  }
  byId('dragAcross').onclick=()=>setDepth(false)
  byId('dragDepth').onclick=()=>setDepth(true)
  byId('frameDoll').onclick=()=>commit(editStagePose(current(),frameDoll(pose())))
  function draw(){
    if(!editing)return
    editing=false
    paint()
  }
  byId('stageDraw').onclick=()=>{
    if(editing){byId('brush').click();return}
    editing=true
    paint()
  }
  function showTab(name:string){
    selected=name
    byId('stageLabel').textContent=name==='Doll'?'Pose doll':name==='Environment'?'Lighting':name
    setDepth(false)
    for(const tab of tabs){
      const control=byId('stage'+tab)
      const pane=byId(tab.toLowerCase()+'Controls')
      pane.hidden=tab!==name
      control.setAttribute('aria-pressed',String(!panel.hidden&&!pane.hidden))
      control.setAttribute('aria-controls',pane.id)
    }
  }
  for(const tab of tabs)byId('stage'+tab).onclick=()=>open(tab,true)
  showTab('Camera')
  const active=()=>!panel.hidden&&!!current().project.stage
  let lastState:State|undefined,lastTab='',lastEditing=false
  function refresh(){
    const state=current(),room=state.project.stage
    if(lastState===state&&lastTab===selected&&lastEditing===editing&&!panel.hidden)return
    const hideTrack=!room
    if(track.hidden!==hideTrack)track.hidden=hideTrack
    if(!room&&!panel.hidden){panel.hidden=true;clearRights()}
    if(track.getAttribute('aria-expanded')!==String(active()))track.setAttribute('aria-expanded',String(active()))
    if(panel.hidden||!room){
      if(lastState){showTab(selected);resize()}
      lastState=undefined
      editing=false
      return
    }
    if(!lastState)resize()
    lastState=state;lastTab=selected;lastEditing=editing
    const withDoll=(selected==='Camera'||selected==='Doll')&&room.dollVisible
    byId('stageDirect').hidden=!(withDoll||selected==='Objects'&&room.model!=='none')
    byId('frameDoll').hidden=!withDoll
    byId('dollDrag').hidden=mode()!=='doll'
    byId('resetCamera').hidden=selected!=='Camera'&&selected!=='Doll'
    byId('stageDraw').textContent=mode()?'Draw on set':
      selected==='Camera'?'Orbit doll':selected==='Doll'?'Pose in view':'Edit in view'
    byId('stageHint').hidden=!mode()
    byId('resetDoll').hidden=!room.dollVisible
    byId('stageKey').textContent=state.project.frames[state.frame].stageKey?'Remove key':'Add key'
    select('stagePlane').value=room.plane.mode
    select('stageFinal').value=room.final?'final':'guide'
    check('stageLow').checked=room.low
    check('stageShadow').checked=room.shadow
    check('stageWall').value=room.wall
    check('stageMaterial').value=room.material
    check('stageDollVisible').checked=room.dollVisible
    byId('dollFine').hidden=!room.dollVisible
    byId('objectFine').hidden=byId('resetObject').hidden=room.model==='none'
    check('stageMaterial').disabled=room.model==='none'
    ;(byId('stageImported') as HTMLOptionElement).disabled=!room.mesh
    byId('stageMeshInfo').textContent=room.mesh?room.mesh.name+' · '+room.mesh.license:''
    select('stageModel').value=room.model
    const p=pose()
    for(const callback of sync)callback(room,p)
  }
  function open(tab='Camera',direct=false){
    if(document.getElementById('shotControls')?.hidden===false)document.getElementById('closeShot')?.click()
    panel.hidden=false
    if(byId('stageTools').hidden)byId('foldStage').click()
    showTab(tab)
    editing=direct&&tab!=='Environment'
    // Opening a tool creates its subject only if absent. The first click
    // stays a single undo, including when it creates the set as well.
    const state=current()
    let room=state.project.stage??newStage()
    if(tab==='Doll'&&!room.dollVisible)room={...room,dollVisible:true}
    if(tab==='Objects'&&room.model==='none')room={...room,model:'box'}
    if(room!==state.project.stage)commit(setStage(state,room))
    else paint()
    panel.scrollTop=0
    byId('closeStage').focus({preventScroll:true})
  }
  function close(){
    panel.hidden=true
    clearRights()
    paint()
  }
  command.onclick=()=>open()
  track.onclick=()=>active()?close():open()
  byId('closeStage').onclick=close
  document.getElementById('shot')?.addEventListener('click',()=>{if(active())close()})
  byId('foldStage').onclick=()=>{
    const tools=byId('stageTools')
    tools.hidden=!tools.hidden
    byId('foldStage').setAttribute('aria-expanded',String(!tools.hidden))
    byId('foldStage').textContent=tools.hidden?'Expand':'Collapse'
    // The dock changes the paper width immediately. Refit before the next
    // pointer-down, which can precede the browser's ResizeObserver callback.
    resize()
  }
  byId('stageKey').onclick=()=>{
    const {project,frame}=current()
    commit(keyStage(current(),project.frames[frame].stageKey?undefined:pose()))
  }
  select('stageFinal').onchange=()=>update({final:select('stageFinal').value==='final'})
  check('stageLow').onchange=()=>update({low:check('stageLow').checked})
  check('stageDollVisible').onchange=()=>update({dollVisible:check('stageDollVisible').checked})
  check('stageShadow').onchange=()=>update({shadow:check('stageShadow').checked})
  check('stageWall').onchange=()=>update({wall:check('stageWall').value})
  check('stageMaterial').onchange=()=>update({material:check('stageMaterial').value})
  select('stageModel').onchange=()=>update({model:select('stageModel').value as Stage['model']})
  byId('removeStage').onclick=()=>commit(setStage(current(),undefined))
  const rights=check('stageRights'),license=select('stageLicense'),file=check('stageFile')
  const upload=byId('stageUpload') as HTMLButtonElement
  const info=byId('stageFileStatus')
  function clearRights(){
    license.value=''
    rights.checked=false
    upload.disabled=true
    file.value=''
  }
  rights.onchange=license.onchange=()=>{upload.disabled=!rights.checked||!license.value}
  upload.onclick=()=>file.click()
  file.onchange=async()=>{
    const model=file.files?.[0],before=current()
    if(!model||!active())return
    upload.disabled=true
    try{
      const next=await importStageModel(stage(),model,license.value,rights.checked)
      if(before!==current()||!active())throw Error('The set changed. Please choose the file again.')
      commit(setStage(before,next))
      info.textContent='Imported geometry. Undo restores the previous model.'
    }catch(error){
      info.textContent=error instanceof Error?error.message:'Could not open this model.'
    }finally{clearRights()}
  }
  select('stagePlane').onchange=()=>update({plane:{...stage().plane,mode:select('stagePlane').value as Stage['plane']['mode']}})
  snap.onchange=()=>{
    const depth=stageDepth(stage().plane.depth,snap.checked)
    if(depth!==stage().plane.depth)update({plane:{...stage().plane,depth}})
  }
  function slider(parent:string,id:string,name:string,min:number,max:number,step:number,
    read:(room:Stage,p:StagePose)=>number,edit:(value:number)=>State){
    const label=document.createElement('label')
    label.className='stageSlider'
    label.textContent=name
    const field=document.createElement('input')
    field.id='stage'+id
    field.type='range'
    field.min=String(min);field.max=String(max);field.step=String(step)
    const output=document.createElement('span')
    label.append(field,output)
    byId(parent).append(label)
    const value=()=>id==='Depth'?stageDepth(field.valueAsNumber,snap.checked):field.valueAsNumber
    function show(n:number){output.textContent=String(Math.round(n*100)/100)}
    sync.push((room,p)=>{
      field.value=String(read(room,p))
      show(field.valueAsNumber)
    })
    field.oninput=()=>{
      show(value())
      redraw(edit(value()))
    }
    field.onchange=()=>{
      if(read(stage(),pose())!==value())commit(edit(value()))
      else{refresh();paint()}
    }
  }
  slider('planeControls','Depth','Depth',-2,2,.01,room=>room.plane.depth,depth=>
    setStage(current(),{...stage(),plane:{...stage().plane,depth}}))
  function positionSliders(target:'camera'|'object'|'doll',parent:string){
    const limits=target==='camera'?[[-32,32],[-32,32],[-32,32]]:[[-4,4],[0,5],[-2,5]]
    const axes=['x','y','z'] as const
    axes.forEach((axis,i)=>{
      const [min,max]=limits[i]
      const id=target[0].toUpperCase()+target.slice(1)+axis.toUpperCase()
      slider(parent,id,['Across','Height','Distance'][i],min,max,.05,(_,p)=>p[target][axis],value=>{
        const p=pose()
        return editStagePose(current(),{...p,[target]:{...p[target],[axis]:value}})
      })
    })
  }
  function poseSlider(parent:string,property:Exclude<keyof StagePose,'camera'|'object'|'doll'|'depthAngles'|'orbit'>,
    label:string,min=-180,max=180,step=1){
    const id=property[0].toUpperCase()+property.slice(1)
    slider(parent,id,label,min,max,step,(_,p)=>p[property]??0,value=>editStagePose(current(),{...pose(),[property]:value}))
  }
  positionSliders('camera','cameraSliders')
  poseSlider('cameraSliders','yaw','Turn',-180,180)
  poseSlider('cameraSliders','pitch','Tilt',-80,80)
  poseSlider('cameraSliders','ease','Easing',0,100)
  byId('resetCamera').onclick=()=>commit(editStagePose(current(),{...pose(),camera:newStage().pose.camera,yaw:0,pitch:0,orbit:false}))
  positionSliders('doll','dollSliders')
  poseSlider('dollSliders','bodyTurn','Turn body')
  poseSlider('dollSliders','headTurn','Look',-90,90)
  poseSlider('dollSliders','headTilt','Nod',-60,60)
  poseSlider('dollSliders','leftArm','Left arm')
  poseSlider('dollSliders','rightArm','Right arm')
  poseSlider('dollSliders','leftLeg','Left leg')
  poseSlider('dollSliders','rightLeg','Right leg')
  poseSlider('dollSliders','leftElbow','L elbow')
  poseSlider('dollSliders','rightElbow','R elbow')
  poseSlider('dollSliders','leftKnee','L knee')
  poseSlider('dollSliders','rightKnee','R knee')
  // Keyboard-accessible equivalents of the direct depth gestures.
  const depths:[BoneKey,string][]=[['leftArm','L arm'],['rightArm','R arm'],['leftElbow','L forearm'],['rightElbow','R forearm'],
    ['leftLeg','L thigh'],['rightLeg','R thigh'],['leftKnee','L shin'],['rightKnee','R shin']]
  const depthLabel=document.createElement('strong')
  depthLabel.textContent='Bend in depth'
  byId('dollSliders').append(depthLabel)
  for(const [key,label] of depths){
    slider('dollSliders','Depth'+key,label,-90,90,1,(_,p)=>p.depthAngles?.[key]??defaultInclination(key),value=>{
      const p=pose()
      return editStagePose(current(),{...p,depthAngles:{...p.depthAngles,[key]:value}})
    })
  }
  byId('resetDoll').onclick=()=>{
    const {doll,leftArm,rightArm,leftLeg,rightLeg}=newStage().pose
    commit(editStagePose(current(),{...pose(),doll,bodyTurn:0,headTurn:0,headTilt:0,depthAngles:{},leftArm,rightArm,leftLeg,rightLeg,
      leftElbow:0,rightElbow:0,leftKnee:0,rightKnee:0}))
  }
  byId('resetObject').onclick=()=>{
    const {object,turn,scale,stretch}=newStage().pose
    commit(editStagePose(current(),{...pose(),object,turn,scale,stretch}))
  }
  positionSliders('object','objectSliders')
  poseSlider('objectSliders','turn','Rotate')
  poseSlider('objectSliders','scale','Scale',.25,3,.05)
  poseSlider('objectSliders','stretch','Stretch',.25,3,.05)
  slider('lightControls','Light','Light',0,100,1,room=>room.light,light=>setStage(current(),{...stage(),light}))

  // This small pad only controls the camera. Pen gestures on the artwork
  // continue to belong to the active drawing tool.
  const fly=byId('stageFly')
  let origin:{id:number,x:number,y:number,pose:StagePose,state:State}|undefined
  const aim=(e:PointerEvent)=>{
    if(!origin||origin.id!==e.pointerId||origin.state!==current())return
    return editStagePose(origin.state,{...origin.pose,
      yaw:stageClamp(origin.pose.yaw+(e.clientX-origin.x)*.35,-180,180),
      pitch:stageClamp(origin.pose.pitch-(e.clientY-origin.y)*.35,-80,80)})
  }
  fly.onpointerdown=e=>{
    if(origin)return
    origin={id:e.pointerId,x:e.clientX,y:e.clientY,pose:pose(),state:current()}
    fly.setPointerCapture(e.pointerId)
    fly.focus()
  }
  fly.onpointermove=e=>{
    const next=aim(e)
    if(next)redraw(next)
  }
  fly.onpointerup=e=>{
    const next=aim(e)
    if(!origin||origin.id!==e.pointerId)return
    const moved=e.clientX!==origin.x||e.clientY!==origin.y
    origin=undefined
    if(next&&moved)commit(next)
    else paint()
  }
  fly.onlostpointercapture=()=>{if(origin){origin=undefined;paint()}}
  panel.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return
    e.stopPropagation()
    if(e.key==='Escape'){close();return}
    if(e.target===byId('frameDoll')&&e.key.startsWith('Arrow')){
      e.preventDefault()
      const step=e.shiftKey?1:10
      const dx=e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0
      const dy=e.key==='ArrowUp'?step:e.key==='ArrowDown'?-step:0
      commit(editStagePose(current(),orbitDoll(pose(),dx,dy)))
      return
    }
    if(e.target!==fly)return
    const key=e.key.toLowerCase()
    if(!['w','a','s','d','q','e'].includes(key))return
    e.preventDefault()
    const delta=(a:string,b:string)=>key===a ? .2 : key===b ? -.2 : 0
    commit(editStagePose(current(),flyStage(pose(),delta('d','a'),delta('e','q'),delta('w','s'))))
  }
  return {active,refresh,mode,draw,depth:()=>depthDrag}
}
