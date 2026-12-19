// Objects live in a wheel centered at (0.5, 0). A mirror tube looks into a
// small part of that wheel. Coordinates are independent of screen and lens.
export const forms = ['Bead','Petal','Prism','Shard','Rod'] as const
export type Piece = {x:number,y:number,rx:number,ry:number,angle:number,form:number,tone:number,color:string}
export const maxObjects=1100
export const D=Math.PI/180
export function rng(seed:number){
  let x=seed>>>0
  return ()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296}
}
export function rotate(x:number,y:number,rad:number) {
  const c=Math.cos(rad),s=Math.sin(rad)
  return {x:.5+((x-.5)*c-y*s),y:(x-.5)*s+y*c}
}
export function opening(n:number){return Math.PI/n}
export function angle(n:number){return (180/n).toFixed(1).replace(/\.0$/,'')+'°'}
export function triangleAngle(mode:number){
  return [3,2,6][mode]??3
}
export function boundary(n:number,three:boolean,triangle:number){
  const omega=opening(three?triangleAngle(triangle):n)
  const d=three?(triangle===1?.41:.61):1.04
  const slope=Math.tan(.5*omega)
  // 30°-60°-90° uses a third mirror perpendicular to its bottom edge.
  const a=three&&triangle===2?d*Math.cos(omega*.5):d
  const b=three&&triangle===2?a/Math.cos(omega):d
  return [{x:0,y:0},{x:a,y:-slope*a},{x:b,y:slope*b}]
}
export function arrange(seed:number,n:number,classic=false){
  const rand=rng(seed), pieces:Piece[]=[]
  const half=opening(n)*.5
  function put(x:number,y:number,rx:number,ry:number,angle:number,form:number,tone=rand()){
    pieces.push({x,y,rx,ry,angle,form,tone,color:''})
  }
  const pitch=classic?.032:.024+rand()*.029
  // Pack one clear slice with staggered rows of glass. Reflections are
  // generated later, so moving any one of these changes every image of it.
  if(classic){
    put(.001,.0001,.008,.008,0,0,.85)
    put(.016,.0006,.0038,.0065,0,0,.15)
    put(.027,.000,.0038,.006,0,0,.62)
    put(.042,.003,.0055,.005,0,0,.5)
    put(.066,.0005,.018,.007,3,1,.82)
    put(.087,.0109,.0052,.0054,0,0,.45)
    put(.097,-.0065,.011,.0055,-34,1,.4)
    put(.108,.0045,.009,.0065,15,0,.98)
    put(.125,-.011,.012,.0087,-16,0,.72)
    put(.13,.009,.014,.009,26,1,.43)
    put(.147,-.0005,.012,.0079,8,2,.87)
    put(.157,.016,.009,.007,12,0,.96)
    put(.158,-.017,.006,.008,0,0,.62)
  }
  const start=classic?.178:.012
  for(let row=0;row<54;row++){
    const r=start+row*pitch
    if(r>1.05)break
    const cols=Math.max(1,Math.round(2*half*r/(classic?.0205:.022+rand()*.021)))
    const da=2*half/cols
    const offset=(row%2)*.46
    const arc=.006*Math.cos(12*r)
    for(let col=0;col<cols+(offset>0?1:0);col++){
      const u=(col+.5-offset)/cols
      const theta=-half+(u+(rand()-.5)*.23/cols)*2*half
      const rad=r+arc*Math.cos(u*Math.PI)+.004*Math.sin(u*Math.PI*2.+row*1.42)+(rand()-.5)*.004
      const x=rad*Math.cos(theta),y=rad*Math.sin(theta)
      const rolled=Math.sin(row*1.7+Math.PI*u)
      const form=classic?(rand()>.72?(rand()>.3?1:2):0):Math.floor(rand()*5)
      const rx=pitch*(classic?.37+rand()*.17:.27+rand()*.62)
      const ry=Math.max(.004,da*r*(classic?.34+rand()*.13:.29+rand()*.52))
      put(x,y,rx,ry,theta/D+rolled*(classic?16:57),form)
    }
  }
  // Glass outside the opening slides into the mirror path as the wheel turns.
  // The whole wheel is stored, including glass currently outside the view.
  const grid=classic?.039:.037+rand()*.019
  for(let y=-.62;y<=.623;y+=grid*.85){
    for(let x=-.12;x<=1.13;x+=grid){
      const px=x+(rand()-.5)*grid*.76,py=y+(rand()-.5)*grid*.72
      if(Math.hypot(px-.5,py)>.625||Math.abs(py)<Math.max(0,px)*Math.tan(half)+.011)continue
      put(px,py,grid*(.35+rand()*.48),grid*(.22+rand()*.30),rand()*180,Math.floor(rand()*5))
    }
  }
  return pieces.slice(0,maxObjects-40)
}
export function factoryPiece(form:number,idx:number):Piece{
  return {form,x:.26+.09*(idx%6),y:0,rx:[.032,.062,.044,.055,.079][form],ry:[.032,.024,.033,.038,.014][form],angle:0,tone:.6,color:''}
}
export function validPiece(p:Piece){
  return !!p&&[p.x,p.y,p.rx,p.ry,p.angle,p.tone].every(Number.isFinite)&&
    p.rx>=.0005&&p.rx<=.5&&p.ry>=.0005&&p.ry<=.5&&Math.abs(p.x)<=3&&Math.abs(p.y)<=3&&
    Math.abs(p.angle)<=3600&&Number.isInteger(p.form)&&p.form>=0&&p.form<forms.length&&p.tone>=0&&p.tone<=1&&
    typeof p.color==='string'&&(!p.color||/^#[0-9a-f]{6}$/i.test(p.color))
}
