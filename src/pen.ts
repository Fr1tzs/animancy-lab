import {trackForce,strokeEvents} from './strokes.ts'
export function penPreferences(){
  const dialog=document.getElementById('penSettings') as HTMLDialogElement
  const only=document.getElementById('penOnly') as HTMLInputElement
  const curve=document.getElementById('pressureCurve') as HTMLSelectElement
  const meter=document.getElementById('testPressure') as HTMLMeterElement
  const sample=document.getElementById('penSample')!
  const steady=document.getElementById('steady') as HTMLSelectElement
  const report=document.getElementById('pressureReport')!
  const read=trackForce(sample)
  const key='animancy-pen-v1'
  try{
    const saved=JSON.parse(localStorage.getItem(key)??'null')
    if(['0.6','1','1.6'].includes(saved?.curve))curve.value=saved.curve
    if(['0','14','28','55'].includes(saved?.steady))steady.value=saved.steady
    only.checked=saved?.only===true
  }catch{/* Preferences are optional in private browsing. */}
  dialog.onchange=()=>{
    try{localStorage.setItem(key,JSON.stringify({only:only.checked,steady:steady.value,curve:curve.value}))}catch{}
  }
  let low=1,high=0,id=-1,source=''
  function test(e:PointerEvent){
    if(e.pointerId!==id)return
    if(e.pointerType!=='pen'){
      report.textContent=read(e).source+' input. Use the Pencil to test pressure.'
      return
    }
    for(const point of strokeEvents(e)){
      const result=read(point)
      const value=result.value
      if(result.source==='Stylus force'||!source)source=result.source
      low=Math.min(low,value)
      high=Math.max(high,value)
      meter.value=value**Number(curve.value)
    }
    report.textContent=source+' '+Math.round(low*100)+'% to '+Math.round(high*100)+'%'+
      (high-low<.01?' (no variation yet)':'')
  }
  sample.onpointerdown=e=>{
    if(id!==-1&&e.pointerType!=='pen')return
    id=e.pointerId
    low=1;high=0;source='';meter.value=0
    sample.setPointerCapture(id)
    test(e)
  }
  sample.onpointermove=test
  sample.onlostpointercapture=e=>{if(e.pointerId===id)id=-1}
  document.getElementById('penOptions')!.onclick=()=>dialog.showModal()
  return {strength:()=>Number(steady.value),penOnly:()=>only.checked,exponent:()=>Number(curve.value)}
}
