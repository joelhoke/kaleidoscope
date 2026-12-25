import * as THREE from 'three'
import {arrange,boundary,factoryPiece,forms,maxObjects,rotate,type Piece} from './chamber.ts'
import {Glass,pose,wheelAngle} from './glass.ts'
import {el,icon} from './layout.ts'
import {sample,clamp,copy,type Pattern} from './study.ts'
type Interaction = {
  study:()=>Pattern, now:()=>number, offset:()=>number, background:()=>string,
  begin:()=>void, update:()=>void, pause:()=>void,
  menu:(b:HTMLElement,items:{text:string,fn:()=>void,active?:boolean}[])=>void,
  message:(s:string)=>void,resize:()=>void
}
const sizes={width:'rx',height:'ry',angle:'angle'} as const
export class CellEditor {
  private canvas=el<HTMLCanvasElement>('#source')
  private cell=el('#cell')
  private renderer:THREE.WebGLRenderer
  private glass=new Glass()
  private ctx:Interaction
  private selected=-1
  private width=1.09
  private height=.48
  private pan={x:.5,y:0}
  private panStart:{x:number,y:number}|null=null
  private viewWidth=1.09
  private drag:{dx:number,dy:number,moved:boolean}|null=null
  editing=false
  constructor(ctx:Interaction) {
    this.ctx=ctx
    this.renderer=new THREE.WebGLRenderer({canvas:this.canvas,alpha:false,preserveDrawingBuffer:true,antialias:true})
    const on=(id:string,fn:()=>void)=>{el('#'+id).onclick=fn}
    const input=(id:string)=>el<HTMLInputElement>('#'+id)
    on('open-editor',()=>this.toggle(!this.editing))
    on('done-editor',()=>this.toggle(false))
    on('fit-cell',()=>{
      const s=ctx.study(),v=sample(s,ctx.now()),r=this.cell.getBoundingClientRect()
      const points=boundary(v.symmetry,s.mirrors===3,s.triangle)
      const x=Math.max(...points.map(p=>p.x)),y=Math.max(...points.map(p=>Math.abs(p.y)))
      this.viewWidth=Math.max(x,2*y*r.width/r.height)*1.09
      this.pan={x:x/2,y:0};this.draw()
    })
    on('add-piece',()=>ctx.menu(el('#add-piece'),forms.map((name,i)=>({text:'+ '+name,fn:()=>this.add(i)}))))
    on('fill',()=>ctx.menu(el('#fill'),['Fine beads','Mixed glass','Large shards','Clear chamber'].map((name,i)=>({text:name,fn:()=>this.fill(i)}))))
    on('remove-piece',()=>this.remove())
    on('duplicate-piece',()=>this.add(-1))
    on('piece-form',()=>ctx.menu(el('#piece-form'),forms.map((name,i)=>({text:name,active:this.piece?.form===i,fn:()=>{
      if(!this.piece)return
      ctx.begin();this.piece.form=i;this.sync();ctx.update()
    }}))))
    on('auto-color',()=>{if(this.piece){ctx.begin();this.piece.color='';this.sync();ctx.update()}})
    for(const k of ['width','height','angle','color'] as const){
      const c=input('piece-'+k)
      let begun=false
      c.oninput=()=>{
        if(!this.piece)return
        if(!begun){begun=true;ctx.begin()}
        if(k==='color'){
          this.piece.color=c.value
          el('#auto-color').setAttribute('aria-pressed','false')
        }else this.piece[sizes[k]]=Number(c.value)/(k==='angle'?1:1000)
        ctx.update()
      }
      c.onchange=()=>{begun=false}
      c.onblur=()=>{begun=false}
    }
    this.canvas.addEventListener('wheel',e=>{
      if(!this.editing)return
      e.preventDefault()
      const pivot=this.point(e)
      const next=clamp(this.width*Math.exp(clamp(e.deltaY*.002,-.36,.36)),.16,10)
      const ratio=next/this.width
      this.pan={x:clamp(pivot.x+(this.pan.x-pivot.x)*ratio,-.2,1.2),y:clamp(pivot.y+(this.pan.y-pivot.y)*ratio,-.64,.64)}
      this.viewWidth=next;this.draw()
    },{passive:false})
    this.canvas.onpointerdown=e=>{
      if(e.button!==0)return
      ctx.pause()
      const p=this.point(e)
      if(this.editing&&e.shiftKey){
        this.panStart=p;this.canvas.setPointerCapture(e.pointerId);return
      }
      this.selected=this.pick(p.x,p.y)
      this.sync()
      const study=ctx.study()
      if(!this.piece){this.draw();return}
      const pos=pose(this.piece,sample(study,ctx.now()),ctx.now())
      this.drag={dx:pos.x-p.x,dy:pos.y-p.y,moved:false}
      this.canvas.setPointerCapture(e.pointerId)
      this.draw()
    }
    this.canvas.onpointermove=e=>{
      if(this.panStart){
        const p=this.point(e)
        this.pan.x=clamp(this.pan.x+this.panStart.x-p.x,-.2,1.2)
        this.pan.y=clamp(this.pan.y+this.panStart.y-p.y,-.64,.64)
        this.draw();return
      }
      if(!this.drag||!this.canvas.hasPointerCapture(e.pointerId)||!this.piece)return
      const p=this.point(e)
      if(!this.drag.moved){
        this.drag.moved=true;ctx.begin()
        const pieces=ctx.study().pieces
        pieces.push(...pieces.splice(this.selected,1))
        this.selected=pieces.length-1
      }
      this.move(p.x+this.drag.dx,p.y+this.drag.dy)
      ctx.update()
    }
    this.canvas.onlostpointercapture=()=>{this.drag=null;this.panStart=null}
    new ResizeObserver(()=>this.draw()).observe(this.cell)
  }
  private get piece(){return this.ctx.study().pieces[this.selected]}
  private point(e:PointerEvent|WheelEvent){
    const r=this.canvas.getBoundingClientRect()
    return {x:this.pan.x+this.width*((e.clientX-r.x)/r.width-.5),y:this.pan.y+this.height*(.5-(e.clientY-r.y)/r.height)}
  }
  private pick(x:number,y:number){
    const t=this.ctx.now(),s=this.ctx.study(),v=sample(s,t),scale=v.size/100
    let best=-1,dist=Infinity
    for(let i=s.pieces.length-1;i>=0;i--){
      const p=s.pieces[i],pt=pose(p,v,t)
      const c=Math.cos(pt.angle),sn=Math.sin(pt.angle),dx=x-pt.x,dy=y-pt.y
      const ax=(dx*c+dy*sn)/(p.rx*scale),ay=(dy*c-dx*sn)/(p.ry*scale)
      const d=Math.hypot(ax,ay)
      if(d<=.99)return i
      if(d<dist&&Math.hypot(dx,dy)<.024){best=i;dist=d}
    }
    return best
  }
  private move(x:number,y:number){
    const p=this.piece,t=this.ctx.now(),v=sample(this.ctx.study(),t)
    if(!p)return
    const local=rotate(clamp(x,-.07,1.07),clamp(y,-.55,.55),-wheelAngle(v,t))
    const {dx,dy}=pose(p,v,t)
    p.x=local.x-dx;p.y=local.y-dy
  }
  private add(form:number){
    const objects=this.ctx.study().pieces
    if(objects.length>=maxObjects){this.ctx.message('The chamber is full. Remove a piece to add another.');return}
    this.ctx.begin()
    const old=this.piece
    if(form===-1&&old){
      const pt=pose(old,sample(this.ctx.study(),this.ctx.now()),this.ctx.now())
      objects.push(copy(old));this.selected=objects.length-1
      this.move(pt.x+.045,pt.y+.012)
    }else{
      const p=factoryPiece(Math.max(form,0),objects.length)
      objects.push(p);this.selected=objects.length-1
      if(this.viewWidth<1.05)this.move(this.pan.x,this.pan.y)
      else this.move(this.ctx.study().mirrors===3?.29:p.x,0)
    }
    this.sync();this.ctx.update()
  }
  private fill(kind:number){
    this.ctx.begin()
    const study=this.ctx.study()
    let pieces:Piece[]=[]
    if(kind<3){
      pieces=arrange(study.seed,study.values.symmetry,kind===0)
      if(kind===2)pieces=pieces.filter((_,i)=>i%5===0).map(p=>({...p,form:p.tone>.6?2:3,rx:p.rx*2.4,ry:p.ry*2.2}))
    }
    study.pieces=pieces;this.selected=-1
    this.sync();this.ctx.update()
  }
  remove(){
    if(!this.piece)return
    this.ctx.begin();this.ctx.study().pieces.splice(this.selected,1);this.selected=-1
    this.sync();this.ctx.update()
  }
  toggle(open:boolean) {
    this.editing=open
    this.pan={x:.5,y:0};this.viewWidth=1.09
    if(open)this.ctx.pause()
    el('#app').classList.toggle('editing',open)
    el('#workbench').hidden=!open
    el(open?'#large-cell':'#mini-cell').append(this.cell)
    el('#open-editor').innerHTML=open?'Done':icon('Pencil',13)+'Edit'
    if(open&&this.selected<0)this.selected=this.pick(this.ctx.study().mirrors===3?.28:.51,0)
    if(!open)this.selected=-1
    this.sync();this.ctx.resize();this.draw()
  }
  clearSelection(){this.selected=-1;this.drag=null;this.panStart=null}
  sync(){
    const piece=this.piece
    el('#piece-tools').hidden=!piece;el('#no-piece').hidden=!!piece
    if(!piece)return
    el('#piece-form span').textContent=forms[piece.form]
    el<HTMLInputElement>('#piece-color').value=piece.color||'#f9a336'
    el('#auto-color').setAttribute('aria-pressed',String(!piece.color))
    for(const k of ['width','height','angle'] as const){
      el<HTMLInputElement>('#piece-'+k).value=String(piece[sizes[k]]*(k==='angle'?1:1000))
    }
  }
  draw(){
    const r=this.cell.getBoundingClientRect()
    if(r.width<1||r.height<1)return
    const s=this.ctx.study(),t=this.ctx.now(),v=sample(s,t)
    const scale=Math.max(1.5,Math.min(devicePixelRatio,2))
    const width=Math.round(r.width*scale),height=Math.round(r.height*scale)
    if(this.canvas.width!==width||this.canvas.height!==height)this.renderer.setSize(width,height,false)
    this.width=this.viewWidth;this.height=this.width*r.height/r.width
    const background=this.ctx.background()
    this.renderer.setClearColor(background==='#000000'?0x09090b:background)
    this.glass.render(this.renderer,s,t,this.width,this.height,this.ctx.offset(),this.pan.x,this.pan.y)
    const project=(p:{x:number,y:number})=>[(.5+(p.x-this.pan.x)/this.width)*r.width,(.5-(p.y-this.pan.y)/this.height)*r.height]
    const points=boundary(v.symmetry,s.mirrors===3,s.triangle).map(project)
    const path='M'+points[1].join(' ')+' L'+points[0].join(' ')+' L'+points[2].join(' ')
    el('#opening').setAttribute('viewBox','0 0 '+r.width+' '+r.height)
    el('#guides').setAttribute('d',path+(s.mirrors===3?' Z':''))
    el('#mask').setAttribute('d','M0 0H'+r.width+'V'+r.height+'H0Z '+path+'Z')
    const box=el('#selected-piece')
    box.hidden=!this.piece
    if(this.piece){
      const obj=this.piece,loc=pose(obj,v,t)
      const [x,y]=project(loc)
      const size=2*r.width/this.width*v.size/100
      Object.assign(box.style,{left:x+'px',top:y+'px',width:Math.max(10,obj.rx*size+7)+'px',height:Math.max(10,obj.ry*size+7)+'px',
        transform:'translate(-50%,-50%) rotate('+-loc.angle+'rad)'})
    }
  }
}
