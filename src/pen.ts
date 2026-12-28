import type {Preferences} from './platform.ts'
import {penPressure,sensitivityProfile,sensitivityLevel} from './input.ts'
import {trackForce,strokeEvents} from './strokes.ts'
export function penPreferences(preferences:Preferences){
  const dialog=document.getElementById('penSettings') as HTMLDialogElement
  const only=document.getElementById('penOnly') as HTMLInputElement
  const tilt=document.getElementById('penTilt') as HTMLInputElement
  const tiltReport=document.getElementById('tiltReport')!
  const slider=document.getElementById('sensitivity') as HTMLInputElement
  const label=document.getElementById('sensitivityValue')!
  const meter=document.getElementById('testPressure') as HTMLMeterElement
  const sample=document.getElementById('penSample')!
  const steady=document.getElementById('steady') as HTMLSelectElement
  const report=document.getElementById('pressureReport')!
  const read=trackForce(sample)
  const key='animancy-pen-v1'
  try{
    const saved=JSON.parse(preferences.get(key)??'null')
    slider.valueAsNumber=sensitivityLevel(saved)
    if(['0','14','28','55'].includes(saved?.steady))steady.value=saved.steady
    only.checked=saved?.only===true
    tilt.checked=saved?.tilt===true
  }catch{/* Preferences are optional in private browsing. */}
  // Both controls edit the same stored preference, even after reopening Pen and touch.
  const quick=document.getElementById('brushSteady') as HTMLSelectElement
  quick.innerHTML=steady.innerHTML
  quick.value=steady.value
  quick.onchange=()=>{
    steady.value=quick.value
    steady.dispatchEvent(new Event('change',{bubbles:true}))
  }
  dialog.onchange=()=>{
    quick.value=steady.value
    preferences.set(key,JSON.stringify({only:only.checked,tilt:tilt.checked,sensitivity:slider.valueAsNumber,steady:steady.value}))
  }
  let low=1,high=0,current=0,id=-1,source=''
  // Share one mapping with canvas input. Keep the measured range raw so
  // changing sensitivity can preview a previous stroke without redrawing.
  let profile=sensitivityProfile(slider.valueAsNumber)
  const pressure=(type:string,value:number)=>penPressure(type,value,profile.exponent,profile.fullWidth)
  function previewResponse(){
    label.textContent=slider.value
    slider.setAttribute('aria-valuetext',slider.value+' out of 100, firm to light')
    if(!source)return
    meter.value=pressure('pen',id===-1?high:current)
    report.textContent=source+' '+Math.round(low*100)+'% to '+Math.round(high*100)+'%'+
      (high-low<.01?' (no variation yet)':'')+' · Peak response '+Math.round(pressure('pen',high)*100)+'%'
  }
  slider.oninput=()=>{
    profile=sensitivityProfile(slider.valueAsNumber)
    previewResponse()
  }
  previewResponse()
  function test(e:PointerEvent){
    if(e.pointerId!==id)return
    tiltReport.textContent=e.pointerType==='pen'&&(e.tiltX||e.tiltY)
      ? 'Tilt X '+e.tiltX+'° / Y '+e.tiltY+'°' : 'No tilt detected'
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
  return {strength:()=>Number(steady.value),penOnly:()=>only.checked,tilt:()=>tilt.checked,pressure}
}
