import {composition,validComposition,type Composition} from './composition.ts'
import {arrange, maxObjects, validPiece, type Piece} from './chamber.ts'
export const duration = 12
export const names = {
  symmetry: 'Symmetry', rotation:'Barrel rotation', size:'Piece size', refraction:'Refraction', tumble:'Tumble', spacing: 'Ring spacing', phase: 'Wave phase', depth: 'Depth', palette: 'Palette', glow: 'Glow', camera: 'Camera'
} as const
export type Track = keyof typeof names
export type Control = Exclude<Track, 'camera'>
export type Slider = Exclude<Control, 'palette'>
export const controls: Control[] = ['symmetry', 'rotation', 'size', 'refraction', 'tumble', 'spacing', 'phase', 'depth', 'palette', 'glow']
export const tracks = [...controls, 'camera'] as Track[]
export const limits: Record<Slider, [number, number, number]> = {
  symmetry: [3, 24, 1], rotation: [-180,180,1], size:[35,180,1],refraction:[0,100,1],tumble:[0,100,1], spacing: [0.60, 1.65, 0.01], phase: [0, 360, 1], depth: [0, 100, 1], glow: [0, 100, 1]
}
export const palettes = [
  {name: 'Amber & Cyan', colors: ['9f2106','ff750e','ffe78a','00566b','0fe4fa','b8ffff']},
  {name: 'Supernova', colors: ['920926','ff4668','ffd392','35118b','9960ff','ffcaff']},
  {name: 'Glacier', colors: ['123076','408afc','dcfaff','05484d','1cf6ce','d7ffd9']},
  {name: 'Ember', colors: ['7a1005','ff4514','ffb455','b34e06','ffc35e','fffbc5']},
  {name: 'Aurora', colors: ['1b225f','8064e8','ffc4fc','056542','93f885','eafdb3']},
  {name: 'Orchid', colors: ['5e085e','ef52aa','ffebcb','2b2f86','57a8ff','c3ffff']},
  {name: 'Silver', colors: ['423a3a','af9e91','fff3d7','2c3543','90aeca','f7ffff']},
  {name:'Prismatic', colors:['5e022f','ef1846','ffd0ab','251a7f','3254ef','d3e8ff']}
]
export type CameraPose = {yaw: number, pitch: number, zoom: number}
// Keep preset indices stable for existing files. Custom palettes store all six
// sRGB colors on the value itself so each keyframe owns its colors.
export type Palette = number | string[]
export const paletteColors = (p: Palette) => typeof p==='number' ? palettes[p].colors : p
export type Values = Record<Slider, number> & {palette: Palette, camera: CameraPose}
export type Keyframe = {time: number, value: Values[Track]}
export type Pattern = {
  name: string, motion: 'outward'|'inward'|'duet', style: 'flat'|'relief'|'shells', seed: number,
  mirrors:2|3, triangle:number, pieces:Piece[], holdPieces:boolean,
  values: Values, tracks: Partial<Record<Track, Keyframe[]>>, locks: Control[], lastCustom?: string[]
}
export type Study = Pattern & {composition:Composition}
export type Entry = {id: string, frame?:number, original: Study, edit: Study, time: number, playing: boolean}
export type Library = {current: string, entries: Entry[]}
export const front = {pitch:0, yaw:0, zoom:1}
export const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min,x))
export const wrap = (t: number) => t - duration * Math.floor(t/duration)
export const snap = (t: number) => Math.round(t * 60)/60
export const copy = <T>(value: T): T => structuredClone(value)
export function initialLibrary(): Library {
  const first: Study = {composition:composition(),name:'Amber Bloom',motion:'outward',style:'flat',seed:24816,mirrors:2,triangle:0,pieces:arrange(24816,12,true),holdPieces:false,
    values:{symmetry:12,rotation:0,size:100,refraction:26,tumble:1,spacing:1,phase:0,depth:62,palette:0,glow:52,camera:{...front}},tracks:{},locks:[]}
  const second: Study = {...first,name:'Event Horizon',motion:'inward',seed:61305,pieces:arrange(61305,10,true),
    values:{...first.values,symmetry:10,spacing:.88,depth:73,palette:1,glow:68}}
  const third: Study = {...first,composition:composition('side'),name:'Twin Pulse',motion:'duet',seed:79503,pieces:arrange(79503,9,true),
    values:{...first.values,symmetry:9,spacing:1.14,depth:57,palette:7,glow:58}}
  return {current:'bloom',entries:[first,second,third].map((s,i)=>({
    id:['bloom','horizon','twin'][i],original:copy(s), edit:copy(s), time:0, playing:true
  }))}
}
export function randomize(s: Pattern, seed: number) {
  s.seed = seed
  let state = seed|0
  function next() {
    state = (Math.imul(1664525,state)+1013904223) >>> 0
    return state / 4294967296
  }
  const generated = {
    symmetry: 5 + Math.floor(next()*13), rotation:Math.round(next()*180-90),size:Math.round(75+next()*56),refraction:Math.floor(next()*75),tumble:Math.floor(next()*52),spacing: Math.round(70+next()*75)/100,
    phase: Math.floor(next()*360), depth: Math.round(28+next()*65),
    palette: Math.floor(next()*palettes.length), glow: Math.round(20+next()*62)
  }
  for (const key of controls) if (!s.locks.includes(key)) {
    s.values[key] = generated[key]
    delete s.tracks[key]
  }
  if(!s.holdPieces)s.pieces=arrange(seed,s.values.symmetry)
}
const mix = (x:number,y:number,t:number)=>x+(y-x)*t
export function between(keys: Keyframe[], time: number) {
  const t=wrap(time)
  const nextIndex=keys.findIndex(k=>k.time>t)
  const before=keys[nextIndex===-1||nextIndex===0? keys.length-1 : nextIndex-1]
  const after=keys[nextIndex===-1?0:nextIndex]
  const f=wrap(t-before.time)/(wrap(after.time-before.time)||duration)
  return {a:before.value,b:after.value,mix:f*f*(3-2*f)}
}
// Convert the live blend to editable sRGB swatches only when needed. The
// renderer interpolates at full precision, even between adjacent hex values.
export function colorsAt(study:Pattern,time:number) {
  if(!study.tracks.palette)return paletteColors(study.values.palette)
  const {a,b,mix:f}=between(study.tracks.palette,time)
  const left=paletteColors(a as Palette),right=paletteColors(b as Palette)
  if(!f||left===right)return left
  return left.map((hex,i)=>[0,2,4].map(j=>{
    const x=parseInt(hex.slice(j,j+2),16), y=parseInt(right[i].slice(j,j+2),16)
    return Math.round(mix(x,y,f)).toString(16).padStart(2,'0')
  }).join(''))
}
export function sample(study:Pattern, time:number):Values {
  const v=copy(study.values)
  for (const key of tracks) {
    const list=study.tracks[key]
    if (!list?.length) continue
    const {a,b,mix:f}=between(list,time)
    if (key==='camera') {
      const x=a as CameraPose, y=b as CameraPose
      v.camera={pitch:mix(x.pitch,y.pitch,f),yaw:mix(x.yaw,y.yaw,f),zoom:mix(x.zoom,y.zoom,f)}
    } else if(key==='palette') {
      const selected=f<.5?a:b
      v.palette=typeof selected==='number'?selected:colorsAt(study,time)
    }
    else v[key]=mix(a as number,b as number,f)
  }
  return v
}
export function keyAt(s:Pattern,key:Track,t:number) {
  return s.tracks[key]?.find(k => Math.abs(k.time-wrap(snap(t)))<.00001)
}
export function setKey(s:Pattern,key:Track,t:number,value:Values[Track]) {
  const list=s.tracks[key]??=[]
  const existing=keyAt(s,key,t)
  if (existing) existing.value=copy(value)
  else {
    list.push({time:wrap(snap(t)),value:copy(value)})
    list.sort((a,b)=>a.time-b.time)
  }
}
export function removeKey(s:Pattern,key:Track,t:number) {
  const list=s.tracks[key], found=keyAt(s,key,t)
  if (!list || !found) return
  list.splice(list.indexOf(found),1)
  if (!list.length) {
    delete s.tracks[key]
    if (key==='camera') s.values.camera=copy(found.value as CameraPose)
    else if(key==='palette') s.values.palette=copy(found.value as Palette)
    else s.values[key]=found.value as number
  }
}
export function change<K extends Track>(s:Pattern,k:K,t:number,value:Values[K]) {
  if(k==='palette'&&Array.isArray(value))s.lastCustom=copy(value)
  if (s.tracks[k]?.length) setKey(s,k,t,value)
  else s.values[k]=copy(value)
}
export function project(study:Study, time:number) {
  return {format:'kaleidoscope', version:2, duration, playhead:time, study:copy(study)}
}
const validNum=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max
const fail=():never=>{throw Error('Choose a valid Kaleidoscope project (.json).')}
function validatePattern(s:Pattern) {
  if(!s||typeof s.name!=='string'||!s.name.trim()||s.name.length>80||!['outward','inward','duet'].includes(s.motion)
    ||!['flat','relief','shells'].includes(s.style)||![2,3].includes(s.mirrors)||![0,1,2].includes(s.triangle)
    ||typeof s.holdPieces!=='boolean'||!Array.isArray(s.pieces)||s.pieces.length>maxObjects||!s.pieces.every(validPiece)||!validNum(s.seed,0,999999999)||!Number.isInteger(s.seed)
    ||!Array.isArray(s.locks)||!s.locks.every(k=>controls.includes(k))||!s.values||!s.tracks||Array.isArray(s.tracks)
    ||typeof s.tracks!=='object'||!Object.keys(s.tracks).every(k=>tracks.includes(k as Track))) fail()
  const validColors=(x:unknown)=>Array.isArray(x)&&x.length===6&&x.every(c=>typeof c==='string'&&/^[0-9a-f]{6}$/i.test(c))
  if(s.lastCustom!==undefined&&!validColors(s.lastCustom))fail()
  function valid(k:Track,x:Values[Track]) {
    if (k==='camera') return !!x && typeof x==='object' && !Array.isArray(x) && validNum(x.yaw,-80,80) && validNum(x.pitch,-80,80) && validNum(x.zoom,.35,3)
    if (k==='palette') return validColors(x)||(Number.isInteger(x)&&validNum(x,0,palettes.length-1))
    return validNum(x,limits[k][0],limits[k][1])
  }
  for(const k of tracks) {
    const keys=s.tracks[k]
    if(!valid(k,s.values[k])) fail()
    if(keys!==undefined&&(!Array.isArray(keys)||!keys.length||keys.length>720||!keys.every((frame,i)=>
      frame&&validNum(frame.time,0,duration-1/60)&&Math.abs(frame.time-snap(frame.time))<.00001&&
      (!i||frame.time>keys[i-1].time)&&valid(k,frame.value)))) fail()
  }
}
export function parseProject(data:unknown) {
  const raw=data as ReturnType<typeof project>
  if(raw?.format!=='kaleidoscope'||![1,2].includes(raw.version)||raw.duration!==duration||!validNum(raw.playhead,0,duration))fail()
  validatePattern(raw.study)
  const study=copy(raw.study)
  if(raw.version===1&&!study.composition)study.composition=composition(study.motion==='duet'?'side':'single')
  if(!validComposition(study.composition,validatePattern))fail()
  return {study,time:raw.playhead}
}
