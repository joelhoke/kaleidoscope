import * as THREE from 'three'
import vertexShader from './field.glsl?raw'
import fragmentShader from './surface.glsl?raw'
import {sample, duration, wrap, type Study,type Pattern} from './study.ts'
import {framePattern,frameRects,phaseAt,type FrameRect} from './composition.ts'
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
uniform vec3 uBackground;
varying vec2 st;
void main(){
  vec4 glass=texture2D(src,st);
  vec3 c=glass.rgb;
  vec3 a=texture2D(blur1,st).rgb, b=texture2D(blur2,st).rgb;
  vec3 d=texture2D(blur3,st).rgb,e=texture2D(blur4,st).rgb,f=texture2D(blur5,st).rgb;
  vec3 halo=(a*.28+b*.20+d*.17+e*.13+f*.15);
  c=mix(c,a,.034*glow);
  c+=halo*halo*glow*.66 + halo*.24*glow+f*f*.17*glow;
  vec3 ambient=mix(vec3(.016,.016,.020),vec3(.016),uCustom);
  // Composite once behind the glass, attenuating glow over bright colors.
  vec3 backing=uBackground*(1.-glass.a);
  vec3 bloom=c-glass.rgb;
  c+=ambient*glass.a+backing*(1.-bloom);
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
  private background=new THREE.Color()
  private blurs=Array.from({length:5},target)
  private blur=new THREE.ShaderMaterial({vertexShader:quadVertex,fragmentShader:blurShader,
    uniforms:{source:{value:null},stepSize:{value:new THREE.Vector2()}},depthTest:false,depthWrite:false})
  private finish=new THREE.ShaderMaterial({vertexShader:quadVertex,fragmentShader:finishShader,
    uniforms:{src:{value:this.surface.texture},glow:{value:1},uCustom:this.glass.customLight,uBackground:{value:this.background},
      ...Object.fromEntries(this.blurs.map((t,i)=>['blur'+(i+1),{value:t.texture}]))},depthTest:false,depthWrite:false})
  private quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.finish)
  private w=0
  private h=0
  constructor(canvas:HTMLCanvasElement,private thumbnail=false) {
    this.renderer=new THREE.WebGLRenderer({canvas,alpha:false,antialias:false,preserveDrawingBuffer:true,powerPreference:'high-performance'})
    this.cam.position.z=88
    this.surface.depthBuffer=true
    this.scene.add(this.group)
    this.detailed=new THREE.PlaneGeometry(1,1,thumbnail?160:640,thumbnail?160:512)
    this.inner=new THREE.PlaneGeometry(1,1,240,196)
    for(const t of this.cells){
      t.texture.minFilter=THREE.LinearMipmapLinearFilter
      t.texture.generateMipmaps=true
    }
    for(let i=0;i<8;i++){
      const mat=new THREE.ShaderMaterial({vertexShader:mirrors+vertexShader,fragmentShader:mirrors+fragmentShader,
        uniforms:{...Object.fromEntries('uTime uN uThree uTriangle uRipple uGuide uDepth uShell uLayer uTwin uDuet uScale uRelief'.split(' ').map(k=>[k,{value:0}])),
          uCustom:this.glass.customLight,uCell:{value:this.cells[i>=4?1:0].texture},uRange:{value:new THREE.Vector2()}},
        // Shells add their light but accumulate coverage with source-over.
        blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,
        blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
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
  }
  draw(study:Study,time:number) {
    const c=study.composition,count=c.frames.length,R=this.renderer
    // The finish pass works in the same display RGB values as the palette.
    this.background.setHex(parseInt(c.background.slice(1),16),THREE.LinearSRGBColorSpace)
    const full={x:0,y:0,width:this.w,height:this.h}
    // Keep the original split-lens pass for an adjoining linked pair. This
    // also preserves Twin Pulse's framing and glow across the center seam.
    const side=c.columns===2&&c.rows===1
    const pair=side&&!c.gap&&c.frames.every(f=>!f.pattern)
    const rects=pair?[full]:frameRects(c,this.w,this.h)
    const width=Math.max(...rects.map(r=>r.width)),height=Math.max(...rects.map(r=>r.height))
    this.surface.setSize(width,height)
    this.blurs.forEach((t,i)=>t.setSize(Math.max(1,width>>(i+1)),Math.max(1,height>>(i+1))))
    const cellSize=this.thumbnail||count>=9?512:count>2?1024:2048
    this.cells[0].setSize(cellSize,cellSize)
    if(pair)this.cells[1].setSize(cellSize,cellSize)
    if(c.gap){
      R.setRenderTarget(null)
      R.setClearColor(c.background,1)
      R.clear()
    }
    // Preserve the original opaque black base and its ambient lighting.
    // For other colors, carry glass coverage through the mirrors and shells.
    R.setClearColor(0x000000,c.background==='#000000'?1:0)
    // Synchronized linked frames share a single glass, depth and bloom pass.
    const batches=new Map<number,{index:number,outputs:FrameRect[]}>()
    for(const [i,rect] of rects.entries()){
      const key=c.frames[i].pattern?-i-1:phaseAt(c,i)%360
      const prior=batches.get(key)
      if(prior)prior.outputs.push(rect)
      else batches.set(key,{index:i,outputs:[rect]})
    }
    for(const {index,outputs} of batches.values()){
      const offsets=pair?[phaseAt(c,0),phaseAt(c,1)]:[phaseAt(c,index)]
      this.drawPattern(framePattern(study,index),time,offsets,outputs,side,count)
    }
    R.setViewport(0,0,this.w,this.h)
  }
  private drawPattern(study:Pattern,time:number,offsets:number[],outputs:FrameRect[],side:boolean,count:number) {
    const v=sample(study,time), twin=offsets.length===2, shell=study.style==='shells'
    const aspect=this.surface.width/this.surface.height
    const R=this.renderer
    for(let i=0;i<offsets.length;i++){
      R.setRenderTarget(this.cells[i])
      this.glass.render(R,study,time,1.32,1.32,offsets[i])
    }
    const relief=study.style==='relief'
    // Fit the rosette to the shorter side of a grid cell, including narrow
    // columns. Single views and pairs keep their original optical framing.
    const scale=side?Math.min(1.4,aspect*(twin ? .633 : 1.266)):
      count===1?Math.min(1,aspect):Math.max(1,1/aspect)
    const fit=.536*scale/v.camera.zoom
    Object.assign(this.cam,{left:-fit*aspect,right:fit*aspect,top:fit,bottom:-fit})
    this.cam.updateProjectionMatrix()
    this.group.rotation.set(0,0,0)
    const pitch=study.style==='flat'?0:v.camera.pitch*Math.PI/180
    const yaw=study.style==='flat'?0:v.camera.yaw*Math.PI/180
    for(let i=0;i<8;i++){
      const mesh=this.panes[i],layer=i%4,right=i>=4
      mesh.visible=(!right||twin)&&(!layer||shell)
      if(!mesh.visible)continue
      mesh.geometry=study.style==='flat'?this.flat:layer||count>=6?this.inner:this.detailed
      mesh.position.x=twin?(right?1:-1)*fit*aspect*.5:0
      mesh.rotation.set(pitch,yaw,0,'YXZ')
      const mat=mesh.material,u=mat.uniforms
      mat.blending=shell?THREE.CustomBlending:THREE.NoBlending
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
    R.autoClear=false
    for(const rect of outputs){
      R.setViewport(rect.x,this.h-rect.y-rect.height,rect.width,rect.height)
      R.render(this.quad,this.cam)
    }
    R.autoClear=true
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
