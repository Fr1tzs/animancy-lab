import {penPressure} from './input.ts'
import {trackForce,strokeEvents} from './strokes.ts'
export function penPreferences(){
  const dialog=document.getElementById('penSettings') as HTMLDialogElement
  const only=document.getElementById('penOnly') as HTMLInputElement
  const curve=document.getElementById('pressureCurve') as HTMLSelectElement
  const limit=document.getElementById('fullWidth') as HTMLInputElement
  const label=document.getElementById('limitValue')!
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
    if(Number.isInteger(saved?.limit)&&saved.limit>=20&&saved.limit<=100)limit.value=String(saved.limit)
    only.checked=saved?.only===true
  }catch{/* Preferences are optional in private browsing. */}
  dialog.onchange=()=>{
    try{localStorage.setItem(key,JSON.stringify({only:only.checked,limit:limit.valueAsNumber,steady:steady.value,curve:curve.value}))}catch{}
  }
  let low=1,high=0,current=0,id=-1,source=''
  // Share one mapping with canvas input. Keep the measured range raw so
  // changing the threshold can preview a previous stroke without redrawing.
  const pressure=(type:string,value:number)=>penPressure(type,value,Number(curve.value),limit.valueAsNumber/100)
  function previewResponse(){
    label.textContent=limit.value+'%'
    limit.setAttribute('aria-valuetext',limit.value+' percent pressure')
    if(!source)return
    meter.value=pressure('pen',id===-1?high:current)
    report.textContent=source+' '+Math.round(low*100)+'% to '+Math.round(high*100)+'%'+
      (high-low<.01?' (no variation yet)':'')+' · Peak response '+Math.round(pressure('pen',high)*100)+'%'
  }
  limit.oninput=curve.oninput=previewResponse
  previewResponse()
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
      current=value
      low=Math.min(low,value)
      high=Math.max(high,value)
    }
    previewResponse()
  }
  sample.onpointerdown=e=>{
    if(id!==-1&&e.pointerType!=='pen')return
    id=e.pointerId
    low=1;high=0;source='';meter.value=0
    sample.setPointerCapture(id)
    test(e)
  }
  sample.onpointermove=test
  sample.onlostpointercapture=e=>{if(e.pointerId===id){id=-1;previewResponse()}}
  document.getElementById('penOptions')!.onclick=()=>dialog.showModal()
  return {strength:()=>Number(steady.value),penOnly:()=>only.checked,pressure}
}
