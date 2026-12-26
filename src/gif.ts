// GIF89a, independent local palettes and full frames. Quantize only when needed.
function indexed(pixels:Uint8ClampedArray){
  const counts=new Map<number,number>()
  const keys=new Uint32Array(pixels.length/4)
  for(let i=0;i<keys.length;i++){
    const j=i*4,k=(pixels[j]<<16)|(pixels[j+1]<<8)|pixels[j+2]
    keys[i]=k
    counts.set(k,(counts.get(k)??0)+1)
  }
  const colors=Array.from(counts.keys()).sort((a,b)=>counts.get(b)!-counts.get(a)!).slice(0,256)
  const palette=new Uint8Array(768),lookup=new Map<number,number>()
  colors.forEach((k,i)=>{
    palette.set([k>>16,k>>8,k],3*i)
    lookup.set(k,i)
  })
  const indices=new Uint8Array(keys.length)
  for(let i=0;i<keys.length;i++){
    const k=keys[i]
    let index=lookup.get(k)
    if(index===undefined){
      let best=Infinity
      index=0
      for(let j=0;j<colors.length;j++){
        const d=((k>>16)-palette[3*j])**2+(((k>>8)&255)-palette[3*j+1])**2+((k&255)-palette[3*j+2])**2
        if(d<best){best=d;index=j}
      }
      lookup.set(k,index)
    }
    indices[i]=index
  }
  return {palette,indices}
}

export function gifLzw(data:Uint8Array){
  const dictionary=new Map<number,number>()
  let bits=9,next=258,value=0,used=0
  const bytes:number[]=[]
  function emit(code:number){
    value|=code<<used;used+=bits
    while(used>=8){bytes.push(value&255);value>>>=8;used-=8}
    // The decoder adds dictionary entries one output code behind the encoder.
    if(next===(1<<bits)&&bits<12)bits++
  }
  emit(256)
  let prefix=data[0]
  for(let i=1;i<data.length;i++){
    const suffix=data[i],key=prefix*256+suffix
    const found=dictionary.get(key)
    if(found!==undefined){prefix=found;continue}
    emit(prefix)
    if(next<4096)dictionary.set(key,next++)
    else{emit(256);dictionary.clear();bits=9;next=258}
    prefix=suffix
  }
  emit(prefix);emit(257)
  if(used)bytes.push(value&255)
  const blocks=[8]
  for(let i=0;i<bytes.length;i+=255){
    const part=bytes.slice(i,i+255)
    blocks.push(part.length,...part)
  }
  blocks.push(0)
  return new Uint8Array(blocks)
}

export function gifWriter(w:number,h:number,fps:number){
  const ascii=(s:string)=>Array.from(new TextEncoder().encode(s))
  const word=(n:number)=>[n&255,n>>8]
  const parts:BlobPart[]=[new Uint8Array([...ascii('GIF89a'),...word(w),...word(h),112,0,0,
    33,255,11,...ascii('NETSCAPE2.0'),3,1,0,0,0])]
  let ticks=0,elapsed=0
  return {
    add(canvas:HTMLCanvasElement,hold:number){
      const {palette,indices}=indexed(canvas.getContext('2d')!.getImageData(0,0,w,h).data)
      ticks+=hold
      const end=Math.round(ticks*100/fps)
      parts.push(new Uint8Array([33,249,4,4,...word(end-elapsed),0,0,44,0,0,0,0,...word(w),...word(h),135]),palette,gifLzw(indices))
      elapsed=end
    },
    finish(){return new Blob([...parts,new Uint8Array([59])],{type:'image/gif'})}
  }
}
