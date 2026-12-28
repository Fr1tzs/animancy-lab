// Session preferences count thumbnails. A drawing's playback hold never changes its distance.
export type OnionRange = {enabled:boolean, before:number, after:number,offsetX?:number,offsetY?:number}
// Shift and trace is a temporary registration offset, never a drawing edit.
export function traceOffset(range:OnionRange){
  return {x:Math.round(range.offsetX??0),y:Math.round(range.offsetY??0)}
}
export type Side = 'before' | 'after'
export const maxGhosts = 10

export function available(side:Side, index:number, length:number) {
  return Math.min(maxGhosts, side==='before' ? index : length-1-index)
}

export function onionFrames(range:OnionRange, index:number, length:number) {
  const ghosts:{index:number,side:Side,opacity:number}[] = []
  if (!range.enabled) return ghosts
  // Paint distant drawings first so the nearest pose stays legible.
  for (let distance=maxGhosts;distance>=1;distance--) {
    for (const side of ['before','after'] as const) {
      if (distance>range[side] || distance>available(side,index,length)) continue
      const offset = side==='before' ? -distance : distance
      ghosts.push({index:index+offset,side,opacity:0.28/distance})
    }
  }
  return ghosts
}
