import {initialLibrary,parseProject,project,type Library,type Pattern,type Study} from './study.ts'
import {composition,type Composition} from './composition.ts'
import {gzipSync,gunzipSync,strToU8,strFromU8} from 'fflate'

// Each glass wheel is shared between its saved version and any edit that
// only changes the optics. Exact JSON numbers survive the round trip.
const store='kaleidoscope.library.3'
const cursor=store+'.cursor'
const packed=new Map<string,string>()
function encodeWheel(raw:string){
  const prev=packed.get(raw)
  if(prev)return prev
  const buf=gzipSync(strToU8(raw),{level:2,mtime:0})
  let text=''
  for(let i=0;i<buf.length;i+=16384)text+=String.fromCharCode(...buf.subarray(i,i+16384))
  const code=btoa(text)
  if(packed.size>=24)packed.delete(packed.keys().next().value!)
  packed.set(raw,code)
  return code
}
function expand(code:string){
  const raw=strFromU8(gunzipSync(Uint8Array.from(atob(code),c=>c.charCodeAt(0))))
  packed.set(raw,code)
  return JSON.parse(raw)
}
type StoredPattern=Omit<Pattern,'pieces'>&{wheel:number}
type StoredStudy=StoredPattern&{composition?:Omit<Composition,'frames'>&{frames:{phase?:number,pattern?:StoredPattern}[]}}
type StoredLibrary={current:string,wheels:string[],entries:{original:StoredStudy,edit:StoredStudy,id:string,playing:boolean,time:number}[]}
export function loadLibrary():Library {
  const raw=localStorage.getItem(store)
  if(!raw){
    const preview=localStorage.getItem('kaleidoscope.library.2')
    if(preview){
      const earlier=JSON.parse(preview) as Library
      for(const e of earlier.entries)for(const s of [e.edit,e.original]){
        s.composition??=composition(s.motion==='duet'?'side':'single')
        parseProject(project(s,0))
      }
      return earlier
    }
    return initialLibrary()
  }
  const data:StoredLibrary=JSON.parse(raw)
  const wheels=data.wheels.map(expand)
  const unpack=({wheel,...p}:StoredPattern):Pattern=>({...p,pieces:structuredClone(wheels[wheel])})
  const restore=({composition:c,...p}:StoredStudy):Study=>({
    ...unpack(p),composition:c?{...c,frames:c.frames.map(({pattern,...f})=>
      pattern?{...f,pattern:unpack(pattern)}:f)}:composition(p.motion==='duet'?'side':'single')
  })
  const lib:Library={current:data.current,entries:data.entries.map(e=>({...e,edit:restore(e.edit),original:restore(e.original)}))}
  if(!lib.entries.length||!lib.entries.some(e=>e.id===lib.current))throw Error('Invalid library')
  const position=JSON.parse(localStorage.getItem(cursor)||'null')
  for(const entry of lib.entries){
    if(position?.id===entry.id && entry.id===lib.current){
      entry.time=position.time;entry.playing=position.playing
    }
    if(typeof entry.id!=='string'||typeof entry.playing!=='boolean')throw Error('Invalid study')
    parseProject(project(entry.edit,entry.time))
    parseProject(project(entry.original,0))
  }
  return lib
}
export function savePosition(lib:Library){
  const active=lib.entries.find(e=>e.id===lib.current)!
  localStorage.setItem(cursor,JSON.stringify({id:active.id,time:active.time,playing:active.playing}))
}
export function saveLibrary(lib:Library){
  const wheels:string[]=[]
  function packPattern({pieces,...s}:Pattern){
    const code=encodeWheel(JSON.stringify(pieces))
    let wheel=wheels.indexOf(code)
    if(wheel<0)wheel=wheels.push(code)-1
    return {...s,wheel}
  }
  const pack=({composition:c,...p}:Study):StoredStudy=>({
    ...packPattern(p),composition:{...c,frames:c.frames.map(({pattern,...f})=>
      pattern?{...f,pattern:packPattern(pattern)}:f)}
  })
  const entries=lib.entries.map(e=>({...e,original:pack(e.original),edit:pack(e.edit)}))
  localStorage.setItem(store,JSON.stringify({current:lib.current,wheels,entries}))
  savePosition(lib)
}
