import {changeCel,type State,type Sample,type Stroke,type Patch,type Rect,type Cel} from './project.ts'
import {containsPoint,pixelPayload,unpackPixels,selectionCuts,type Point} from './selection.ts'
import {maskBytes,type Area} from './mask.ts'
import {objectSweep} from './objects.ts'

type ReshapeMode='warp'|'adjust'

// Fit a circle inside the selection, including holes. Compute it once on
// contact, so a long drag never has to walk the lasso outline again.
function reshapeRadius({box,shape}:Area,p:Point,state:State){
  let radius=Math.min(p.x-box.x,p.y-box.y,box.x+box.w-p.x,box.y+box.h-p.y)
  if(!shape||radius<=0)return radius
  const mask=maskBytes({box,shape},state.project)
  const {width}=state.project
  for(let y=Math.floor(p.y-radius);y<p.y+radius;y++){
    const dy=Math.max(0,y-p.y,p.y-y-1)
    for(let x=Math.floor(p.x-radius);x<p.x+radius;x++){
      if(mask[y*width+x])continue
      const dx=Math.max(0,x-p.x,p.x-x-1)
      radius=Math.min(radius,Math.hypot(dx,dy))
    }
  }
  return radius
}

// Sparse samples can straddle the whole affected region. Add a few points
// only along the intersecting chord and keep the stroke as a single object.
function bendLine(line:Stroke,start:Point,radius:number,dx:number,dy:number,smooth:boolean){
  let changed=false
  const points:Sample[]=[]
  function bend(p:Sample){
    const r=Math.hypot(p.x-start.x,p.y-start.y)/radius
    if(r>=1){points.push(p);return}
    const weight=smooth?(1-r*r)**2:1-r
    changed=true
    points.push({...p,x:p.x+dx*weight,y:p.y+dy*weight})
  }
  let a=line.points[0]
  for(const b of line.points){
    const u=b.x-a.x,v=b.y-a.y,length=Math.hypot(u,v)
    if(length>4){
      const t=((start.x-a.x)*u+(start.y-a.y)*v)/(length*length)
      const offset=Math.hypot(a.x+u*t-start.x,a.y+v*t-start.y)
      if(offset<radius){
        const half=Math.sqrt(radius*radius-offset*offset)/length
        const lo=Math.max(0,t-half),hi=Math.min(1,t+half)
        const steps=Math.min(48,Math.ceil((hi-lo)*length/4))
        for(let j=0;j<=steps&&steps>0;j++){
          const f=lo+(hi-lo)*j/steps
          if(f<=0||f>=1)continue
          bend({x:a.x+u*f,y:a.y+v*f,time:a.time+(b.time-a.time)*f,pressure:a.pressure+(b.pressure-a.pressure)*f,
            tiltX:a.tiltX+(b.tiltX-a.tiltX)*f,tiltY:a.tiltY+(b.tiltY-a.tiltY)*f})
        }
      }
    }
    bend(b)
    a=b
  }
  return changed?{...line,points}:line
}

// Dragging translates the center and leaves the perimeter fixed. Solve
// the same linear radial falloff backwards for pixels to avoid pinholes.
function reshapePixels(start:Point,r:number,dx:number,dy:number){
  const k=r*r-dx*dx-dy*dy
  return (patch:Patch):Patch=>{
    if(!patch.rgba&&!patch.runs)return patch
    const left=Math.floor(start.x-r),top=Math.floor(start.y-r)
    const right=Math.ceil(start.x+r),bottom=Math.ceil(start.y+r)
    if(patch.x>=right||patch.y>=bottom||patch.x+patch.w<=left||patch.y+patch.h<=top)return patch
    const x=Math.min(patch.x,left),y=Math.min(patch.y,top)
    const w=Math.max(patch.x+patch.w,right)-x,h=Math.max(patch.y+patch.h,bottom)-y
    const bytes=patch.rgba??new Uint8ClampedArray(patch.w*patch.h*4)
    if(patch.runs)unpackPixels(patch.runs,bytes)
    const aligned=bytes.byteOffset%4?bytes.slice():bytes
    const data=new Uint32Array(aligned.buffer,aligned.byteOffset,patch.w*patch.h)
    const result=new Uint32Array(w*h)
    for(let j=0;j<patch.h;j++)result.set(data.subarray(j*patch.w,(j+1)*patch.w),(patch.y-y+j)*w+patch.x-x)
    let changed=false
    for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
      const u=i+.5-start.x,v=j+.5-start.y
      if(u*u+v*v>=r*r)continue
      const a=u-dx,b=v-dy,dot=a*dx+b*dy
      const weight=1-(dot+Math.sqrt(dot*dot+k*(a*a+b*b)))/k
      const sx=Math.floor(i+.5-dx*weight)-patch.x,sy=Math.floor(j+.5-dy*weight)-patch.y
      const pixel=sx<0||sy<0||sx>=patch.w||sy>=patch.h?0:data[sy*patch.w+sx]
      const index=(j-y)*w+i-x
      if(result[index]!==pixel){changed=true;result[index]=pixel}
    }
    if(!changed)return patch
    return {kind:'patch',x,y,w,h,...(patch.behind?{behind:true}:{}),...(patch.atop?{atop:true}:{}),...pixelPayload(new Uint8ClampedArray(result.buffer))}
  }
}

// A clear or clip is a mask too. Leaving it behind can reveal previously
// deleted marks when a warped line moves out from under a cut.
function bendRows(rows:Rect[],warpPixels:(patch:Patch)=>Patch){
  let x=Infinity,y=Infinity,right=0,bottom=0
  for(const row of rows){
    x=Math.min(x,row.x);y=Math.min(y,row.y)
    right=Math.max(right,row.x+row.w);bottom=Math.max(bottom,row.y+row.h)
  }
  const w=right-x,h=bottom-y,rgba=new Uint8ClampedArray(w*h*4)
  for(const row of rows)for(let j=row.y;j<row.y+row.h;j++){
    const pos=(j-y)*w+row.x-x
    rgba.fill(255,pos*4,(pos+row.w)*4)
  }
  const source:Patch={kind:'patch',x,y,w,h,rgba}
  const patch=warpPixels(source)
  if(patch===source)return rows
  const data=patch.rgba??new Uint8ClampedArray(patch.w*patch.h*4)
  if(patch.runs)unpackPixels(patch.runs,data)
  const result:Rect[]=[]
  for(let j=0;j<patch.h;j++)for(let i=0;i<patch.w;){
    if(!data[(j*patch.w+i)*4]){i++;continue}
    const start=i++
    while(i<patch.w&&data[(j*patch.w+i)*4])i++
    const last=result.at(-1)
    if(last&&last.x===start+patch.x&&last.y+last.h===patch.y+j&&last.w===i-start)last.h++
    else result.push({x:start+patch.x,y:j+patch.y,w:i-start,h:1})
  }
  return result
}

export function startReshape(state:State,area:Area,start:Point,mode:ReshapeMode){
  const {project,frame,layer}=state
  if(!project.layers[layer].visible||!containsPoint(area.box,start.x,start.y,area.shape))return
  const radius=reshapeRadius(area,start,state)
  if(radius<2)return
  const original=project.frames[frame].cels[layer]
  let target=-1
  if(mode==='adjust'){
    // Share object eraser hit-testing so hidden and erased marks stay put.
    const hit=objectSweep(original,undefined,undefined,project)
    if(!hit.visit(start))return
    const rest=hit.result()
    target=original.findIndex((op,i)=>op!==rest[i])
  }
  return (end:Point)=>{
    const x=end.x-start.x,y=end.y-start.y,distance=Math.hypot(x,y)
    if(distance<.5)return state
    // A displacement shorter than the radius keeps the mapping invertible.
    const scale=Math.min(1,.9*radius/distance),dx=x*scale,dy=y*scale
    const warpPixels=reshapePixels(start,radius,dx,dy)
    const result:Cel=[]
    for(let i=0;i<original.length;i++){
      const op=original[i]
      if(target>=0&&target!==i){result.push(op);continue}
      if('kind' in op){
        if(op.rgba||op.runs){result.push(warpPixels(op));continue}
        // Lasso cuts can contain hundreds of consecutive clear rows.
        const cuts=[op]
        while(i+1<original.length){
          const next=original[i+1]
          if(!('kind' in next)||next.runs||next.rgba)break
          cuts.push(next);i++
        }
        const rows=bendRows(cuts,warpPixels)
        if(rows===cuts)for(const cut of cuts)result.push(cut)
        else for(const row of rows)result.push({...row,kind:'patch'})
        continue
      }
      const line=bendLine(op,start,radius,dx,dy,mode==='adjust')
      if(!op.clip||mode==='adjust'){result.push(line);continue}
      const clip=bendRows(op.clip,warpPixels)
      if(clip.length)result.push(clip===op.clip?line:{...line,clip})
    }
    return result.length!==original.length||result.some((op,i)=>op!==original[i])?changeCel(state,()=>result):state
  }
}

// Copy must succeed first. A failed copy must not remove ink or replace
// the clipboard with a blank selection. Share the same mask as Delete.
export function cutSelection(state:State,area:Area,copy:()=>boolean){
  if(!state.project.layers[state.layer].visible||!copy())return state
  return changeCel(state,cel=>cel.concat(selectionCuts(area.box,area.shape)))
}

export function setupReshape(host:HTMLElement,current:()=>State,area:()=>Area|undefined,
  _apply:(s:State)=>void,cut:()=>void,redraw:(s:State)=>void){
  const hint=document.getElementById('hint')!
  let mode:ReshapeMode|undefined
  let drag:ReturnType<typeof startReshape>,pending=0
  function action(id:string,label:string,title:string,click:()=>void){
    const button=document.createElement('button')
    button.type='button'
    button.id=id
    button.textContent=label
    button.title=title
    button.onclick=click
    host.append(button)
    return button
  }
  const warp=action('warpArea','Warp','Pull nearby artwork inside the selection',()=>toggle('warp'))
  const adjust=action('adjustLine','Line adjust','Bend one editable line by dragging its ink',()=>toggle('adjust'))
  action('cutArt','Cut','Cut selection (Ctrl or Cmd + X)',cut)
  function sync(){
    warp.setAttribute('aria-pressed',String(mode==='warp'))
    adjust.setAttribute('aria-pressed',String(mode==='adjust'))
  }
  function toggle(next:ReshapeMode){
    // A selection cannot simultaneously be growing and deforming.
    document.querySelector<HTMLButtonElement>('#selectionTools button[aria-pressed=true]:is(#addArea,#subtractArea)')?.click()
    mode=mode===next?undefined:next
    sync()
    hint.textContent=mode==='warp'?warp.title:mode==='adjust'?adjust.title:'Drag inside to move'
  }
  function cancel(){
    cancelAnimationFrame(pending)
    pending=0
    if(drag)redraw(current())
    drag=undefined
  }
  return {
    show(tool:string){
      host.hidden=tool!=='select'||!area()
      if(host.hidden||document.querySelector('#selectionTools :is(#addArea,#subtractArea)[aria-pressed=true]')){
        cancel()
        mode=undefined
      }
      sync()
    },
    begin(tool:string,point:Point,state:State,_color:string){
      const selection=area()
      if(tool!=='select'||!mode||!selection)return false
      drag=startReshape(state,selection,point,mode)
      if(!drag)hint.textContent=mode==='adjust'?'Start on a visible stroke inside the selection':'Drag farther inside the selection'
      return true
    },
    move(point:Point){
      if(!drag||pending)return
      pending=requestAnimationFrame(()=>{
        pending=0
        if(drag)redraw(drag(point))
      })
    },
    end(point:Point){
      cancelAnimationFrame(pending)
      pending=0
      const result=drag?.(point)
      drag=undefined
      if(result&&result!==current())return result
      if(result)redraw(result)
    },
    cancel
  }
}
