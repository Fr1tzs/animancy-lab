import type {Project} from './project.ts'

export function parseProject(json:string):Project {
  const p:Project=JSON.parse(json)
  function check(ok:boolean){if(!ok)throw Error('Invalid project data')}
  function range(x:number,min:number,max:number){return Number.isInteger(x)&&x>=min&&x<=max}
  if(p?.formatVersion!==1&&p?.formatVersion!==2)throw Error('Unsupported project version')
  check(p.width===1920&&p.height===1080&&range(p.fps,1,60))
  check(Array.isArray(p.layers)&&range(p.layers.length,1,24))
  for(const l of p.layers)check(typeof l.visible==='boolean'&&typeof l.name==='string'&&l.name.length<=64)
  check(Array.isArray(p.frames)&&range(p.frames.length,1,1000))
  for(const f of p.frames){
    check(range(f.hold,1,120)&&Array.isArray(f.cels)&&f.cels.length===p.layers.length)
    for(const cel of f.cels){
      check(Array.isArray(cel))
      for(const s of cel){
        if('kind' in s){
          check(p.formatVersion===2&&s.kind==='patch'&&range(s.w,1,p.width)&&range(s.h,1,p.height))
          check(range(s.x,0,p.width-s.w)&&range(s.y,0,p.height-s.h))
          if(s.runs!==undefined){
            check(Array.isArray(s.runs)&&s.runs.length%2===0)
            let count=0
            for(let i=0;i<s.runs.length;i+=2){
              check(range(s.runs[i],1,s.w*s.h)&&range(s.runs[i+1],0,0xffffffff))
              count+=s.runs[i]
            }
            check(count===s.w*s.h)
          }
          continue
        }
        check(typeof s.color==='string'&&/^#[0-9a-f]{6}$/i.test(s.color)&&typeof s.erase==='boolean')
        check(Number.isFinite(s.size)&&s.size>0&&s.size<=120&&Number.isFinite(s.opacity)&&s.opacity>0&&s.opacity<=1)
        check(Array.isArray(s.points)&&s.points.length>0)
        for(const a of s.points)check([a.x,a.y,a.pressure,a.time,a.tiltX,a.tiltY].every(Number.isFinite)&&a.pressure>=0&&a.pressure<=1)
      }
    }
  }
  return p
}
