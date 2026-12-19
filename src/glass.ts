import * as THREE from 'three'
import {D,maxObjects,rotate} from './chamber.ts'
import {sample,duration,wrap,paletteColors,between,type Palette,type Pattern,type Values} from './study.ts'
import glassShader from './glass.glsl?raw'

const colorNames=['uWarm','uGold','uLight','uBlue','uAqua','uIce']
// Edits replace the swatch array. Cache its vectors across animation frames
// without retaining old colors after a study or undo entry is discarded.
const vectors=new WeakMap<string[],THREE.Vector3[]>()
function colors(p:Palette) {
  const hexes=paletteColors(p)
  let result=vectors.get(hexes)
  if(!result){
    result=hexes.map(hex=>new THREE.Vector3(...[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255)))
    vectors.set(hexes,result)
  }
  return result
}
export function wheelAngle(v:Values,t:number){
  const phase=2*Math.PI*wrap(t)/duration
  return v.rotation*D+v.tumble*.006*(Math.sin(phase)+.24*Math.sin(phase*2))
}
export function pose(piece:Pattern['pieces'][number],v:Values,t:number){
  const a=wheelAngle(v,t)
  const flow=v.tumble*.00032
  const w=Math.PI*2*wrap(t)/duration
  const dx=flow*(Math.sin(w+piece.tone*14)-Math.sin(piece.tone*14))
  const dy=flow*(Math.cos(w*2+piece.tone*14)-Math.cos(piece.tone*14))
  const pos=rotate(piece.x+dx,piece.y+dy,a)
  return {...pos,angle:piece.angle*D+a+flow*13*Math.sin(w*2+piece.tone*231),dx,dy}
}
export class Glass {
  // Shared with the relief and bloom passes to keep lighting consistent.
  readonly customLight={value:0}
  private geom = new THREE.InstancedBufferGeometry()
  private body:THREE.Mesh<THREE.InstancedBufferGeometry,THREE.ShaderMaterial>
  private cam=new THREE.Camera()
  private bounds=new THREE.InstancedBufferAttribute(new Float32Array(4*maxObjects),4).setUsage(THREE.DynamicDrawUsage)
  private props=new THREE.InstancedBufferAttribute(new Float32Array(4*maxObjects),4).setUsage(THREE.DynamicDrawUsage)
  private pigment=new THREE.InstancedBufferAttribute(new Float32Array(3*maxObjects),3).setUsage(THREE.DynamicDrawUsage)
  constructor(){
    const plane=new THREE.PlaneGeometry(2,2)
    this.geom.setAttribute('position',plane.getAttribute('position'))
    this.geom.setIndex(plane.index)
    this.geom.setAttribute('bounds',this.bounds)
    this.geom.setAttribute('props',this.props)
    this.geom.setAttribute('pigment',this.pigment)
    const material=new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,
      uniforms:{...Object.fromEntries(colorNames.map(k=>[k,{value:new THREE.Vector3()}])),
        frame:{value:new THREE.Vector2()},center:{value:new THREE.Vector2()},uTime:{value:0},uMotion:{value:0},uSpacing:{value:1},uSize:{value:1},uTwin:{value:0},uCustom:this.customLight},
      vertexShader:`
        attribute vec4 bounds, props;
        attribute vec3 pigment;
        uniform vec2 frame,center;
        uniform float uSize;
        varying vec2 local, point;
        varying vec3 info, tint;
        void main(){
          local=position.xy*1.12;
          float c=cos(props.x),s=sin(props.x);
          point=bounds.xy+mat2(c,s,-s,c)*(local*bounds.zw*uSize);
          info=props.yzw;
          tint=pigment;
          gl_Position=vec4((point-center)*2./frame,0.,1.);
        }`,fragmentShader:glassShader})
    this.body=new THREE.Mesh(this.geom,material)
    this.body.frustumCulled=false
  }
  render(renderer:THREE.WebGLRenderer,s:Pattern,t:number,width=1.32,height=1.32,offset=0,centerX=.5,centerY=0){
    const v=sample(s,t)
    const u=this.body.material.uniforms
    u.frame.value.set(width,height)
    u.center.value.set(centerX,centerY)
    u.uTime.value=wrap(t)*2*Math.PI/duration+v.phase*D
    u.uMotion.value=s.motion==='duet'?2:s.motion==='inward'?1:0
    u.uTwin.value=(offset%360)/180
    u.uSpacing.value=v.spacing
    u.uSize.value=v.size/100
    const pal=s.tracks.palette?between(s.tracks.palette,t):{a:s.values.palette,b:s.values.palette,mix:0}
    const from=colors(pal.a as Palette),to=colors(pal.b as Palette)
    this.customLight.value=(Array.isArray(pal.a)?1-pal.mix:0)+(Array.isArray(pal.b)?pal.mix:0)
    colorNames.forEach((k,i)=>u[k].value.lerpVectors(from[i],to[i],pal.mix))
    this.geom.instanceCount=s.pieces.length
    for(let i=0;i<s.pieces.length;i++){
      const p=s.pieces[i],pp=pose(p,v,t)
      this.bounds.setXYZW(i,pp.x,pp.y,p.rx,p.ry)
      this.props.setXYZW(i,pp.angle,p.form,p.tone,p.color?1:0)
      const hex=p.color?parseInt(p.color.slice(1),16):0
      this.pigment.setXYZ(i,(hex>>16)/255,((hex>>8)&255)/255,(hex&255)/255)
    }
    this.bounds.needsUpdate=this.props.needsUpdate=this.pigment.needsUpdate=true
    renderer.render(this.body,this.cam)
  }
  dispose(){
    this.geom.dispose();this.body.material.dispose()
  }
}
