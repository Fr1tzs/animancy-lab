import type {Stroke} from './project.ts'
import type {Preferences} from './platform.ts'

// Guide coordinates live in document pixels. Only the overlay is transformed
// for pan, zoom and rotation. No guide is ever painted into an artwork buffer.
export function squareGrid(width:number,height:number,step:number){
  if(!Number.isFinite(step)||step<1)return ''
  let lines=''
  for(let x=step;x<width;x+=step)lines+='M'+x+' 0V'+height
  for(let y=step;y<height;y+=step)lines+='M0 '+y+'H'+width
  return lines
}

export function perspectiveGrid(width:number,height:number,across:number,horizon:number){
  const x=width*across/100,y=height*horizon/100
  let lines='M0 '+y+'H'+width
  for(const edge of [0,height]){
    for(let i=0;i<=12;i++)lines+='M'+x+' '+y+'L'+width*i/12+' '+edge
    // Equal steps into the room appear closer together near the horizon.
    for(let i=1;i<=5;i++)lines+='M0 '+(y+(edge-y)*2/(i+2))+'H'+width
  }
  return lines
}

type MirrorAxis='off'|'vertical'|'horizontal'|'both'
export function reflectedInk(line:Stroke,width:number,height:number,axis:MirrorAxis){
  const copies:Stroke[]=[]
  if(axis==='off'||line.erase||!line.points.length)return copies
  // A line drawn exactly on the axis should not darken when using ink
  // with partial opacity. Each distinct reflection is independently editable.
  const vertical=axis!=='horizontal'&&line.points.some(p=>p.x!==width/2)
  const horizontal=axis!=='vertical'&&line.points.some(p=>p.y!==height/2)
  function reflect(flipX:boolean,flipY:boolean){
    const points=line.points.map(p=>({...p,
      x:flipX?width-p.x:p.x,y:flipY?height-p.y:p.y,
      tiltX:flipX&&p.tiltX?-p.tiltX:p.tiltX,tiltY:flipY&&p.tiltY?-p.tiltY:p.tiltY}))
    // The selection is a fixed stencil, not part of the reflected drawing.
    // Avoid saving invisible strokes when it excludes the whole reflection.
    if(line.clip){
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
      for(const p of points){
        left=Math.min(left,p.x);right=Math.max(right,p.x)
        top=Math.min(top,p.y);bottom=Math.max(bottom,p.y)
      }
      const pad=line.size/2
      if(!line.clip.some(r=>r.x<right+pad&&r.x+r.w>left-pad&&r.y<bottom+pad&&r.y+r.h>top-pad))return
    }
    const copy={...line,points}
    if(line.nib&&flipX!==flipY)copy.nib={...line.nib,angle:-line.nib.angle}
    copies.push(copy)
  }
  if(vertical)reflect(true,false)
  if(horizontal)reflect(false,true)
  if(vertical&&horizontal)reflect(true,true)
  return copies
}

export function setupGuides(preferences:Preferences){
  const paper=document.getElementById('paper') as HTMLCanvasElement
  const dialog=document.createElement('dialog')
  dialog.id='guideSettings'
  dialog.setAttribute('aria-labelledby','guidesTitle')
  dialog.innerHTML=`
    <h2 id="guidesTitle">Drawing guides</h2>
    <form method="dialog">
      <label><input type="checkbox" id="gridGuide"> Square grid</label>
      <label id="gridControls">Spacing
        <select id="gridStep">
          <option value="24">24 px</option><option value="48">48 px</option>
          <option value="96" selected>96 px</option><option value="192">192 px</option>
        </select>
      </label>
      <label><input type="checkbox" id="perspectiveGuide"> One-point perspective</label>
      <div id="perspectiveControls">
        <label>Vanishing point <input type="range" id="guideAcross" min="5" max="95" value="50"></label>
        <label>Horizon <input type="range" id="guideHorizon" min="5" max="95" value="50"></label>
      </div>
      <label>Brush symmetry
        <select id="mirrorAxis">
          <option value="off">Off</option><option value="vertical">Left and right</option>
          <option value="horizontal">Top and bottom</option><option value="both">Both axes</option>
        </select>
      </label>
      <p>Mirrored brush strokes appear on release. Guide lines stay out of exports.</p>
      <div><button type="button" id="disableGuides">Turn all off</button><button>Done</button></div>
    </form>`
  document.body.append(dialog)
  const grid=dialog.querySelector<HTMLInputElement>('#gridGuide')!
  const perspective=dialog.querySelector<HTMLInputElement>('#perspectiveGuide')!
  const step=dialog.querySelector<HTMLSelectElement>('#gridStep')!
  const across=dialog.querySelector<HTMLInputElement>('#guideAcross')!
  const horizon=dialog.querySelector<HTMLInputElement>('#guideHorizon')!
  const axis=dialog.querySelector<HTMLSelectElement>('#mirrorAxis')!
  const key='animancy-guides-v1'
  try{
    const saved=JSON.parse(preferences.get(key)??'{}')
    grid.checked=saved.grid===true
    perspective.checked=saved.perspective===true
    if([24,48,96,192].includes(saved.step))step.value=String(saved.step)
    if(Number.isInteger(saved.across))across.value=String(saved.across)
    if(Number.isInteger(saved.horizon))horizon.value=String(saved.horizon)
    if(['off','vertical','horizontal','both'].includes(saved.axis))axis.value=saved.axis
  }catch{/* Invalid or inaccessible preferences leave the controls at their defaults. */}

  const ns='http://www.w3.org/2000/svg'
  const overlay=document.createElementNS(ns,'svg')
  overlay.id='guideOverlay'
  overlay.setAttribute('aria-hidden','true')
  paper.after(overlay)
  let zoom=1
  function view(scale=zoom){
    zoom=scale
    if(!overlay.childElementCount)return
    overlay.style.transform=paper.style.transform
    overlay.style.strokeWidth=String(1/zoom)
    if(overlay.getAttribute('width')!==String(paper.width)||overlay.getAttribute('height')!==String(paper.height))draw()
  }
  function draw(){
    const {width,height}=paper
    dialog.querySelector<HTMLElement>('#gridControls')!.hidden=!grid.checked
    dialog.querySelector<HTMLElement>('#perspectiveControls')!.hidden=!perspective.checked
    overlay.replaceChildren()
    overlay.setAttribute('width',String(width))
    overlay.setAttribute('height',String(height))
    function path(id:string,lines:string){
      const mark=document.createElementNS(ns,'path')
      mark.id=id
      mark.setAttribute('d',lines)
      overlay.append(mark)
    }
    if(grid.checked)path('gridLines',squareGrid(width,height,Number(step.value)))
    if(perspective.checked)path('perspectiveLines',perspectiveGrid(width,height,across.valueAsNumber,horizon.valueAsNumber))
    if(axis.value!=='off'){
      const vertical='M'+width/2+' 0V'+height,horizontal='M0 '+height/2+'H'+width
      path('mirrorLines',axis.value==='both'?vertical+horizontal:axis.value==='vertical'?vertical:horizontal)
    }
    view()
  }
  function save(){
    preferences.set(key,JSON.stringify({grid:grid.checked,perspective:perspective.checked,step:Number(step.value),
      across:across.valueAsNumber,horizon:horizon.valueAsNumber,axis:axis.value}))
  }
  dialog.oninput=draw
  dialog.onchange=()=>{draw();save()}
  dialog.querySelector<HTMLButtonElement>('#disableGuides')!.onclick=()=>{
    grid.checked=perspective.checked=false
    axis.value='off'
    draw()
    save()
  }
  document.getElementById('guides')!.onclick=()=>dialog.showModal()
  draw()
  return {view,mirrors:(line:Stroke)=>reflectedInk(line,paper.width,paper.height,axis.value as MirrorAxis)}
}
