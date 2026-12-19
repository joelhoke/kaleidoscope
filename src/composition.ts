import type {Pattern,Study} from './study.ts'

export const layouts = {
  single:   {name:'Single',       columns:1,rows:1},
  side:     {name:'Side by side', columns:2,rows:1},
  stacked:  {name:'Stacked',      columns:1,rows:2},
  triptych: {name:'Triptych',     columns:3,rows:1},
  quad:     {name:'2 × 2',        columns:2,rows:2},
  nine:     {name:'3 × 3',        columns:3,rows:3},
  custom:   {name:'Custom grid',  columns:3,rows:2}
} as const
export type Layout=keyof typeof layouts
export const maxDimension=6
// Missing pattern means a live link to the shared glass and animation.
// An independent frame embeds a flat snapshot, never another composition.
export type Frame={pattern?:Pattern,phase?:number}
export type Composition={
  layout:Layout, columns:number, rows:number, gap:number, background:string, frames:Frame[]
}
export function composition(layout:Layout='single'):Composition {
  const {columns,rows}=layouts[layout]
  return {layout,columns,rows,gap:0,background:'#000000',frames:Array.from({length:columns*rows},()=>({}))}
}
export function resizeGrid(c:Composition,layout:Layout,columns:number=layouts[layout].columns,rows:number=layouts[layout].rows){
  c.layout=layout;c.columns=columns;c.rows=rows
  c.frames=Array.from({length:columns*rows},(_,i)=>c.frames[i]??{})
}
export function phaseAt(c:Composition,index:number) {
  return c.frames[index].phase??Math.round(360*index/c.frames.length)
}
export function framePattern(s:Study,index:number):Pattern {
  return s.composition.frames[index].pattern??s
}
export function snapshot(s:Pattern):Pattern {
  const {composition:_,...pattern}=s as Study
  return structuredClone(pattern)
}
export function validComposition(c:Composition,validate:(p:Pattern)=>void) {
  const dimension=(n:number)=>Number.isInteger(n)&&n>=1&&n<=maxDimension
  if(!c||typeof c.layout!=='string'||!Object.hasOwn(layouts,c.layout)||
     !dimension(c.columns)||!dimension(c.rows)||!Number.isInteger(c.gap)||c.gap<0||c.gap>20||
     typeof c.background!=='string'||!/^#[0-9a-f]{6}$/i.test(c.background)||
     !Array.isArray(c.frames)||c.frames.length!==c.columns*c.rows)return false
  const preset=layouts[c.layout]
  if(c.layout!=='custom'&&(c.columns!==preset.columns||c.rows!==preset.rows))return false
  for(const frame of c.frames){
    if(!frame||typeof frame!=='object'||Array.isArray(frame))return false
    if(frame.phase!==undefined&&(!Number.isInteger(frame.phase)||frame.phase<0||frame.phase>360))return false
    if(frame.pattern!==undefined){
      if(!frame.pattern||typeof frame.pattern!=='object'||'composition' in frame.pattern)return false
      validate(frame.pattern)
    }
  }
  return true
}

// Coordinates start at the top left. Round the shared edges, not the cell
// sizes, so odd canvas dimensions never leave hairlines between neighbors.
export type FrameRect={x:number,y:number,width:number,height:number}
export function frameRects(c:Composition,width:number,height:number):FrameRect[] {
  const {columns,rows}=c
  const gap=Math.round(Math.min(width/columns,height/rows)*c.gap/100)
  const edgeX=(col:number)=>Math.round((width-gap)*col/columns)
  const edgeY=(row:number)=>Math.round((height-gap)*row/rows)
  return c.frames.map((_,i)=>{
    const col=i%columns,row=Math.floor(i/columns)
    const x=gap+edgeX(col),y=gap+edgeY(row)
    return {x,y,width:Math.max(1,edgeX(col+1)-x),height:Math.max(1,edgeY(row+1)-y)}
  })
}
export function frameAt(rects:FrameRect[],x:number,y:number){
  return rects.findIndex(r=>x>=r.x&&x<r.x+r.width&&y>=r.y&&y<r.y+r.height)
}
