import {defaultInclination,type BoneKey,type StagePose,type Vec3} from './stage.ts'

// Early files recorded projected lengths and a small depth offset. Retain
// those endpoints exactly, including across a save with no depth edits.
export const limbLengths={arm:[.37,.33],leg:[.49,.46]} as const
const depthSteps={arm:[-.04,-.04],leg:[-.035,.035]} as const
export function boneLengths(arm:boolean):[number,number]{
  const kind=arm?'arm':'leg'
  const [a,b]=limbLengths[kind],[z1,z2]=depthSteps[kind]
  return [Math.hypot(a,z1),Math.hypot(b,z2)]
}

// Rotate a profile in its local XY plane, incline its downward axis into
// depth, then turn the entire body about Y. Deriving the transverse axis
// from heading keeps it well-defined even when a bone points straight at Z.
function figureAxes(turn:number,heading=0,inclination=0){
  const a=heading*Math.PI/180,b=inclination*Math.PI/180,t=turn*Math.PI/180
  const c=Math.cos(a),s=Math.sin(a),u=Math.cos(b),v=Math.sin(b)
  const cos=Math.cos(t),sin=Math.sin(t)
  const rotate=(x:number,y:number,z:number)=>({x:x*cos+z*sin,y,z:z*cos-x*sin})
  return {right:rotate(c,s,0),up:rotate(-s*u,c*u,-v),back:rotate(-s*v,c*v,u)}
}

export function figureJoints(pose:StagePose){
  const base=pose.doll,turn=pose.bodyTurn??0
  const body=figureAxes(turn)
  // The face points along local -Z, so a positive nod lifts the chin.
  const face=figureAxes(turn+(pose.headTurn??0),0,-(pose.headTilt??0))
  const joint=(x:number,y:number,z=0)=>({
    x:base.x+body.right.x*x+body.back.x*z,y:base.y+y,z:base.z+body.right.z*x+body.back.z*z
  })
  function limb(side:number,arm:boolean,upper:BoneKey,lower:BoneKey){
    const root=arm?joint(.255*side,1.69):joint(.115*side,1.04)
    const lengths=boneLengths(arm)
    const angle=pose[upper]??0,bend=pose[lower]??0
    function segment(from:Vec3,key:BoneKey,heading:number,index:0|1){
      const depth=pose.depthAngles?.[key]
      const axes=figureAxes(turn,heading,depth??defaultInclination(key))
      if(depth===undefined&&!turn){
        const kind=arm?'arm':'leg'
        const a=heading*Math.PI/180,r=limbLengths[kind][index]
        // Legacy wrist and ankle depth was measured from the root.
        const z=index===1&&pose.depthAngles?.[upper]===undefined?
          root.z-(arm?.08:0):from.z+depthSteps[kind][index]
        return {axes,tip:{x:from.x+r*Math.sin(a),y:from.y-r*Math.cos(a),z}}
      }
      const length=lengths[index],{up}=axes
      return {axes,tip:{x:from.x-length*up.x,y:from.y-length*up.y,z:from.z-length*up.z}}
    }
    const first=segment(root,upper,angle,0)
    const second=segment(first.tip,lower,angle+bend,1)
    return {root,mid:first.tip,end:second.tip,arm,side,upperAxes:first.axes,lowerAxes:second.axes}
  }
  return {body,face,head:joint(0,1.98,-.015),neck:joint(0,1.79),chest:joint(0,1.53),hip:joint(0,1.04),
    limbs:[limb(-1,false,'leftLeg','leftKnee'),limb(1,false,'rightLeg','rightKnee'),
           limb(-1,true,'leftArm','leftElbow'),limb(1,true,'rightArm','rightElbow')]}
}

// Each part is a stack of elliptical cross-sections in joint-local space.
// The last two offsets shift a ring toward the camera (-Z) or outside of
// the limb (+X). They shape the chin, thumb, calf and toe independently.
type Section=[down:number,width:number,depth:number,z?:number,side?:number]
const skull:Section[]=[
  [-.153,0,0,.01],[-.147,.044,.056,.01],[-.13,.08,.09,.01],[-.095,.107,.121,.01],
  [-.04,.115,.129,.012],[-.009,.111,.13,.008],[.02,.104,.124,.01],
  [.041,.103,.115,-.005],[.079,.085,.097,-.017],[.103,.076,.077,-.035],
  [.138,.053,.047,-.062],[.147,.032,.031,-.069],[.15,0,0,-.069]
]
const nose:Section[]=[
  [-.01,0,0,-.117],[.035,.014,.018,-.12],[.053,.021,.022,-.122],[.06,0,0,-.119]
]
const ear:Section[]=[
  [-.012,0,0,.014,.105],[-.002,.018,.018,.01,.106],[.019,.02,.018,.008,.106],
  [.045,.014,.014,.005,.101],[.06,0,0,0,.095]
]
const throat:Section[]=[
  [-.101,0,0],[-.092,.076,.079],[-.05,.08,.079],[.011,.073,.078],[.065,.105,.102],[.087,0,0]
]
const ribcage:Section[]=[
  [-.257,0,0],[-.235,.108,.092],[-.203,.187,.12],[-.171,.247,.145],
  [-.13,.262,.16,-.006],[-.084,.254,.17,-.01],[-.037,.234,.167,-.009],
  [.012,.216,.157,-.003],[.07,.201,.146],[.122,.18,.13],[.145,.159,.121],[.154,0,0]
]
const waist:Section[]=[
  [.086,0,0],[.103,.163,.115],[.139,.171,.129],[.189,.164,.121,.001],
  [.235,.158,.118,.004],[.286,.17,.127,.003],[.352,.184,.13],[.38,0,0]
]
const pelvis:Section[]=[
  [-.226,0,0],[-.202,.157,.115],[-.162,.185,.134],[-.101,.209,.15,.008],
  [-.041,.216,.155,.009],[.005,.212,.153,.011],[.069,.179,.123,.011],
  [.102,.111,.097],[.121,0,0]
]
const upperArm:Section[]=[
  [-.074,0,0],[-.064,.043,.056],[-.032,.079,.081],[.019,.092,.089],
  [.079,.089,.087],[.147,.073,.078],[.201,.075,.082,-.005],[.256,.069,.075],
  [.31,.057,.061],[.352,.058,.055],[.368,0,0]
]
const forearm:Section[]=[
  [-.023,0,0],[.004,.055,.05],[.045,.066,.065,0,.006],[.099,.069,.064,0,.01],
  [.163,.057,.054,0,.009],[.226,.045,.044,0,.004],[.294,.037,.038],
  [.328,.039,.034],[.342,0,0]
]
const palm:Section[]=[
  [-.009,0,0],[.015,.037,.034],[.065,.05,.036,-.004],[.096,.051,.034,-.008],
  [.142,.04,.026,-.019],[.184,.029,.021,-.033],[.201,0,0,-.041]
]
const thumb:Section[]=[
  [.038,0,0,-.012,-.019],[.061,.024,.026,-.012,-.039],[.094,.019,.021,-.022,-.055],
  [.122,.014,.014,-.031,-.067],[.131,0,0,-.034,-.071]
]
const thigh:Section[]=[
  [-.086,0,0],[-.055,.078,.092],[.007,.106,.121],[.085,.113,.119,.005],
  [.153,.11,.118,.002,.002],[.247,.1,.107,-.011,.002],[.339,.082,.091,-.01],
  [.413,.075,.078,-.007,-.002],[.464,.074,.072],[.488,0,0]
]
const shin:Section[]=[
  [-.039,0,0],[.004,.068,.076,-.008],[.047,.07,.074],[.104,.082,.087,.012,.005],
  [.178,.081,.084,.024,.009],[.245,.063,.071,.024,.006],[.338,.049,.055,.016],
  [.413,.042,.047,.01],[.453,.048,.047],[.467,0,0]
]
const foot:Section[]=[
  [-.023,0,0],[-.008,.044,.046],[.017,.055,.073,-.011],[.046,.061,.124,-.058,.015],
  [.054,.064,.149,-.085,.021],[.076,.067,.161,-.094,.024],[.092,.065,.16,-.094,.024],
  [.099,.057,.153,-.093,.023],[.101,0,0,-.093,.023]
]
const elbowJoint:Section[]=[[-.059,0,0],[-.04,.043,.045],[0,.056,.057],[.04,.043,.045],[.059,0,0]]
const kneeJoint:Section[]=[[-.081,0,0],[-.052,.052,.054],[0,.072,.079,-.004],[.052,.052,.056],[.081,0,0]]

type SurfaceVertex=Vec3 & {nx:number,ny:number,nz:number}
type BodySection={vertices:SurfaceVertex[],indices:number[]}

// Reuse topology and vertex normals when joints move. The small number of
// angular samples here affects the silhouette, not the smoothness of shading.
const ringCache=new Map<Section[],Map<number,BodySection>>()
function profileMesh(rings:Section[],sides:number){
  let cache=ringCache.get(rings)
  if(!cache)ringCache.set(rings,cache=new Map())
  const existing=cache.get(sides)
  if(existing)return existing
  const vertices:SurfaceVertex[]=[],indices:number[]=[]
  for(let i=0;i<rings.length;i++){
    const [y,rx,rz,z=0,x=0]=rings[i]
    const above=rings[Math.max(0,i-1)],below=rings[Math.min(rings.length-1,i+1)]
    for(let j=0;j<sides;j++){
      const angle=j*2*Math.PI/sides,c=Math.cos(angle),s=Math.sin(angle)
      // Estimate the surface slope from the adjacent profiles.
      const dy=below[0]-above[0]
      const dx=(below[1]-above[1])*c+(below[4]??0)-(above[4]??0)
      const dz=(below[2]-above[2])*s+(below[3]??0)-(above[3]??0)
      const nx=rz*c,nz=rx*s,ny=rx?(nx*dx+nz*dz)/dy:(i===0?1:-1)
      const norm=Math.hypot(nx,ny,nz)
      vertices.push({x:x+c*rx,y,z:z+s*rz,nx:nx/norm,ny:ny/norm,nz:nz/norm})
      if(i===0)continue
      const a=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides
      if(i>1)indices.push(a,b,a+sides)
      if(i<rings.length-1)indices.push(b,b+sides,a+sides)
    }
  }
  const mesh={vertices,indices}
  cache.set(sides,mesh)
  return mesh
}

export function figureMesh(joints:ReturnType<typeof figureJoints>,low:boolean){
  const vertices:(SurfaceVertex & {shade:number})[]=[],indices:number[]=[]
  function part(profile:Section[],origin:Vec3,axes:ReturnType<typeof figureAxes>,tone=1,side=1){
    const mesh=profileMesh(profile,low?8:16)
    const {right,up,back}=axes
    const start=vertices.length
    for(const v of mesh.vertices){
      // Profiles measure distances down a bone, normals use positive Y up.
      // A rigid basis transforms both without shearing the cross-sections.
      const x=origin.x+side*v.x*right.x-v.y*up.x+v.z*back.x
      const y=origin.y+side*v.x*right.y-v.y*up.y+v.z*back.y
      const z=origin.z+side*v.x*right.z-v.y*up.z+v.z*back.z
      const nx=side*v.nx*right.x+v.ny*up.x+v.nz*back.x
      const ny=side*v.nx*right.y+v.ny*up.y+v.nz*back.y
      const nz=side*v.nx*right.z+v.ny*up.z+v.nz*back.z
      const key=Math.max(0,-.45*nx+.65*ny-.61*nz)
      const rim=Math.max(0,.9*nx+.37*ny+.23*nz)
      const sheen=Math.max(0,-.24*nx+.36*ny-.9*nz)
      const shade=tone*(.18+.68*key+.28*rim+.22*sheen**16)
      vertices.push({x,y,z,nx,ny,nz,shade})
    }
    // Mirroring the sideways offset also reverses triangle winding.
    for(let i=0;i<mesh.indices.length;i+=3){
      const a=mesh.indices[i],b=mesh.indices[i+1],c=mesh.indices[i+2]
      indices.push(start+a,start+(side>0?b:c),start+(side>0?c:b))
    }
  }
  const {face,body}=joints
  part(skull,joints.head,face)
  if(!low){
    part(nose,joints.head,face)
    part(ear,joints.head,face,.9,-1)
    part(ear,joints.head,face,.9,1)
  }
  part(throat,joints.neck,body,.84)
  part(ribcage,joints.chest,body)
  part(waist,joints.chest,body,.89)
  part(pelvis,joints.hip,body)
  for(const {root,mid,end,arm,side,upperAxes,lowerAxes} of joints.limbs){
    part(arm?upperArm:thigh,root,upperAxes,1,side)
    part(arm?elbowJoint:kneeJoint,mid,upperAxes,.71)
    part(arm?forearm:shin,mid,lowerAxes,1,side)
    part(arm?palm:foot,end,lowerAxes,.91,side)
    if(arm&&!low)part(thumb,end,lowerAxes,.86,side)
  }
  return {vertices,indices}
}
