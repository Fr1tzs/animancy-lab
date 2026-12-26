type Contact={clientX:number,clientY:number}
type ViewState={zoom:number,angle:number,dx:number,dy:number}
type InputActions={
  begin:(e:PointerEvent,pan:boolean)=>boolean
  move:(e:PointerEvent,dx:number,dy:number)=>void
  end:(e:PointerEvent)=>void
  cancel:()=>void
  read:()=>ViewState
  transform:(state:ViewState)=>void
  history:(redo:boolean)=>void
  pick:(point:PointerEvent)=>void
  canPick:()=>boolean
  penOnly:()=>boolean
}

// Midpoint preserves linear pen behavior. Above it, a lighter touch both
// thickens fine marks and reaches the selected brush size earlier.
export function sensitivityProfile(level:number){
  const offset=(level-50)/50
  return {exponent:1-offset*(offset<0 ? .6 : .4),fullWidth:1-.8*Math.max(0,offset)}
}

// Old preferences had two independent controls. Match their response across
// the stroke range once at startup, without changing saved artwork.
export function sensitivityLevel(saved?:{sensitivity?:number,curve?:string,limit?:number}){
  const value=saved?.sensitivity
  if(value!==undefined&&Number.isInteger(value)&&value>=0&&value<=100)return value
  const exponent=saved?.curve==='0.6' ? .6 : saved?.curve==='1.6'?1.6:1
  const limit=saved?.limit
  const full=limit&&Number.isInteger(limit)&&limit>=20&&limit<=100?limit/100:1
  if(full===1&&exponent===1)return 50
  let best=50,error=Infinity
  for(let i=0;i<=100;i++){
    const profile=sensitivityProfile(i)
    let score=0
    for(let j=1;j<=20;j++){
      const old=penPressure('pen',j/20,exponent,full)
      score+=(old-penPressure('pen',j/20,profile.exponent,profile.fullWidth))**2
    }
    if(score<error){error=score;best=i}
  }
  return best
}

export function penPressure(type:string,pressure:number,exponent:number,fullWidth=1){
  if(type!=='pen')return 1
  // Normalize before shaping so every curve reaches full width at the chosen force.
  return Math.pow(Math.min(1,Math.max(0,pressure/fullWidth)),exponent)
}

export function touchPair(a:Contact,b:Contact,center:Contact){
  const x=b.clientX-a.clientX,y=b.clientY-a.clientY
  return {x:(a.clientX+b.clientX)/2-center.clientX,y:(a.clientY+b.clientY)/2-center.clientY,
    angle:Math.atan2(y,x),distance:Math.max(1,Math.hypot(x,y))}
}
// Keep the same artwork under the gesture's midpoint, even at the zoom limits.
export function pinch(view:ViewState,from:ReturnType<typeof touchPair>,to:ReturnType<typeof touchPair>){
  const zoom=Math.min(10,Math.max(.25,view.zoom*to.distance/from.distance))
  const ratio=zoom/view.zoom,turn=to.angle-from.angle
  const x=(from.x-view.dx)*ratio,y=(from.y-view.dy)*ratio
  return {zoom,angle:view.angle+turn,dx:to.x-x*Math.cos(turn)+y*Math.sin(turn),
    dy:to.y-x*Math.sin(turn)-y*Math.cos(turn)}
}

export function setupInput(surface:HTMLElement,actions:InputActions){
  const fingers=new Map<number,{start:PointerEvent,last:PointerEvent}>()
  let primary:PointerEvent|undefined
  let peak=0,moved=false,started=0,timer=0,ignoreUntil=0
  let origin:ReturnType<typeof touchPair>|undefined,initial:ViewState|undefined
  function pair(){
    const [a,b]=fingers.values()
    const r=surface.getBoundingClientRect()
    return touchPair(a.last,b.last,{clientX:r.left+r.width/2,clientY:r.top+r.height/2})
  }
  function reset(){
    clearTimeout(timer)
    if(primary)actions.cancel()
    primary=undefined
    fingers.clear()
    origin=initial=undefined
    peak=0
  }
  surface.onpointerdown=e=>{
    if(e.button>1)return
    if(e.pointerType==='pen'&&fingers.size)reset()
    if(e.pointerType==='touch'){
      if((primary&&primary.pointerType!=='touch')||performance.now()<ignoreUntil||
        Math.max(e.width,e.height)>55)return
      surface.setPointerCapture(e.pointerId)
      fingers.set(e.pointerId,{start:e,last:e})
      if(fingers.size===1){
        started=performance.now()
        moved=false
        peak=1
        initial=actions.read()
      }else{
        clearTimeout(timer)
        if(primary){
          actions.cancel()
          primary=undefined
          if(initial)actions.transform(initial)
        }
        peak=Math.max(peak,fingers.size)
        if(fingers.size===2)origin=pair()
        return
      }
    }else if(primary||fingers.size)return
    const finger=e.pointerType==='touch'
    if(!actions.begin(e,finger&&actions.penOnly()))return
    primary=e
    surface.setPointerCapture(e.pointerId)
    if(finger&&!actions.penOnly()&&actions.canPick()){
      timer=window.setTimeout(()=>{
        if(!moved&&primary?.pointerId===e.pointerId){
          actions.cancel()
          primary=undefined
          actions.pick(e)
        }
      },550)
    }
  }
  surface.onpointermove=e=>{
    if(e.pointerType==='touch'){
      const finger=fingers.get(e.pointerId)
      if(!finger)return
      finger.last=e
      if(Math.hypot(e.clientX-finger.start.clientX,e.clientY-finger.start.clientY)>7){
        moved=true
        clearTimeout(timer)
      }
      if(peak>1){
        if(peak===2&&fingers.size===2&&origin&&initial&&moved)actions.transform(pinch(initial,origin,pair()))
        return
      }
      if(!primary)return
    }
    if(primary&&primary.pointerId!==e.pointerId)return
    actions.move(e,e.clientX-(primary?.clientX??e.clientX),e.clientY-(primary?.clientY??e.clientY))
    if(primary)primary=e
  }
  function finish(e:PointerEvent){
    if(fingers.delete(e.pointerId)){
      clearTimeout(timer)
      if(e.type!=='pointerup')moved=true
      if(!fingers.size){
        const tap=!moved&&performance.now()-started<320&&(peak===2||peak===3)
        const redo=peak===3
        peak=0
        if(tap)actions.history(redo)
      }
    }
    if(primary?.pointerId!==e.pointerId)return
    primary=undefined
    if(e.pointerType==='pen')ignoreUntil=performance.now()+350
    if(e.type==='pointerup')actions.end(e)
    else actions.cancel()
  }
  surface.onpointerup=surface.onpointercancel=surface.onlostpointercapture=finish
  window.addEventListener('blur',reset)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()})
  return ()=>!!fingers.size||!!primary
}
