export function penPreferences(){
  const dialog=document.getElementById('penSettings') as HTMLDialogElement
  const only=document.getElementById('penOnly') as HTMLInputElement
  const curve=document.getElementById('pressureCurve') as HTMLSelectElement
  const meter=document.getElementById('testPressure') as HTMLMeterElement
  const sample=document.getElementById('penSample')!
  const key='animancy-pen-v1'
  try{
    const saved=JSON.parse(localStorage.getItem(key)??'null')
    if(['0.6','1','1.6'].includes(saved?.curve))curve.value=saved.curve
    only.checked=saved?.only===true
  }catch{/* Preferences are optional in private browsing. */}
  dialog.onchange=()=>{
    try{localStorage.setItem(key,JSON.stringify({only:only.checked,curve:curve.value}))}catch{}
  }
  function test(e:PointerEvent){
    if(e.pointerType==='pen')meter.value=e.pressure**Number(curve.value)
  }
  sample.onpointerdown=e=>{sample.setPointerCapture(e.pointerId);test(e)}
  sample.onpointermove=test
  sample.onlostpointercapture=()=>{meter.value=0}
  document.getElementById('penOptions')!.onclick=()=>dialog.showModal()
  return {penOnly:()=>only.checked,exponent:()=>Number(curve.value)}
}
