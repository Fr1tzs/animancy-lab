import type {Mesh,Vec3} from './stage.ts'

const meshLimit=4096
function meshCredit(name:unknown,license:unknown){
  return typeof name==='string'&&name.trim().length>0&&name.length<=128&&
    typeof license==='string'&&['Original','CC0','Licensed'].includes(license)
}

// Files and recovery snapshots can bypass the OBJ reader. Validate all
// coordinates and indices before giving imported geometry to the renderer.
export function validMesh(value:unknown):value is Mesh{
  const m=value as Mesh
  return !!m&&meshCredit(m.name,m.license)&&
    Array.isArray(m.vertices)&&m.vertices.length>=3&&m.vertices.length<=meshLimit&&
    m.vertices.every(v=>v&&[v.x,v.y,v.z].every(n=>Number.isFinite(n)&&Math.abs(n)<=1.001))&&
    Array.isArray(m.faces)&&m.faces.length>=1&&m.faces.length<=meshLimit&&
    m.faces.every(face=>Array.isArray(face)&&face.length>=3&&face.length<=32&&
      face.every(id=>Number.isInteger(id)&&id>=0&&id<m.vertices.length))
}

// Read geometry only. Material libraries and textures never open external
// resources. A normalized bounding box gives models predictable handle sizes.
export function parseMesh(text:string,name:string,license:string):Mesh{
  if(text.length>2*1024*1024)throw Error('Choose an OBJ under 2 MiB.')
  if(!meshCredit(name,license))throw Error('Confirm the license before importing.')
  const vertices:Vec3[]=[],faces:number[][]=[]
  const min={x:Infinity,y:Infinity,z:Infinity},max={x:-Infinity,y:-Infinity,z:-Infinity}
  const axes=['x','y','z'] as const
  for(const line of text.split(/\r\n?|\n/)){
    if(line.length>4096)throw Error('The OBJ has an oversized record.')
    const parts=line.split('#',1)[0].trim().split(/\s+/)
    if(parts[0]==='v'){
      if(vertices.length>=meshLimit)throw Error('Choose a model with up to 4,096 vertices.')
      const v={x:Number(parts[1]),y:Number(parts[2]),z:Number(parts[3])}
      for(const axis of axes){
        const n=v[axis]
        if(!Number.isFinite(n)||Math.abs(n)>1e12)throw Error('Invalid vertex in OBJ.')
        min[axis]=Math.min(min[axis],n)
        max[axis]=Math.max(max[axis],n)
      }
      vertices.push(v)
    }else if(parts[0]==='f'){
      if(faces.length>=meshLimit||parts.length<4||parts.length>33)throw Error('Use up to 4,096 faces with 3–32 corners each.')
      faces.push(parts.slice(1).map(item=>{
        const first=item.split('/',1)[0]
        if(!/^[+-]?\d+$/.test(first))throw Error('Invalid OBJ face index.')
        const n=Number(first)
        const index=n<0?vertices.length+n:n-1
        if(index<0||index>=vertices.length)throw Error('OBJ face references a missing vertex.')
        return index
      }))
    }
  }
  const span=Math.max(...axes.map(axis=>max[axis]-min[axis]))
  if(!(span>0)||!faces.length)throw Error('Choose an OBJ with visible faces.')
  for(const axis of axes){
    const center=(max[axis]+min[axis])/2
    for(const v of vertices)v[axis]=(v[axis]-center)*2/span
  }
  const mesh={name,license,vertices,faces}
  if(!validMesh(mesh))throw Error('Unsupported OBJ geometry.')
  return mesh
}
