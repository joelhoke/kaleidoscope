import * as THREE from 'three'
import vertexShader from './field.glsl?raw'
import fragmentShader from './surface.glsl?raw'
import {sample, duration, wrap, type Study} from './study.ts'
import mirrors from './mirrors.glsl?raw'
import {Glass} from './glass.ts'
import {triangleAngle} from './chamber.ts'

const quadVertex = 'varying vec2 st; void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }'
const blurShader = `
uniform sampler2D source;
uniform vec2 stepSize;
varying vec2 st;
void main(){
  vec2 d=stepSize;
  vec3 sum=texture2D(source,st).rgb*4.;
  sum+=texture2D(source,st+d).rgb+texture2D(source,st-d).rgb;
  sum+=texture2D(source,st+vec2(-d.x,d.y)).rgb+texture2D(source,st+vec2(d.x,-d.y)).rgb;
  sum+=texture2D(source,st+vec2(d.x,0.)*1.6).rgb+texture2D(source,st-vec2(d.x,0.)*1.6).rgb;
  sum+=texture2D(source,st+vec2(0.,d.y)*1.6).rgb+texture2D(source,st-vec2(0.,d.y)*1.6).rgb;
  gl_FragColor=vec4(sum/12.,1.);
}`
const finishShader = `
uniform sampler2D src, blur1, blur2, blur3, blur4, blur5;
uniform float glow,uCustom;
varying vec2 st;
void main(){
  vec3 c=texture2D(src,st).rgb;
  vec3 a=texture2D(blur1,st).rgb, b=texture2D(blur2,st).rgb;
  vec3 d=texture2D(blur3,st).rgb,e=texture2D(blur4,st).rgb,f=texture2D(blur5,st).rgb;
  vec3 halo=(a*.28+b*.20+d*.17+e*.13+f*.15);
  c=mix(c,a,.034*glow);
  c+=halo*halo*glow*.66 + halo*.24*glow+f*f*.17*glow;
  c+=mix(vec3(.016,.016,.020),vec3(.016),uCustom);
  gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`
function target() {
  return new THREE.WebGLRenderTarget(1,1,{depthBuffer:false, minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter})
}
export class Instrument {
  renderer:THREE.WebGLRenderer
  guides=false
  private scene=new THREE.Scene()
  private glass=new Glass()
  private cells=[target(),target()]
  private flat=new THREE.PlaneGeometry(1,1)
  private detailed:THREE.PlaneGeometry
  private inner:THREE.PlaneGeometry
  private cam=new THREE.OrthographicCamera(-1,1,1,-1,.01,180)
  private group=new THREE.Group()
  private panes:THREE.Mesh<THREE.PlaneGeometry,THREE.ShaderMaterial>[]=[]
  private surface=target()
  private blurs=Array.from({length:5},target)
  private blur=new THREE.ShaderMaterial({vertexShader:quadVertex,fragmentShader:blurShader,
    uniforms:{source:{value:null},stepSize:{value:new THREE.Vector2()}},depthTest:false,depthWrite:false})
  private finish=new THREE.ShaderMaterial({vertexShader:quadVertex,fragmentShader:finishShader,
    uniforms:{src:{value:this.surface.texture},glow:{value:1},uCustom:this.glass.customLight,...Object.fromEntries(this.blurs.map((t,i)=>['blur'+(i+1),{value:t.texture}]))},depthTest:false,depthWrite:false})
  private quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.finish)
  private w=0
  private h=0
  constructor(canvas:HTMLCanvasElement,thumbnail=false) {
    this.renderer=new THREE.WebGLRenderer({canvas,alpha:false,antialias:false,preserveDrawingBuffer:true,powerPreference:'high-performance'})
    this.renderer.setClearColor(0x000000,1)
    this.cam.position.z=88
    this.surface.depthBuffer=true
    this.scene.add(this.group)
    this.detailed=new THREE.PlaneGeometry(1,1,thumbnail?160:640,thumbnail?160:512)
    this.inner=new THREE.PlaneGeometry(1,1,240,196)
    for(const t of this.cells){
      t.setSize(thumbnail?512:2048,thumbnail?512:2048)
      t.texture.minFilter=THREE.LinearMipmapLinearFilter
      t.texture.generateMipmaps=true
    }
    for(let i=0;i<8;i++){
      const mat=new THREE.ShaderMaterial({vertexShader:mirrors+vertexShader,fragmentShader:mirrors+fragmentShader,
        uniforms:{...Object.fromEntries('uTime uN uThree uTriangle uRipple uGuide uDepth uShell uLayer uTwin uDuet uScale uRelief'.split(' ').map(k=>[k,{value:0}])),
          uCustom:this.glass.customLight,uCell:{value:this.cells[i>=4?1:0].texture},uRange:{value:new THREE.Vector2()}},
        side:THREE.DoubleSide,forceSinglePass:true})
      const mesh=new THREE.Mesh(this.flat,mat)
      mesh.frustumCulled=false
      mesh.renderOrder=i
      this.panes.push(mesh)
      this.group.add(mesh)
    }
    this.quad.frustumCulled=false
  }
  size(width:number,height:number){
    if(this.w===width && this.h===height) return
    this.w=width;this.h=height
    this.renderer.setSize(width,height,false)
    this.surface.setSize(width,height)
    this.blurs.forEach((t,i)=>t.setSize(Math.max(1,width>>(i+1)),Math.max(1,height>>(i+1))))
  }
  draw(study:Study,time:number) {
    const v=sample(study,time), twin=study.motion==='duet', shell=study.style==='shells'
    const aspect=this.w/this.h
    const R=this.renderer
    for(let i=0;i<(twin?2:1);i++){
      R.setRenderTarget(this.cells[i])
      this.glass.render(R,study,time,1.32,1.32,i)
    }
    const relief=study.style==='relief'
    const fit=.536*(twin?Math.min(1.4,aspect*.633):Math.min(1,aspect))/v.camera.zoom
    Object.assign(this.cam,{left:-fit*aspect,right:fit*aspect,top:fit,bottom:-fit})
    this.cam.updateProjectionMatrix()
    this.group.rotation.set(0,0,0)
    const pitch=study.style==='flat'?0:v.camera.pitch*Math.PI/180
    const yaw=study.style==='flat'?0:v.camera.yaw*Math.PI/180
    for(let i=0;i<8;i++){
      const mesh=this.panes[i],layer=i%4,right=i>=4
      mesh.visible=(!right||twin)&&(!layer||shell)
      if(!mesh.visible)continue
      mesh.geometry=study.style==='flat'?this.flat:layer?this.inner:this.detailed
      mesh.position.x=twin?(right?1:-1)*fit*aspect*.5:0
      mesh.rotation.set(pitch,yaw,0,'YXZ')
      const mat=mesh.material,u=mat.uniforms
      mat.blending=shell?THREE.AdditiveBlending:THREE.NoBlending
      mat.transparent=shell
      mat.depthWrite=mat.depthTest=!shell
      const w=2*fit*aspect/(twin?2:1),h=2*fit
      const margin=study.style==='flat'?0:shell?.82:.38
      const x=(w+margin+Math.abs(Math.sin(yaw)*Math.tan(pitch))*h)/Math.cos(yaw)
      u.uRange.value.set(x,(h+margin)/Math.cos(pitch))
      u.uN.value=study.mirrors===3?triangleAngle(study.triangle):v.symmetry
      u.uTime.value=wrap(time)/duration*Math.PI*2+v.phase*Math.PI/180
      u.uThree.value=study.mirrors===3?1:0
      u.uTriangle.value=study.triangle
      u.uRipple.value=v.refraction/100
      u.uGuide.value=this.guides?1:0
      u.uDepth.value=v.depth/100
      u.uShell.value=shell?1:0
      u.uRelief.value=relief?1:0
      u.uLayer.value=layer
      u.uTwin.value=right?1:0
      u.uDuet.value=twin?1:0
    }
    R.setRenderTarget(this.surface)
    R.render(this.scene,this.cam)
    let last=this.surface
    this.quad.material=this.blur
    for (const next of this.blurs) {
      this.blur.uniforms.source.value=last.texture
      this.blur.uniforms.stepSize.value.set(1.28/last.width,1.28/last.height)
      R.setRenderTarget(next)
      R.render(this.quad,this.cam)
      last=next
    }
    this.finish.uniforms.glow.value=v.glow*.021
    this.quad.material=this.finish
    R.setRenderTarget(null)
    R.render(this.quad,this.cam)
  }
  dispose() {
    this.panes.forEach(m=>m.material.dispose())
    this.glass.dispose()
    this.cells.forEach(t=>t.dispose())
    this.flat.dispose();this.detailed.dispose();this.inner.dispose()
    this.surface.dispose();this.blurs.forEach(t=>t.dispose())
    this.blur.dispose();this.finish.dispose();this.quad.geometry.dispose()
    this.renderer.dispose();this.renderer.forceContextLoss()
  }
}
