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
  let layout:ReturnType<typeof rigLayout>|undefined
  let gesture:(RigDrag & {state:State})|undefined
  let view:RigView={zoom:1,angle:0,flip:1,dx:0,dy:0,width:0,height:0}

  function show(state:State,mode?:RigMode,nextView?:RigView){
    if(nextView)view=nextView
    const {project:p,frame}=state
    if(!mode||!p.stage){
      if(!layer.hidden){layer.hidden=true;layer.replaceChildren()}
      layout=undefined
      return
    }
    const {zoom,angle,flip,width,height,dx,dy}=view
    const pose=stageAt(p,frame)
    layout=rigLayout(p.stage,pose,mode,p.width,p.height,zoom)
    layer.hidden=false
    const c=Math.cos(angle),s=Math.sin(angle)
    while(layer.childElementCount>layout.handles.length)layer.lastElementChild!.remove()
    layout.handles.forEach(({id,x,y,tip,label},i)=>{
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
      const u=(x-p.width/2)*zoom*flip,v=(y-p.height/2)*zoom
      const px=width/2+dx+c*u-s*v,py=height/2+dy+s*u+c*v
      node.style.left=(label?Math.max(40,Math.min(width-40,px)):px)+'px'
      node.style.top=(label?Math.max(18,Math.min(height-18,py)):py)+'px'
    })
  }
  function begin(state:State,mode:RigMode,start:{x:number,y:number},target:HTMLElement){
    if(!layout)return false
    const {project:p,frame}=state
    const handle=target.dataset.rig??(layout.hit(start)?'move':'')
    if(!handle)return false
    gesture={state,start,pose:stageAt(p,frame),mode,handle,center:layout.center,width:p.width,height:p.height}
    return true
  }
  function change(state:State,point:{x:number,y:number}){
    if(!gesture||state!==gesture.state)return
    const pose=dragRig(gesture,point)
    return pose===gesture.pose?state:editStagePose(state,pose)
  }
  return {show,begin,change,active:()=>!!gesture,cancel:()=>{gesture=undefined}}
}
