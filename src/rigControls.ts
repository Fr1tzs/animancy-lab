import {dragRig,rigLayout,type RigDrag,type RigMode} from './rig.ts'
import {stageAt} from './stage.ts'
import {editStagePose} from './stagePanel.ts'
import type {State} from './project.ts'

type RigView={zoom:number,angle:number,flip:number,dx:number,dy:number,width:number,height:number}

// The grips live beside the paper. They are never recorded, sampled by
// the eyedropper, or composited into a drawing or exported frame.
export function setupRig(paper:HTMLCanvasElement){
  const layer=document.createElement('div')
  layer.id='rigHandles'
  layer.hidden=true
  paper.after(layer)
  // If left and right joints align in a side view, separate their grips
  // just enough to pick either one and draw a line back to the true pivot.
  const leaders=document.createElement('div')
  leaders.id='rigLeaders'
  layer.before(leaders)
  let layout:ReturnType<typeof rigLayout>|undefined
  let gesture:(RigDrag & {state:State})|undefined
  let view:RigView={zoom:1,angle:0,flip:1,dx:0,dy:0,width:0,height:0}

  function show(state:State,mode?:RigMode,nextView?:RigView){
    if(nextView)view=nextView
    const {project:p,frame}=state
    if(!mode||!p.stage){
      if(!layer.hidden){layer.hidden=true;layer.replaceChildren();leaders.replaceChildren()}
      layout=undefined
      return
    }
    const {zoom,angle,flip,width,height,dx,dy}=view
    const pose=stageAt(p,frame)
    layout=rigLayout(p.stage,pose,mode,p.width,p.height,zoom)
    layer.hidden=false
    const c=Math.cos(angle),s=Math.sin(angle)
    while(layer.childElementCount>layout.handles.length)layer.lastElementChild!.remove()
    const positions=layout.handles.map(({x,y,label})=>{
      const u=(x-p.width/2)*zoom*flip,v=(y-p.height/2)*zoom
      const px=width/2+dx+c*u-s*v,py=height/2+dy+s*u+c*v
      return {x:px,y:py,px,py,label}
    })
    // Resolve close pairs in screen pixels, independently of the drawing
    // scale. Only the handles move. Drag math always uses the real bones.
    if(mode==='doll')spaceGrips(positions)
    let lines=0
    layout.handles.forEach(({id,tip,label},i)=>{
      let node=layer.children[i] as HTMLElement
      if(!node){
        node=document.createElement('span')
        layer.append(node)
      }
      if(node.dataset.rig!==id){
        node.dataset.rig=id
        node.title=tip
        node.textContent=label
      }
      // Keep labels upright under mirror/rotation and within reach when a
      // large object extends past the edge. Joints stay on their bones.
      const {x,y,px,py}=positions[i]
      node.style.left=(label?Math.max(40,Math.min(width-40,x)):x)+'px'
      node.style.top=(label?Math.max(18,Math.min(height-18,y)):y)+'px'
      const distance=Math.hypot(x-px,y-py)
      if(distance>7){
        let line=leaders.children[lines++] as HTMLElement
        if(!line){line=document.createElement('i');leaders.append(line)}
        line.style.left=px+'px'
        line.style.top=py+'px'
        line.style.width=distance+'px'
        line.style.transform='rotate('+Math.atan2(y-py,x-px)+'rad)'
      }
    })
    while(leaders.childElementCount>lines)leaders.lastElementChild!.remove()
  }
  function begin(state:State,mode:RigMode,start:{x:number,y:number},target:HTMLElement,depth=false){
    if(!layout)return false
    const {project:p,frame}=state
    const handle=target.dataset.rig??(layout.headHit(start)?'head':layout.hit(start)?'move':mode==='object'?'':'orbit')
    if(!handle)return false
    gesture={state,start,pose:stageAt(p,frame),mode,handle,center:layout.center,width:p.width,height:p.height,
      depthDrag:mode==='doll'&&depth}
    layer.dataset.drag=handle
    return true
  }
  function change(state:State,point:{x:number,y:number}){
    if(!gesture||state!==gesture.state)return
    // Orbit and depth follow the physical drag even when the paper is
    // mirrored or rotated. Joint movement follows drawing coordinates.
    const {handle,start,depthDrag}=gesture
    if(depthDrag||handle==='orbit'||handle==='bodyTurn'||handle==='head'||handle==='depth'){
      const u=(point.x-start.x)*view.flip,v=point.y-start.y
      const c=Math.cos(view.angle),s=Math.sin(view.angle)
      point={x:start.x+c*u-s*v,y:start.y+s*u+c*v}
    }
    const pose=dragRig(gesture,point)
    return pose===gesture.pose?state:editStagePose(state,pose)
  }
  return {show,begin,change,active:()=>!!gesture,cancel:()=>{gesture=undefined;delete layer.dataset.drag}}
}

type GripPosition={x:number,y:number,label:string}
function spaceGrips(grips:GripPosition[]){
  for(let pass=0;pass<5;pass++){
    let shifted=false
    for(let i=0;i<grips.length;i++){
      const a=grips[i]
      if(a.label)continue
      for(let j=i+1;j<grips.length;j++){
        const b=grips[j]
        if(b.label)continue
        const dx=b.x-a.x,dy=b.y-a.y
        const gap=Math.hypot(dx,dy)
        if(gap>=27)continue
        const shift=(28-gap)/2
        const x=gap>.01?dx*shift/gap:shift,y=gap>.01?dy*shift/gap:0
        a.x-=x;a.y-=y;b.x+=x;b.y+=y
        shifted=true
      }
    }
    if(!shifted)break
  }
}
